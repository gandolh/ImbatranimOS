use std::io::{ErrorKind, Read, Write};
use std::os::unix::fs::PermissionsExt;
use std::os::unix::net::{UnixListener, UnixStream};
use std::path::{Path, PathBuf};
use std::process::{Child, Command};
use std::time::{Duration, Instant};

use serde_json::{json, Value};

const SID: &str = "abcdefghijklmnop";
const WAIT: Duration = Duration::from_secs(5);

const ENTER: u16 = 0;
const LEAVE: u16 = 1;
const PREEDIT: u16 = 2;
const COMMIT: u16 = 3;
const DELETE: u16 = 4;
const DONE: u16 = 5;

const REGISTRY: u32 = 2;
const COMPOSITOR: u32 = 4;
const WM_BASE: u32 = 5;
const SEAT: u32 = 6;
const MANAGER: u32 = 7;
const SURFACE: u32 = 8;
const XDG_SURFACE: u32 = 9;
const TOPLEVEL: u32 = 10;
const TEXT_INPUT: u32 = 11;

struct Host {
    child: Child,
    dir: PathBuf,
}

impl Drop for Host {
    fn drop(&mut self) {
        let _ = self.child.kill();
        let _ = self.child.wait();
        let _ = std::fs::remove_dir_all(&self.dir);
    }
}

struct Control {
    stream: UnixStream,
    buf: Vec<u8>,
}

impl Control {
    fn send(&mut self, v: Value) {
        let j = serde_json::to_vec(&v).unwrap();
        let mut m = ((j.len() + 1) as u32).to_le_bytes().to_vec();
        m.push(1);
        m.extend(j);
        self.stream.write_all(&m).unwrap();
    }

    fn recv(&mut self, ty: &str) -> Value {
        let end = Instant::now() + WAIT;
        loop {
            while self.buf.len() >= 4 {
                let n = u32::from_le_bytes(self.buf[..4].try_into().unwrap()) as usize;
                if self.buf.len() < 4 + n {
                    break;
                }
                let msg: Vec<u8> = self.buf.drain(..4 + n).collect();
                if msg[4] == 1 {
                    let v: Value = serde_json::from_slice(&msg[5..]).unwrap();
                    if v["type"] == ty {
                        return v;
                    }
                }
            }
            assert!(Instant::now() < end, "no {ty} from the host");
            fill(&mut self.stream, &mut self.buf);
        }
    }
}

fn fill(stream: &mut UnixStream, buf: &mut Vec<u8>) {
    let mut b = [0u8; 65536];
    match stream.read(&mut b) {
        Ok(0) => panic!("the host closed its socket"),
        Ok(n) => buf.extend_from_slice(&b[..n]),
        Err(e) if matches!(e.kind(), ErrorKind::WouldBlock | ErrorKind::TimedOut) => {}
        Err(e) => panic!("read failed: {e}"),
    }
}

type Event = (u32, u16, Vec<u8>);

struct Client {
    stream: UnixStream,
    buf: Vec<u8>,
    next_id: u32,
}

impl Client {
    fn req(&mut self, obj: u32, op: u16, args: &[u8]) {
        let mut m = obj.to_le_bytes().to_vec();
        m.extend((((8 + args.len()) as u32) << 16 | op as u32).to_le_bytes());
        m.extend_from_slice(args);
        self.stream.write_all(&m).unwrap();
    }

    fn until(&mut self, stop: impl Fn(&Event) -> bool) -> Vec<Event> {
        let end = Instant::now() + WAIT;
        let mut out = Vec::new();
        loop {
            while self.buf.len() >= 8 {
                let obj = u32::from_le_bytes(self.buf[..4].try_into().unwrap());
                let so = u32::from_le_bytes(self.buf[4..8].try_into().unwrap());
                let size = (so >> 16) as usize;
                if self.buf.len() < size {
                    break;
                }
                let e = (obj, (so & 0xffff) as u16, self.buf[8..size].to_vec());
                self.buf.drain(..size);
                if e.0 == 1 && e.1 == 0 {
                    panic!("protocol error: {:?}", read_string(&e.2[8..]).0);
                }
                let last = stop(&e);
                out.push(e);
                if last {
                    return out;
                }
            }
            assert!(Instant::now() < end, "timed out; got {out:?}");
            fill(&mut self.stream, &mut self.buf);
        }
    }

    fn roundtrip(&mut self) -> Vec<Event> {
        let cb = self.next_id;
        self.next_id += 1;
        self.req(1, 0, &cb.to_le_bytes());
        self.until(|e| e.0 == cb && e.1 == 0)
    }

    fn text_input_until(&mut self, stop: u16) -> Vec<(u16, Vec<u8>)> {
        let events = self.until(|e| e.0 == TEXT_INPUT && e.1 == stop);
        events.into_iter().filter(|e| e.0 == TEXT_INPUT).map(|e| (e.1, e.2)).collect()
    }
}

fn string(s: &str) -> Vec<u8> {
    let mut b = ((s.len() + 1) as u32).to_le_bytes().to_vec();
    b.extend_from_slice(s.as_bytes());
    b.push(0);
    while !b.len().is_multiple_of(4) {
        b.push(0);
    }
    b
}

fn read_string(a: &[u8]) -> (String, usize) {
    let n = u32::from_le_bytes(a[..4].try_into().unwrap()) as usize;
    let s = String::from_utf8(a[4..4 + n - 1].to_vec()).unwrap();
    (s, 4 + n.div_ceil(4) * 4)
}

fn ints(a: &[u8]) -> Vec<i32> {
    a.chunks(4).map(|c| i32::from_le_bytes(c.try_into().unwrap())).collect()
}

fn args(values: &[i32]) -> Vec<u8> {
    values.iter().flat_map(|v| v.to_le_bytes()).collect()
}

fn start() -> (Host, Control, Client) {
    let nanos = std::time::SystemTime::now().duration_since(std::time::UNIX_EPOCH).unwrap().as_nanos();
    let dir = std::env::temp_dir().join(format!("wh-text-input-{}-{nanos}", std::process::id()));
    let control_dir = dir.join("imbatranim-wayland");
    std::fs::create_dir_all(&control_dir).unwrap();
    std::fs::set_permissions(&dir, std::fs::Permissions::from_mode(0o700)).unwrap();
    let control_path = control_dir.join("control.sock");
    let listener = UnixListener::bind(&control_path).unwrap();
    let child = Command::new(env!("CARGO_BIN_EXE_imbatranim-wayland-host"))
        .arg("--control")
        .arg(&control_path)
        .env("XDG_RUNTIME_DIR", &dir)
        .spawn()
        .unwrap();
    let host = Host { child, dir: dir.clone() };
    let (stream, _) = listener.accept().unwrap();
    stream.set_read_timeout(Some(Duration::from_millis(100))).unwrap();
    let mut control = Control { stream, buf: Vec::new() };
    assert_eq!(control.recv("hello")["version"], 10);
    control.send(json!({"type": "session_open", "session": SID, "width": 800, "height": 600, "ratio": 1}));
    let ready = control.recv("session_ready");
    let socket = dir.join(ready["display"].as_str().unwrap());
    let client = connect(&socket);
    (host, control, client)
}

fn connect(socket: &Path) -> Client {
    let stream = UnixStream::connect(socket).unwrap();
    stream.set_read_timeout(Some(Duration::from_millis(100))).unwrap();
    Client { stream, buf: Vec::new(), next_id: REGISTRY + 1 }
}

fn toplevel_with_text_input(client: &mut Client) {
    client.req(1, 1, &REGISTRY.to_le_bytes());
    let mut globals = std::collections::HashMap::new();
    for (obj, op, a) in client.roundtrip() {
        if obj == REGISTRY && op == 0 {
            let (iface, _) = read_string(&a[4..]);
            globals.insert(iface, u32::from_le_bytes(a[..4].try_into().unwrap()));
        }
    }
    for (iface, version, id) in [
        ("wl_compositor", 4, COMPOSITOR),
        ("xdg_wm_base", 1, WM_BASE),
        ("wl_seat", 5, SEAT),
        ("zwp_text_input_manager_v3", 1, MANAGER),
    ] {
        let mut a = globals[iface].to_le_bytes().to_vec();
        a.extend(string(iface));
        a.extend(args(&[version, id as i32]));
        client.req(REGISTRY, 0, &a);
    }
    client.req(COMPOSITOR, 0, &SURFACE.to_le_bytes());
    client.req(WM_BASE, 2, &args(&[XDG_SURFACE as i32, SURFACE as i32]));
    client.req(XDG_SURFACE, 1, &TOPLEVEL.to_le_bytes());
    client.req(SURFACE, 6, &[]);
    client.req(MANAGER, 1, &args(&[TEXT_INPUT as i32, SEAT as i32]));
    client.next_id = TEXT_INPUT + 1;
    client.req(TEXT_INPUT, 1, &[]);
    client.req(TEXT_INPUT, 7, &[]);
    let early: Vec<_> = client.roundtrip().into_iter().filter(|e| e.0 == TEXT_INPUT).collect();
    assert_eq!(early, vec![]);
}

#[test]
fn a_field_with_the_keyboard_reaches_the_backend_and_its_edits_reach_the_app() {
    let (_host, mut control, mut client) = start();
    toplevel_with_text_input(&mut client);

    control.send(json!({"type": "focus", "session": SID, "toplevel": 1}));
    let enter = client.text_input_until(ENTER);
    assert_eq!(enter, vec![(ENTER, SURFACE.to_le_bytes().to_vec())]);

    client.req(TEXT_INPUT, 1, &[]);
    client.req(TEXT_INPUT, 5, &args(&[0x1 | 0x2, 6]));
    let mut surrounding = string("ana@ș");
    surrounding.extend(args(&[6, 6]));
    client.req(TEXT_INPUT, 3, &surrounding);
    client.req(TEXT_INPUT, 6, &args(&[30, 4, 2, 18]));
    client.req(TEXT_INPUT, 7, &[]);
    assert_eq!(
        control.recv("text_input"),
        json!({"type": "text_input", "session": SID, "toplevel": 1, "enabled": true, "purpose": "email",
               "hints": ["completion", "spellcheck"], "text": "ana@ș", "cursor": 6, "anchor": 6,
               "rect": {"x": 30, "y": 4, "width": 2, "height": 18}, "cause": "input_method"})
    );

    control.send(json!({"type": "text_edit", "session": SID, "toplevel": 1,
                        "delete": {"before": 99, "after": 0}, "commit": "x", "preedit": {"text": "zi"}}));
    let ev = client.text_input_until(DONE);
    assert_eq!(ev.iter().map(|e| e.0).collect::<Vec<_>>(), [DELETE, COMMIT, PREEDIT, DONE]);
    assert_eq!(ints(&ev[0].1), [6, 0]);
    assert_eq!(read_string(&ev[1].1).0, "x");
    let (preedit, at) = read_string(&ev[2].1);
    assert_eq!((preedit.as_str(), ints(&ev[2].1[at..])), ("zi", vec![2, 2]));
    assert_eq!(ints(&ev[3].1), [2]);

    control.send(json!({"type": "text_edit", "session": SID, "toplevel": 1, "commit": "a\u{0}b"}));
    control.send(json!({"type": "text_edit", "session": SID, "toplevel": 99, "commit": "c"}));
    control.send(json!({"type": "text_edit", "session": SID, "toplevel": 1}));
    assert_eq!(client.text_input_until(DONE), vec![(DONE, 2u32.to_le_bytes().to_vec())]);

    client.req(TEXT_INPUT, 7, &[]);
    client.roundtrip();
    control.send(json!({"type": "focus", "session": SID, "toplevel": null}));
    assert_eq!(client.text_input_until(LEAVE), vec![(LEAVE, SURFACE.to_le_bytes().to_vec())]);
    let off = control.recv("text_input");
    assert_eq!((off["toplevel"].clone(), off["enabled"].clone(), off["text"].clone()), (json!(1), json!(false), json!(null)));

    control.send(json!({"type": "focus", "session": SID, "toplevel": 1}));
    client.text_input_until(ENTER);
    client.req(TEXT_INPUT, 1, &[]);
    client.req(TEXT_INPUT, 7, &[]);
    let fresh = control.recv("text_input");
    assert_eq!(
        (fresh["enabled"].clone(), fresh["purpose"].clone(), fresh["text"].clone(), fresh["rect"].clone()),
        (json!(true), json!("normal"), json!(null), json!(null))
    );

    control.send(json!({"type": "resync", "session": SID}));
    assert_eq!(control.recv("text_input")["enabled"], json!(true));
    client.req(TEXT_INPUT, 0, &[]);
    assert_eq!(control.recv("text_input")["enabled"], json!(false));
}

const KEYBOARD: u32 = 12;
/// `wl_keyboard`'s key event.
const KEY: u16 = 3;
/// Keys by their evdev codes. With AltGr, 1 is a tilde on the Romanian layout, and 9 an acute accent.
const ALT_GR: u32 = 100;
const SHIFT: u32 = 42;
const CTRL: u32 = 29;
const ALT: u32 = 56;
const SUPER: u32 = 125;
const DIGIT_1: u32 = 2;
const DIGIT_9: u32 = 10;
const E: u32 = 18;
const X: u32 = 45;
const N: u32 = 49;

/// What an app hears of the keys: the ones that went down (true) or up, and the text its field got.
#[derive(Debug, PartialEq)]
enum Heard {
    Key(u32, bool),
    Text(String),
}

/// An app with a keyboard, and a text field that is on while its window has it.
fn app_with_a_field(client: &mut Client, control: &mut Control, toplevel: u32) {
    toplevel_with_text_input(client);
    client.req(SEAT, 1, &KEYBOARD.to_le_bytes());
    client.next_id = KEYBOARD + 1;
    client.roundtrip();
    focus(control, toplevel);
    client.text_input_until(ENTER);
    switch(client, true);
}

fn switch(client: &mut Client, on: bool) {
    client.req(TEXT_INPUT, if on { 1 } else { 2 }, &[]);
    client.req(TEXT_INPUT, 7, &[]);
    client.roundtrip();
}

fn focus(control: &mut Control, toplevel: u32) {
    control.send(json!({"type": "focus", "session": SID, "toplevel": toplevel}));
}

fn key(control: &mut Control, keycode: u32, pressed: bool) {
    control.send(json!({"type": "key", "session": SID, "keycode": keycode, "pressed": pressed}));
}

fn tap(control: &mut Control, keycode: u32) {
    key(control, keycode, true);
    key(control, keycode, false);
}

/// AltGr held, a digit, and AltGr let go: the accent on that digit.
fn accent(control: &mut Control, digit: u32) {
    key(control, ALT_GR, true);
    tap(control, digit);
    key(control, ALT_GR, false);
}

fn romanian(control: &mut Control) {
    control.send(json!({"type": "keyboard_layout", "session": SID, "layout": "ro"}));
}

/// Everything the app has heard by now. Keys that only change others (AltGr, Shift, Ctrl, Alt, Super) are left out.
fn heard(control: &mut Control, client: &mut Client) -> Vec<Heard> {
    control.send(json!({"type": "session_open", "session": SID, "width": 800, "height": 600, "ratio": 1}));
    control.recv("session_ready");
    let mut out = Vec::new();
    for (object, op, a) in client.roundtrip() {
        if object == KEYBOARD && op == KEY {
            let v = ints(&a);
            if ![ALT_GR, SHIFT, CTRL, ALT, SUPER].contains(&(v[2] as u32)) {
                out.push(Heard::Key(v[2] as u32, v[3] == 1));
            }
        } else if object == TEXT_INPUT && op == COMMIT {
            out.push(Heard::Text(read_string(&a).0));
        }
    }
    out
}

fn text(s: &str) -> Heard {
    Heard::Text(s.into())
}

#[test]
fn an_accent_and_a_letter_reach_a_field_as_one_letter_and_no_key() {
    let (_host, mut control, mut client) = start();
    romanian(&mut control);
    app_with_a_field(&mut client, &mut control, 1);
    accent(&mut control, DIGIT_9);
    assert_eq!(heard(&mut control, &mut client), []);
    key(&mut control, E, true);
    let events = client.text_input_until(DONE);
    assert_eq!(events.iter().map(|e| e.0).collect::<Vec<_>>(), [COMMIT, DONE]);
    assert_eq!(read_string(&events[0].1).0, "é");
    // The field has made one commit here and one before it had the keyboard.
    assert_eq!(ints(&events[1].1), [2]);
    key(&mut control, E, false);
    // The next letter is a plain one again, down and up.
    tap(&mut control, E);
    assert_eq!(heard(&mut control, &mut client), [Heard::Key(E, true), Heard::Key(E, false)]);

    accent(&mut control, DIGIT_9);
    key(&mut control, SHIFT, true);
    tap(&mut control, E);
    key(&mut control, SHIFT, false);
    assert_eq!(heard(&mut control, &mut client), [text("É")]);
}

#[test]
fn a_key_that_makes_nothing_with_the_accent_goes_on_alone() {
    let (_host, mut control, mut client) = start();
    romanian(&mut control);
    app_with_a_field(&mut client, &mut control, 1);
    accent(&mut control, DIGIT_9);
    tap(&mut control, X);
    tap(&mut control, E);
    let plain = [Heard::Key(X, true), Heard::Key(X, false), Heard::Key(E, true), Heard::Key(E, false)];
    assert_eq!(heard(&mut control, &mut client), plain);
    // An accent after an accent waits for a letter of its own.
    accent(&mut control, DIGIT_9);
    accent(&mut control, DIGIT_1);
    tap(&mut control, N);
    assert_eq!(heard(&mut control, &mut client), [text("ñ")]);
}

#[test]
fn a_shortcut_is_no_letter_for_an_accent() {
    let (_host, mut control, mut client) = start();
    romanian(&mut control);
    app_with_a_field(&mut client, &mut control, 1);
    for held in [CTRL, ALT, SUPER] {
        accent(&mut control, DIGIT_9);
        key(&mut control, held, true);
        tap(&mut control, E);
        key(&mut control, held, false);
        tap(&mut control, E);
        let plain = || [Heard::Key(E, true), Heard::Key(E, false)];
        let twice = plain().into_iter().chain(plain()).collect::<Vec<_>>();
        assert_eq!(heard(&mut control, &mut client), twice, "with key {held} down");
    }
}

#[test]
fn an_accent_is_forgotten_with_the_field_it_was_typed_in() {
    let (host, mut control, mut client) = start();
    romanian(&mut control);
    app_with_a_field(&mut client, &mut control, 1);
    let mut other = connect(&host.dir.join(format!("wayland-{SID}")));
    app_with_a_field(&mut other, &mut control, 2);
    let plain = || [Heard::Key(E, true), Heard::Key(E, false)];

    accent(&mut control, DIGIT_9);
    assert_eq!(heard(&mut control, &mut other), []);
    focus(&mut control, 1);
    client.text_input_until(ENTER);
    switch(&mut client, true);
    tap(&mut control, E);
    assert_eq!(heard(&mut control, &mut client), plain());

    // Off and on again: the next field of the same window.
    accent(&mut control, DIGIT_9);
    heard(&mut control, &mut client);
    switch(&mut client, false);
    switch(&mut client, true);
    tap(&mut control, E);
    assert_eq!(heard(&mut control, &mut client), plain());

    // With no field on, both keys are the app's.
    switch(&mut client, false);
    accent(&mut control, DIGIT_9);
    tap(&mut control, E);
    let both = [Heard::Key(DIGIT_9, true), Heard::Key(DIGIT_9, false)].into_iter().chain(plain());
    assert_eq!(heard(&mut control, &mut client), both.collect::<Vec<_>>());
}

#[test]
fn a_key_that_stayed_in_the_host_comes_up_there_too_wherever_the_keyboard_went() {
    let (_host, mut control, mut client) = start();
    romanian(&mut control);
    app_with_a_field(&mut client, &mut control, 1);
    key(&mut control, ALT_GR, true);
    key(&mut control, DIGIT_9, true);
    heard(&mut control, &mut client);
    switch(&mut client, false);
    key(&mut control, DIGIT_9, false);
    key(&mut control, ALT_GR, false);
    assert_eq!(heard(&mut control, &mut client), []);
    // Its next press is an ordinary one, also when the host never heard it come up.
    let whole = || [Heard::Key(DIGIT_9, true), Heard::Key(DIGIT_9, false)];
    tap(&mut control, DIGIT_9);
    assert_eq!(heard(&mut control, &mut client), whole());
    switch(&mut client, true);
    key(&mut control, ALT_GR, true);
    key(&mut control, DIGIT_9, true);
    key(&mut control, ALT_GR, false);
    heard(&mut control, &mut client);
    switch(&mut client, false);
    tap(&mut control, DIGIT_9);
    assert_eq!(heard(&mut control, &mut client), whole());
}
