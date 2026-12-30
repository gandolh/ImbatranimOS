//! A host on a socket of its own and a hand-written Wayland client, for the end-to-end tests that need several windows.
#![allow(dead_code)]

use std::collections::HashMap;
use std::io::{ErrorKind, IoSlice, Read, Write};
use std::mem::MaybeUninit;
use std::os::fd::AsFd;
use std::os::unix::fs::PermissionsExt;
use std::os::unix::net::{UnixListener, UnixStream};
use std::path::{Path, PathBuf};
use std::process::{Child, Command};
use std::sync::atomic::{AtomicU32, Ordering};
use std::time::{Duration, Instant};

use rustix::net::{sendmsg, SendAncillaryBuffer, SendAncillaryMessage, SendFlags};
use rustix::process::{kill_process, waitpid, Pid, Signal, WaitOptions};
use serde_json::{json, Value};

pub const SID: &str = "abcdefghijklmnop";
const WAIT: Duration = Duration::from_secs(10);
const POLL: Duration = Duration::from_millis(20);

pub struct Host {
    child: Child,
    dir: PathBuf,
}

impl Host {
    /// Stops the host's process, so that what it is sent meanwhile waits for it.
    pub fn stop(&self) {
        kill_process(self.pid(), Signal::STOP).unwrap();
        waitpid(Some(self.pid()), WaitOptions::UNTRACED).unwrap();
    }

    /// Lets a stopped host go on.
    pub fn go_on(&self) {
        kill_process(self.pid(), Signal::CONT).unwrap();
    }

    fn pid(&self) -> Pid {
        Pid::from_child(&self.child)
    }
}

impl Drop for Host {
    fn drop(&mut self) {
        let _ = self.child.kill();
        let _ = self.child.wait();
        let _ = std::fs::remove_dir_all(&self.dir);
    }
}

/// What the host sends: a JSON message, or a picture of a window (`width` and `height` in pixels). Sound is left out.
#[derive(Debug, PartialEq)]
pub enum Message {
    Json(Value),
    Frame {
        window: u64,
        width: u32,
        height: u32,
    },
}

pub struct Control {
    stream: UnixStream,
    buf: Vec<u8>,
    /// The session's Wayland socket.
    pub socket: PathBuf,
    /// The rectangles of the last picture that `next` gave.
    pub drawn: Vec<Drawn>,
}

/// One rectangle of a picture: x, y, width and height in the window's pixels.
#[derive(Debug, PartialEq)]
pub struct Drawn {
    pub at: [u32; 4],
    pub encoding: u8,
    pub data: Vec<u8>,
}

fn rectangles(body: &[u8]) -> Vec<Drawn> {
    let word = |i: usize| u32::from_le_bytes(body[i..i + 4].try_into().unwrap());
    let mut from = 14;
    let mut out = Vec::new();
    while from < body.len() {
        let end = from + 21 + word(from + 17) as usize;
        let at = [0, 4, 8, 12].map(|i| word(from + i));
        out.push(Drawn {
            at,
            encoding: body[from + 16],
            data: body[from + 21..end].to_vec(),
        });
        from = end;
    }
    out
}

impl Control {
    pub fn send(&mut self, v: Value) {
        let j = serde_json::to_vec(&v).unwrap();
        let mut m = ((j.len() + 1) as u32).to_le_bytes().to_vec();
        m.push(1);
        m.extend(j);
        self.stream.write_all(&m).unwrap();
    }

    /// The next message of either kind, in the order the host sent them, or None when `wait` is over.
    pub fn next(&mut self, wait: Duration) -> Option<Message> {
        let end = Instant::now() + wait;
        loop {
            while self.buf.len() >= 4 {
                let n = u32::from_le_bytes(self.buf[..4].try_into().unwrap()) as usize;
                if self.buf.len() < 4 + n {
                    break;
                }
                let msg: Vec<u8> = self.buf.drain(..4 + n).collect();
                match msg[4] {
                    1 => return Some(Message::Json(serde_json::from_slice(&msg[5..]).unwrap())),
                    2 => {
                        let body = &msg[6 + msg[5] as usize..];
                        let word = |i: usize| {
                            u32::from_le_bytes(body[i * 4..i * 4 + 4].try_into().unwrap())
                        };
                        self.drawn = rectangles(body);
                        return Some(Message::Frame {
                            window: word(0).into(),
                            width: word(1),
                            height: word(2),
                        });
                    }
                    _ => {}
                }
            }
            if Instant::now() >= end {
                return None;
            }
            fill(&mut self.stream, &mut self.buf);
        }
    }

    /// The next JSON message whose type is one of `types`, or None when `wait` is over. The others are dropped.
    pub fn next_of(&mut self, types: &[&str], wait: Duration) -> Option<Value> {
        let end = Instant::now() + wait;
        loop {
            match self.next(end.saturating_duration_since(Instant::now()))? {
                Message::Json(v) if types.iter().any(|t| v["type"] == *t) => return Some(v),
                _ => {}
            }
        }
    }

    /// The next picture, or None when `wait` is over. The JSON messages before it are dropped.
    pub fn next_frame(&mut self, wait: Duration) -> Option<Message> {
        let end = Instant::now() + wait;
        loop {
            match self.next(end.saturating_duration_since(Instant::now()))? {
                Message::Json(_) => {}
                frame => return Some(frame),
            }
        }
    }

    /// Waits until the host has done everything it was sent before: it answers an open in the round that reads it.
    pub fn settle(&mut self) {
        self.send(json!({"type": "session_open", "session": SID, "width": 800, "height": 600, "ratio": 1}));
        self.recv("session_ready");
    }

    pub fn recv(&mut self, ty: &str) -> Value {
        self.next_of(&[ty], WAIT)
            .unwrap_or_else(|| panic!("no {ty} from the host"))
    }

    /// Everything of type `ty` the host had to say about what it was sent before, for "it sent nothing".
    pub fn sent_by_now(&mut self, ty: &str) -> Vec<Value> {
        let mut out = Vec::new();
        // The host answers an open at once and sends the rest at the end of the round: a second round comes after all.
        for _ in 0..2 {
            self.send(json!({"type": "session_open", "session": SID, "width": 800, "height": 600, "ratio": 1}));
            loop {
                let v = self
                    .next_of(&[ty, "session_ready"], WAIT)
                    .expect("the host answers");
                if v["type"] == "session_ready" {
                    break;
                }
                out.push(v);
            }
        }
        out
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

pub fn start(extra: &[&str]) -> (Host, Control) {
    static NEXT: AtomicU32 = AtomicU32::new(0);
    let n = NEXT.fetch_add(1, Ordering::Relaxed);
    let dir = std::env::temp_dir().join(format!("wh-{}-{n}", std::process::id()));
    let control_dir = dir.join("imbatranim-wayland");
    std::fs::create_dir_all(&control_dir).unwrap();
    std::fs::set_permissions(&dir, std::fs::Permissions::from_mode(0o700)).unwrap();
    let control_path = control_dir.join("control.sock");
    let listener = UnixListener::bind(&control_path).unwrap();
    let child = Command::new(env!("CARGO_BIN_EXE_imbatranim-wayland-host"))
        .arg("--control")
        .arg(&control_path)
        .args(extra)
        .env("XDG_RUNTIME_DIR", &dir)
        .spawn()
        .unwrap();
    let host = Host {
        child,
        dir: dir.clone(),
    };
    let (stream, _) = listener.accept().unwrap();
    stream.set_read_timeout(Some(POLL)).unwrap();
    let mut control = Control {
        stream,
        buf: Vec::new(),
        socket: PathBuf::new(),
        drawn: Vec::new(),
    };
    control.recv("hello");
    control.send(
        json!({"type": "session_open", "session": SID, "width": 800, "height": 600, "ratio": 1}),
    );
    let ready = control.recv("session_ready");
    control.socket = dir.join(ready["display"].as_str().unwrap());
    (host, control)
}

pub type Event = (u32, u16, Vec<u8>);

const REGISTRY: u32 = 2;

pub struct Client {
    stream: UnixStream,
    buf: Vec<u8>,
    next_id: u32,
    pub compositor: u32,
    pub wm_base: u32,
    pub shm: u32,
    pub seat: u32,
    /// `xdg_wm_dialog_v1`, 0 when the host doesn't offer it.
    pub wm_dialog: u32,
    /// `xwayland_shell_v1`, which only Xwayland is offered.
    pub xwayland_shell: u32,
    globals: HashMap<String, u32>,
}

#[derive(Clone, Copy)]
pub struct Toplevel {
    pub surface: u32,
    pub xdg_surface: u32,
    pub toplevel: u32,
}

impl Client {
    pub fn connect(socket: &Path) -> Client {
        Client::over(UnixStream::connect(socket).unwrap())
    }

    pub fn over(stream: UnixStream) -> Client {
        stream.set_read_timeout(Some(POLL)).unwrap();
        let mut c = Client {
            stream,
            buf: Vec::new(),
            next_id: REGISTRY + 1,
            compositor: 0,
            wm_base: 0,
            shm: 0,
            seat: 0,
            wm_dialog: 0,
            xwayland_shell: 0,
            globals: HashMap::new(),
        };
        c.req(1, 1, &REGISTRY.to_le_bytes());
        let mut globals = HashMap::new();
        for (obj, op, a) in c.roundtrip() {
            if obj == REGISTRY && op == 0 {
                globals.insert(
                    read_string(&a[4..]),
                    u32::from_le_bytes(a[..4].try_into().unwrap()),
                );
            }
        }
        c.compositor = c.bind(&globals, "wl_compositor", 4);
        c.wm_base = c.bind(&globals, "xdg_wm_base", 1);
        c.shm = c.bind(&globals, "wl_shm", 1);
        c.seat = c.bind(&globals, "wl_seat", 5);
        if globals.contains_key("xdg_wm_dialog_v1") {
            c.wm_dialog = c.bind(&globals, "xdg_wm_dialog_v1", 1);
        }
        if globals.contains_key("xwayland_shell_v1") {
            c.xwayland_shell = c.bind(&globals, "xwayland_shell_v1", 1);
        }
        c.globals = globals;
        c
    }

    /// Binds one more global of the host's.
    pub fn global(&mut self, iface: &str) -> u32 {
        let globals = self.globals.clone();
        self.bind(&globals, iface, 1)
    }

    /// Asks the global `manager` for an object of this surface, as most extensions of it work.
    pub fn of_surface(&mut self, manager: u32, surface: u32) -> u32 {
        let id = self.new_id();
        self.req(manager, 1, &args(&[id as i32, surface as i32]));
        id
    }

    fn bind(&mut self, globals: &HashMap<String, u32>, iface: &str, version: i32) -> u32 {
        let id = self.new_id();
        let mut a = globals[iface].to_le_bytes().to_vec();
        a.extend(string(iface));
        a.extend(args(&[version, id as i32]));
        self.req(REGISTRY, 0, &a);
        id
    }

    fn message(obj: u32, op: u16, args: &[u8]) -> Vec<u8> {
        let mut m = obj.to_le_bytes().to_vec();
        m.extend((((8 + args.len()) as u32) << 16 | op as u32).to_le_bytes());
        m.extend_from_slice(args);
        m
    }

    pub fn req(&mut self, obj: u32, op: u16, args: &[u8]) {
        self.stream
            .write_all(&Client::message(obj, op, args))
            .unwrap();
    }

    fn req_with_fd(&mut self, obj: u32, op: u16, args: &[u8], fd: impl AsFd) {
        let msg = Client::message(obj, op, args);
        let mut space = [MaybeUninit::<u8>::uninit(); rustix::cmsg_space!(ScmRights(1))];
        let mut cmsg = SendAncillaryBuffer::new(&mut space);
        let fds = [fd.as_fd()];
        assert!(cmsg.push(SendAncillaryMessage::ScmRights(&fds)));
        sendmsg(
            &self.stream,
            &[IoSlice::new(&msg)],
            &mut cmsg,
            SendFlags::empty(),
        )
        .unwrap();
    }

    pub fn new_id(&mut self) -> u32 {
        let id = self.next_id;
        self.next_id += 1;
        id
    }

    pub fn until(&mut self, stop: impl Fn(&Event) -> bool) -> Vec<Event> {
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
                    panic!("protocol error: {:?}", read_string(&e.2[8..]));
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

    pub fn roundtrip(&mut self) -> Vec<Event> {
        let cb = self.new_id();
        self.req(1, 0, &cb.to_le_bytes());
        self.until(|e| e.0 == cb && e.1 == 0)
    }

    /// A toplevel with no buffer yet: the host has not announced it.
    pub fn toplevel(&mut self) -> Toplevel {
        let surface = self.new_id();
        self.req(self.compositor, 0, &surface.to_le_bytes());
        let xdg_surface = self.new_id();
        self.req(
            self.wm_base,
            2,
            &args(&[xdg_surface as i32, surface as i32]),
        );
        let toplevel = self.new_id();
        self.req(xdg_surface, 1, &toplevel.to_le_bytes());
        Toplevel {
            surface,
            xdg_surface,
            toplevel,
        }
    }

    /// Its first picture, 4 by 4 pixels: the host announces it.
    pub fn show(&mut self, t: Toplevel) {
        self.ready(t);
        self.draw(t, (4, 4), 0);
    }

    /// Asks for the window's first size and takes it. Its first picture may follow.
    pub fn ready(&mut self, t: Toplevel) {
        self.req(t.surface, 6, &[]);
        let configure = self.until(|e| e.0 == t.xdg_surface && e.1 == 0);
        let serial = configure.last().unwrap().2.clone();
        self.req(t.xdg_surface, 4, &serial);
    }

    /// A picture of `size`, every byte of it `shade`. One the host has already changes nothing for it.
    pub fn draw(&mut self, t: Toplevel, (w, h): (i32, i32), shade: u8) {
        let buffer = self.buffer((w, h), &vec![shade; (w * h * 4) as usize]);
        self.req(t.surface, 1, &args(&[buffer as i32, 0, 0]));
        self.req(t.surface, 2, &args(&[0, 0, w, h]));
        self.req(t.surface, 6, &[]);
    }

    /// A `wl_buffer` of `size` that holds these bytes: blue, green, red and an unused one for each pixel.
    pub fn buffer(&mut self, (w, h): (i32, i32), pixels: &[u8]) -> u32 {
        let fd = rustix::fs::memfd_create("buffer", rustix::fs::MemfdFlags::CLOEXEC).unwrap();
        let mut file = std::fs::File::from(fd);
        file.write_all(pixels).unwrap();
        let pool = self.new_id();
        let shm = self.shm;
        self.req_with_fd(shm, 0, &args(&[pool as i32, w * h * 4]), &file);
        let buffer = self.new_id();
        self.req(pool, 0, &args(&[buffer as i32, 0, w, h, w * 4, 1]));
        buffer
    }

    pub fn destroy(&mut self, t: Toplevel) {
        self.req(t.toplevel, 0, &[]);
        self.req(t.xdg_surface, 0, &[]);
        self.req(t.surface, 0, &[]);
    }

    pub fn set_parent(&mut self, t: Toplevel, parent: Option<Toplevel>) {
        self.req(
            t.toplevel,
            1,
            &parent.map_or(0, |p| p.toplevel).to_le_bytes(),
        );
    }

    /// The serials of the `xdg_wm_base.ping`s that reached the client by now.
    pub fn pings(&mut self) -> Vec<Vec<u8>> {
        let wm_base = self.wm_base;
        self.roundtrip()
            .into_iter()
            .filter(|e| e.0 == wm_base && e.1 == 0)
            .map(|e| e.2)
            .collect()
    }

    pub fn pong(&mut self, serial: &[u8]) {
        let wm_base = self.wm_base;
        self.req(wm_base, 3, serial);
    }
}

pub fn string(s: &str) -> Vec<u8> {
    let mut b = ((s.len() + 1) as u32).to_le_bytes().to_vec();
    b.extend_from_slice(s.as_bytes());
    b.push(0);
    while !b.len().is_multiple_of(4) {
        b.push(0);
    }
    b
}

fn read_string(a: &[u8]) -> String {
    let n = u32::from_le_bytes(a[..4].try_into().unwrap()) as usize;
    String::from_utf8(a[4..4 + n - 1].to_vec()).unwrap()
}

pub fn args(values: &[i32]) -> Vec<u8> {
    values.iter().flat_map(|v| v.to_le_bytes()).collect()
}
