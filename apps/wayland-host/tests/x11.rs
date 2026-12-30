//! X11 apps, with a play X server in Xwayland's place. The host starts this test binary as its Xwayland. That process
//! answers the host's window manager, and does for an X11 app what a test tells it over the X display's socket.

mod common;

use std::collections::HashMap;
use std::io::{BufRead, BufReader, Read, Write};
use std::os::fd::{FromRawFd, RawFd};
use std::os::unix::fs::PermissionsExt;
use std::os::unix::net::{UnixListener, UnixStream};
use std::sync::{Arc, Condvar, Mutex};
use std::time::Duration;

use common::{args, start, Client, Control, Host, Toplevel, SID};
use serde_json::{json, Value};

/// An X11 app and its one window, played by the X server.
struct App {
    words: BufReader<UnixStream>,
}

impl App {
    /// Tells the server what the app does (see `play`). Once the host has heard of it, the server answers with what
    /// was pasted, with the types the app was offered, or else with what the window says it is then: `full` screen or
    /// `none`.
    fn does(&mut self, what: &str) -> String {
        self.words.get_mut().write_all(format!("{what}\n").as_bytes()).unwrap();
        let mut answer = String::new();
        self.words.read_line(&mut answer).unwrap();
        assert!(!answer.is_empty(), "the X server is gone after \"{what}\"");
        answer.trim_end().into()
    }
}

/// A session whose first X11 app has made its window and hasn't shown it.
fn with_x11_app() -> (Host, Control, App) {
    x11_app_after(None)
}

/// The same, where the tab has sent `clipboard` before the app connects, so before Xwayland starts.
fn x11_app_after(clipboard: Option<&str>) -> (Host, Control, App) {
    // One at a time: a host lets go of its X display for a moment as it starts Xwayland, and another could take it.
    static STARTING: Mutex<()> = Mutex::new(());
    let _starting = STARTING.lock();
    let exe = std::env::current_exe().unwrap();
    let dir = std::env::temp_dir().join(format!("play-x-{}", std::process::id()));
    std::fs::create_dir_all(&dir).unwrap();
    let script = dir.join("Xwayland");
    let line = format!("#!/bin/sh\nPLAY_X=\"$*\" exec '{}' --exact the_x_server --nocapture\n", exe.display());
    std::fs::write(&script, line).unwrap();
    std::fs::set_permissions(&script, std::fs::Permissions::from_mode(0o700)).unwrap();
    let (host, mut control) = start(&["--xwayland", script.to_str().unwrap()]);
    control.send(json!({"type": "session_open", "session": SID, "width": 800, "height": 600, "ratio": 1}));
    let display = control.recv("session_ready")["x11_display"].as_u64().expect("an X display");
    if let Some(text) = clipboard {
        control.send(json!({"type": "clipboard", "session": SID, "text": text}));
        control.settle();
    }
    let words = UnixStream::connect(format!("/tmp/.X11-unix/X{display}")).unwrap();
    words.set_read_timeout(Some(Duration::from_secs(10))).unwrap();
    let mut app = App { words: BufReader::new(words) };
    app.does("window");
    std::fs::remove_dir_all(&dir).unwrap();
    (host, control, app)
}

/// The next `toplevel_created` or `request`, as its type, or as what was asked.
fn said(control: &mut Control) -> String {
    let v = control.next_of(&["toplevel_created", "request"], Duration::from_secs(10)).expect("a message");
    v["action"].as_str().or(v["type"].as_str()).unwrap().into()
}

fn configure(control: &mut Control, toplevel: &Value, fullscreen: bool) {
    control.send(json!({"type": "configure", "session": SID, "toplevel": toplevel, "width": 640, "height": 480,
        "maximized": false, "fullscreen": fullscreen}));
    control.settle();
}

#[test]
fn an_app_that_says_it_before_its_window_shows_asks_once_the_tab_knows_the_window() {
    let (_host, mut control, mut app) = with_x11_app();
    for step in ["state full", "map", "surface", "picture"] {
        app.does(step);
    }
    assert_eq!(said(&mut control), "toplevel_created");
    assert_eq!(said(&mut control), "fullscreen");
}

#[test]
fn an_app_that_asks_right_after_showing_its_window_is_heard() {
    // Before the window has a surface, and with one but before its first picture.
    for steps in [["ask 1", "surface"], ["surface", "ask 1"]] {
        let (_host, mut control, mut app) = with_x11_app();
        for step in ["map", steps[0], steps[1], "picture"] {
            app.does(step);
        }
        assert_eq!(said(&mut control), "toplevel_created", "{steps:?}");
        assert_eq!(said(&mut control), "fullscreen", "{steps:?}");
    }
}

#[test]
fn a_window_the_tab_doesnt_know_yet_is_told_at_once() {
    let (_host, mut control, mut app) = with_x11_app();
    app.does("map");
    assert_eq!([app.does("ask 1"), app.does("ask 0"), app.does("surface")], ["full", "none", "none"]);
    assert_eq!([app.does("ask 1"), app.does("ask 0"), app.does("ask 1")], ["full", "none", "full"]);
    app.does("picture");
    assert_eq!([said(&mut control), said(&mut control)], ["toplevel_created", "fullscreen"]);
}

#[test]
fn an_app_that_takes_it_back_before_its_first_picture_asks_for_nothing() {
    for steps in [["ask 1", "ask 0", "surface"], ["surface", "ask 1", "ask 0"], ["ask 1", "surface", "ask 0"]] {
        let (_host, mut control, mut app) = with_x11_app();
        for step in ["map", steps[0], steps[1], steps[2], "picture"] {
            app.does(step);
        }
        assert_eq!(said(&mut control), "toplevel_created", "{steps:?}");
        assert_eq!(control.sent_by_now("request"), Vec::<Value>::new(), "{steps:?}");
    }
}

#[test]
fn a_window_that_shows_already_asks_at_once() {
    let (_host, mut control, mut app) = with_x11_app();
    for step in ["map", "surface", "picture"] {
        app.does(step);
    }
    // It is full screen only when the tab says so.
    assert_eq!([app.does("ask 1"), app.does("ask 0")], ["none", "none"]);
    assert_eq!(said(&mut control), "toplevel_created");
    assert_eq!([said(&mut control), said(&mut control)], ["fullscreen", "unfullscreen"]);
}

#[test]
fn the_state_is_the_window_managers_from_the_moment_the_window_shows() {
    let (_host, mut control, mut app) = with_x11_app();
    for step in ["state full", "map", "surface", "picture"] {
        app.does(step);
    }
    let id = control.recv("toplevel_created")["toplevel"].clone();
    assert_eq!(said(&mut control), "fullscreen");
    configure(&mut control, &id, true);
    assert_eq!(app.does("state?"), "full");
    configure(&mut control, &id, false);
    assert_eq!(app.does("state?"), "none");

    // What the app writes there itself later is no wish.
    app.does("state full");
    assert_eq!(control.sent_by_now("request"), Vec::<Value>::new());
}

#[test]
fn a_window_shown_again_is_full_screen_only_if_the_app_says_so_again() {
    let (_host, mut control, mut app) = with_x11_app();
    for step in ["state full", "map", "surface", "picture", "hide", "state none", "map", "surface", "picture"] {
        app.does(step);
    }
    assert_eq!([said(&mut control), said(&mut control)], ["toplevel_created", "fullscreen"]);
    let id = control.recv("toplevel_created")["toplevel"].clone();
    assert_eq!(control.sent_by_now("request"), Vec::<Value>::new());
    configure(&mut control, &id, true);
    assert_eq!(app.does("state?"), "full");
}

/// What an X11 app is told it can have the tab's `text` as, in both selections.
fn offered(text: &str) -> [String; 2] {
    let (_host, mut control, mut app) = with_x11_app();
    control.send(json!({"type": "clipboard", "session": SID, "text": text}));
    control.settle();
    [app.does("types CLIPBOARD"), app.does("types PRIMARY")]
}

#[test]
fn text_that_latin_1_cannot_hold_is_not_offered_as_string() {
    // Romanian ă is not in Latin-1, â is.
    assert_eq!(offered("ăâ"), ["TARGETS TIMESTAMP UTF8_STRING TEXT"; 2]);
}

#[test]
fn text_that_latin_1_can_hold_is_offered_as_string_too() {
    // The last letter of Latin-1 is ÿ.
    assert_eq!(offered("é ÿ plain"), ["TARGETS TIMESTAMP UTF8_STRING TEXT STRING"; 2]);
}

/// The same for text that the tab sent before the first X11 app.
fn offered_at_the_start(text: &str) -> [String; 2] {
    let (_host, _control, mut app) = x11_app_after(Some(text));
    [app.does("types CLIPBOARD"), app.does("types PRIMARY")]
}

#[test]
fn text_held_when_xwayland_starts_is_offered_as_string_only_if_latin_1_holds_it() {
    assert_eq!(offered_at_the_start("ăâ"), ["TARGETS TIMESTAMP UTF8_STRING TEXT"; 2]);
    assert_eq!(offered_at_the_start("é"), ["TARGETS TIMESTAMP UTF8_STRING TEXT STRING"; 2]);
}

#[test]
fn a_menu_that_asks_for_full_screen_is_left_as_it_is() {
    let (_host, mut control, mut app) = with_x11_app();
    for step in ["map", "surface", "picture"] {
        app.does(step);
    }
    assert_eq!(said(&mut control), "toplevel_created");
    // No window manager handles a menu, neither before it shows nor after.
    app.does("menu");
    app.does("map");
    assert_eq!(app.does("ask 1"), "none");
    app.does("surface");
    app.does("picture");
    control.recv("popup_created");
    assert_eq!(app.does("ask 1"), "none");
    assert_eq!(control.sent_by_now("request"), Vec::<Value>::new());
}

#[test]
fn a_window_that_pastes_again_is_answered_again() {
    let (_host, mut control, mut app) = with_x11_app();
    for text in ["ăâ", "plain"] {
        control.send(json!({"type": "clipboard", "session": SID, "text": text}));
        control.settle();
        assert_eq!([app.does("paste"), app.does("paste")], [text; 2]);
    }
}

// The play X server.

const ROOT: u32 = 1;
const WINDOW: u32 = 0x40_0001;
/// An override-redirect window, as a menu is.
const MENU: u32 = 0x40_0002;
const SERIAL: u32 = 7;
/// X's own numbers for requests, events and the atom type ATOM.
const CREATE_NOTIFY: u8 = 16;
const UNMAP_NOTIFY: u8 = 18;
const MAP_NOTIFY: u8 = 19;
const MAP_REQUEST: u8 = 20;
const PROPERTY_NOTIFY: u8 = 28;
const SELECTION_REQUEST: u8 = 30;
const SELECTION_NOTIFY: u8 = 31;
const CLIENT_MESSAGE: u8 = 33;
const ATOM: u32 = 4;
const WM_HINTS: u32 = 35;

struct X {
    out: UnixStream,
    sequence: u16,
    atoms: HashMap<String, u32>,
    /// What was written to a window's properties, by window and property, when it is a list of 4-byte words.
    properties: HashMap<(u32, u32), Vec<u32>>,
    /// The same for text.
    texts: HashMap<(u32, u32), String>,
    /// Who holds each selection.
    owners: HashMap<u32, u32>,
    /// The property that each answer to a request for a selection names, 0 for a refusal.
    answers: Vec<u32>,
    /// How often the window manager read a window's `WM_HINTS`.
    hints_read: u32,
}

impl X {
    fn atom(&mut self, name: &str) -> u32 {
        let next = 100 + self.atoms.len() as u32;
        *self.atoms.entry(name.into()).or_insert(next)
    }

    fn name(&self, atom: u32) -> String {
        self.atoms.iter().find(|(_, a)| **a == atom).map(|(name, _)| name.clone()).unwrap()
    }

    /// A reply or an event of 32 bytes: its first two bytes, then 4-byte words after the sequence number.
    fn send(&mut self, first: [u8; 2], words: &[u32], more: &[u32]) {
        let mut m = first.to_vec();
        m.extend(self.sequence.to_le_bytes());
        m.extend(words.iter().flat_map(|w| w.to_le_bytes()));
        m.resize(32, 0);
        m.extend(more.iter().flat_map(|w| w.to_le_bytes()));
        self.out.write_all(&m).unwrap();
    }

    fn answer(&mut self, op: u8, minor: u8, body: &[u8]) {
        let word = |i: usize| u32::from_le_bytes(body[i * 4..i * 4 + 4].try_into().unwrap());
        let name = || {
            let n = u16::from_le_bytes([body[0], body[1]]) as usize;
            String::from_utf8(body[4..4 + n].to_vec()).unwrap()
        };
        const EXTENSIONS: [&str; 4] = ["XFIXES", "RANDR", "Composite", "X-Resource"];
        match op {
            // GetGeometry: 4 by 4 at 0, 0.
            14 => self.send([1, 24], &[0, ROOT, 0, 4 | 4 << 16], &[]),
            16 => {
                let atom = self.atom(&name());
                self.send([1, 0], &[0, atom], &[]);
            }
            // ChangeProperty.
            18 if body[12] == 32 => {
                let words = (0..word(4) as usize).map(|i| word(5 + i)).collect();
                self.properties.insert((word(0), word(1)), words);
            }
            // GetProperty.
            20 => {
                let (window, property) = (word(0), word(1));
                self.hints_read += u32::from(property == WM_HINTS);
                match self.properties.get(&(window, property)).cloned() {
                    Some(p) => self.send([1, 32], &[p.len() as u32, ATOM, 0, p.len() as u32], &p),
                    None => self.send([1, 0], &[], &[]),
                }
            }
            18 if body[12] == 8 => {
                let text = String::from_utf8(body[20..20 + word(4) as usize].to_vec()).unwrap();
                self.texts.insert((word(0), word(1)), text);
            }
            // SetSelectionOwner.
            22 => {
                self.owners.insert(word(1), word(0));
            }
            // SendEvent, of an answer to a request for a selection.
            25 if body[8] == SELECTION_NOTIFY => self.answers.push(word(7)),
            // GetAtomName (none) and GetInputFocus.
            17 | 43 => self.send([1, 0], &[], &[]),
            // QueryExtension: whether it is there, its own request number, its first event and error.
            98 => {
                let at = EXTENSIONS.iter().position(|e| *e == name()).map(|i| i as u32);
                let words = at.map_or([0, 0], |i| [0, 1 | (128 + i) << 8 | (70 + 10 * i) << 16 | (140 + 10 * i) << 24]);
                self.send([1, 0], &words, &[]);
            }
            // XFixes' version, RandR's primary output (none), X-Resource's processes (none).
            128 if minor == 0 => self.send([1, 0], &[], &[]),
            129 if minor == 31 => self.send([1, 0], &[], &[]),
            131 => self.send([1, 0], &[], &[]),
            _ => {}
        }
    }
}

fn read_exact(from: &mut UnixStream, n: usize) -> Vec<u8> {
    let mut b = vec![0; n];
    if from.read_exact(&mut b).is_err() {
        // The host is gone, and nobody waits for this process.
        std::process::exit(0);
    }
    b
}

fn greet(wm: &mut UnixStream) {
    let hello = read_exact(wm, 12);
    let padded = |at: usize| (u16::from_le_bytes([hello[at], hello[at + 1]]) as usize).next_multiple_of(4);
    read_exact(wm, padded(6) + padded(8));
    // No vendor and no pixmap format, one screen of 800 by 600 with one visual at depth 24.
    let mut m: Vec<u8> = Vec::new();
    let word = |m: &mut Vec<u8>, w: &[u32]| m.extend(w.iter().flat_map(|w| w.to_le_bytes()));
    word(&mut m, &[0, 0x20_0000, 0x1f_ffff, 0]);
    m.extend([0, 0, 0xff, 0xff, 1, 0, 0, 0, 32, 32, 8, 255, 0, 0, 0, 0]);
    word(&mut m, &[ROOT, 2, 0xff_ffff, 0, 0, 800 | 600 << 16, 200 | 150 << 16, 1 | 1 << 16, 3]);
    m.extend([0, 0, 24, 1, 24, 0, 1, 0, 0, 0, 0, 0]);
    word(&mut m, &[3]);
    m.extend([4, 8, 0, 1]);
    word(&mut m, &[0xff_0000, 0xff00, 0xff, 0]);
    let mut hello = vec![1, 0, 11, 0, 0, 0];
    hello.extend((m.len() as u16 / 4).to_le_bytes());
    hello.extend(m);
    wm.write_all(&hello).unwrap();
}

/// The host runs this one as its Xwayland. On its own it does nothing.
#[test]
fn the_x_server() {
    let Ok(called_with) = std::env::var("PLAY_X") else { return };
    let words: Vec<&str> = called_with.split(' ').collect();
    let fd = |name: &str| -> RawFd {
        words[words.iter().rposition(|w| *w == name).unwrap() + 1].parse().unwrap()
    };
    // SAFETY: the host leaves these open for its Xwayland, and nothing else here owns them.
    let (mut wm, listener, mut ready, wayland) = unsafe {
        let wayland: RawFd = std::env::var("WAYLAND_SOCKET").unwrap().parse().unwrap();
        (
            UnixStream::from_raw_fd(fd("-wm")),
            UnixListener::from_raw_fd(fd("-listenfd")),
            std::fs::File::from_raw_fd(fd("-displayfd")),
            UnixStream::from_raw_fd(wayland),
        )
    };
    ready.write_all(b"0\n").unwrap();
    let x = X {
        out: wm.try_clone().unwrap(),
        sequence: 0,
        atoms: HashMap::from([("WM_HINTS".into(), WM_HINTS)]),
        properties: HashMap::new(),
        texts: HashMap::new(),
        owners: HashMap::new(),
        answers: Vec::new(),
        hints_read: 0,
    };
    let x = Arc::new((Mutex::new(x), Condvar::new()));
    let answering = Arc::clone(&x);
    std::thread::spawn(move || {
        greet(&mut wm);
        loop {
            let head = read_exact(&mut wm, 4);
            let length = u16::from_le_bytes([head[2], head[3]]) as usize * 4;
            let body = read_exact(&mut wm, length - 4);
            let mut x = answering.0.lock().unwrap();
            x.sequence = x.sequence.wrapping_add(1);
            x.answer(head[0], head[1], &body);
            answering.1.notify_all();
        }
    });
    listener.set_nonblocking(false).unwrap();
    play(listener.accept().unwrap().0, &x, Client::over(wayland));
}

/// What the app does: `window` makes its window, `menu` makes a menu, to which the words after it then apply,
/// `state full` and `state none` write what it wants to be before it
/// shows, `map` asks to show it and `hide` takes it away, `ask 1` and `ask 0` send the message for full screen on and
/// off, `surface` gives the window its Wayland surface, `picture` draws. `state?` does nothing, for its answer.
/// `types CLIPBOARD` and `types PRIMARY` ask who holds that selection which types it can be had in. `paste` asks for the
/// clipboard's text, and takes the first answer for its own, as Tk does: it is that text, or `refused`.
fn play(told: UnixStream, x: &(Mutex<X>, Condvar), mut wayland: Client) {
    let mut say = told.try_clone().unwrap();
    let mut surface = Toplevel { surface: 0, xdg_surface: 0, toplevel: 0 };
    let mut serial = SERIAL;
    let mut window = WINDOW;
    for line in BufReader::new(told).lines().map_while(Result::ok) {
        let mut s = x.0.lock().unwrap();
        let (state, full) = (s.atom("_NET_WM_STATE"), s.atom("_NET_WM_STATE_FULLSCREEN"));
        let mut pasted = None;
        match line.as_str() {
            "window" => s.send([CREATE_NOTIFY, 0], &[ROOT, WINDOW, 0, 4 | 4 << 16], &[]),
            // The fifth word holds the border's width, then whether it is override-redirect.
            "menu" => {
                window = MENU;
                s.send([CREATE_NOTIFY, 0], &[ROOT, MENU, 0, 4 | 4 << 16, 1 << 16], &[]);
            }
            "state full" | "state none" => {
                s.properties.insert((window, state), if line == "state full" { vec![full] } else { Vec::new() });
                s.send([PROPERTY_NOTIFY, 0], &[window, state], &[]);
            }
            "map" if window == MENU => s.send([MAP_NOTIFY, 0], &[ROOT, MENU, 1], &[]),
            "map" => s.send([MAP_REQUEST, 0], &[ROOT, WINDOW], &[]),
            "hide" => s.send([UNMAP_NOTIFY, 0], &[window, window], &[]),
            "ask 1" | "ask 0" => {
                let on = u32::from(line == "ask 1");
                s.send([CLIENT_MESSAGE, 32], &[window, state, on, full], &[]);
            }
            "surface" => {
                surface.surface = wayland.new_id();
                let (compositor, shell) = (wayland.compositor, wayland.xwayland_shell);
                wayland.req(compositor, 0, &surface.surface.to_le_bytes());
                let role = wayland.new_id();
                wayland.req(shell, 1, &args(&[role as i32, surface.surface as i32]));
                serial += 1;
                wayland.req(role, 0, &args(&[serial as i32, 0]));
                wayland.req(surface.surface, 6, &[]);
                let message = s.atom("WL_SURFACE_SERIAL");
                drop(s);
                wayland.roundtrip();
                s = x.0.lock().unwrap();
                s.send([CLIENT_MESSAGE, 32], &[window, message, serial, 0], &[]);
            }
            "picture" => {
                drop(s);
                wayland.draw(surface, (4, 4), 0);
                wayland.roundtrip();
                s = x.0.lock().unwrap();
            }
            "state?" => {}
            "types CLIPBOARD" | "types PRIMARY" => {
                let (selection, targets) = (s.atom(&line["types ".len()..]), s.atom("TARGETS"));
                let owner = s.owners.get(&selection).copied().unwrap_or(0);
                s.send([SELECTION_REQUEST, 0], &[0, owner, WINDOW, selection, targets, targets], &[]);
            }
            "paste" => {
                let [selection, target, property] = ["CLIPBOARD", "UTF8_STRING", "PASTED"].map(|name| s.atom(name));
                let owner = s.owners.get(&selection).copied().unwrap_or(0);
                s.texts.remove(&(WINDOW, property));
                let answers = s.answers.len();
                s.send([SELECTION_REQUEST, 0], &[0, owner, WINDOW, selection, target, property], &[]);
                s = x.1.wait_while(s, |s| s.answers.len() == answers).unwrap();
                pasted = Some(match s.answers[answers] {
                    0 => "refused".into(),
                    p => s.texts.get(&(WINDOW, p)).cloned().unwrap_or_default(),
                });
            }
            other => panic!("the app can't do \"{other}\""),
        }
        // The window manager takes what it is told in order: once it reads this property again it has had all of it.
        // It reads it for a new window on its own, too.
        let read = s.hints_read + if line == "window" || line == "menu" { 2 } else { 1 };
        s.send([PROPERTY_NOTIFY, 0], &[WINDOW, WM_HINTS], &[]);
        let s = x.1.wait_while(s, |s| s.hints_read < read).unwrap();
        let list = |s: &X, name: &str| -> Vec<String> {
            let property = s.atoms.get(name).copied().unwrap_or(0);
            s.properties.get(&(window, property)).into_iter().flatten().map(|atom| s.name(*atom)).collect()
        };
        let answer = match pasted {
            Some(text) => text,
            None if line.starts_with("types") => list(&s, "TARGETS").join(" "),
            None if list(&s, "_NET_WM_STATE").contains(&"_NET_WM_STATE_FULLSCREEN".into()) => "full".into(),
            None => "none".into(),
        };
        drop(s);
        say.write_all(format!("{answer}\n").as_bytes()).unwrap();
    }
    std::process::exit(0);
}
