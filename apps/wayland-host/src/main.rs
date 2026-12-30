mod clipboard;
mod cursor;
mod launch;
mod pixels;
#[cfg(feature = "profile")]
mod profile;
mod protocol;
mod session;
mod sound;
mod stubs;
mod video;
mod xwayland;

use std::cell::{Cell, RefCell};
use std::collections::HashMap;
use std::io::{ErrorKind, PipeReader, Read, Write};
use std::os::fd::AsFd;
use std::os::unix::fs::{DirBuilderExt, PermissionsExt};
use std::os::unix::net::{UnixListener, UnixStream};
use std::path::PathBuf;
use std::rc::Rc;
use std::sync::Arc;
use std::time::{Duration, Instant};

use smithay::reexports::calloop::generic::Generic;
use smithay::reexports::calloop::timer::{TimeoutAction, Timer};
use smithay::reexports::calloop::{EventLoop, Interest, LoopHandle, LoopSignal, Mode, PostAction, RegistrationToken};
use smithay::reexports::wayland_server::Display;
use smithay::wayland::socket::ListeningSocketSource;

use pixels::Encoding;
use protocol::{
    encode_audio, encode_frame, encode_json, valid_session_id, Decoder, Inbound, Outbound, PROTOCOL_VERSION,
};
use session::{ClientState, SessionState, ANSWER_LIMIT};
use sound::Sound;
use xwayland::XwaylandConfig;

const TICK: Duration = Duration::from_millis(33);

const CLIPBOARD_READ_TIMEOUT: Duration = Duration::from_secs(5);

const X11_SHUTDOWN_WAIT: Duration = Duration::from_millis(20);
const X11_SHUTDOWN_TRIES: u32 = 10;

const SOUND_TICK: Duration = Duration::from_millis(10);
const SOUND_MAX_UNSENT: usize = 1024 * 1024;

struct SoundClient {
    token: RegistrationToken,
    writer: UnixStream,
}

struct Session {
    display: Display<SessionState>,
    state: SessionState,
    x11_loop: EventLoop<'static, SessionState>,
    tokens: Vec<RegistrationToken>,
    sound: Sound,
    sound_clients: HashMap<u32, SoundClient>,
    sound_path: Option<PathBuf>,
    #[cfg(feature = "profile")]
    opened: profile::Totals,
}

impl Session {
    fn shutdown_x11(&mut self) {
        if self.state.x11_begin_shutdown() {
            for _ in 0..X11_SHUTDOWN_TRIES {
                if self.state.x11_wm_closed() {
                    break;
                }
                let _ = self.x11_loop.dispatch(Some(X11_SHUTDOWN_WAIT), &mut self.state);
            }
        }
        self.state.x11_finish_shutdown();
    }

    fn flush_sound_client(&mut self, id: u32) -> bool {
        let (Some(client), Some(out)) = (self.sound_clients.get(&id), self.sound.output(id)) else {
            return true;
        };
        while !out.is_empty() {
            match (&client.writer).write(out) {
                Ok(0) => break,
                Ok(n) => {
                    out.drain(..n);
                }
                Err(e) if e.kind() == ErrorKind::WouldBlock => break,
                Err(e) if e.kind() == ErrorKind::Interrupted => continue,
                Err(_) => return false,
            }
        }
        out.len() <= SOUND_MAX_UNSENT
    }

    fn drop_sound_client(&mut self, id: u32) {
        self.sound.disconnect(id);
        self.sound_clients.remove(&id);
    }
}

fn listen_for_sound(path: &std::path::Path) -> std::io::Result<UnixListener> {
    let dir = path.parent().ok_or(ErrorKind::InvalidInput)?;
    std::fs::DirBuilder::new().recursive(true).mode(0o700).create(dir)?;
    std::fs::set_permissions(dir, std::fs::Permissions::from_mode(0o700))?;
    match std::fs::remove_file(path) {
        Err(e) if e.kind() != ErrorKind::NotFound => return Err(e),
        _ => {}
    }
    let listener = UnixListener::bind(path)?;
    listener.set_nonblocking(true)?;
    Ok(listener)
}

struct Host {
    sessions: HashMap<String, Rc<RefCell<Session>>>,
    control: UnixStream,
    decoder: Decoder,
    out: Vec<u8>,
    encoding: Encoding,
    xwayland: Option<Rc<XwaylandConfig>>,
    started: Instant,
    handle: LoopHandle<'static, Host>,
    signal: LoopSignal,
    sound_clock: Option<RegistrationToken>,
    frame_clock: Option<RegistrationToken>,
    last_tick: Instant,
    /// How long an app may take to answer after × (`ANSWER_LIMIT`).
    answer_limit: Duration,
    /// Runs out when the next app that was asked is late; none while no app is asked.
    answer_clock: Option<(RegistrationToken, Instant)>,
}

fn log(msg: &str) {
    eprintln!("wayland-host: {msg}");
}

impl Host {
    fn send(&mut self, msg: &Outbound) {
        self.out.extend_from_slice(&encode_json(msg));
    }

    fn handle(&mut self, msg: Inbound) {
        match msg {
            Inbound::SessionOpen { session, width, height, ratio, codecs } => {
                self.open(session.clone(), width, height, ratio);
                self.with(&session, |s| s.set_codecs(&codecs));
            }
            Inbound::SessionClose { session } => self.close(&session),
            Inbound::Output { session, width, height, ratio } => {
                self.with(&session, |s| s.set_output(width, height, ratio))
            }
            Inbound::FrameAck { session, toplevel } => self.with(&session, |s| s.ack(toplevel)),
            Inbound::Focus { session, toplevel } => self.with(&session, |s| s.focus(toplevel)),
            Inbound::PointerMotion { session, toplevel, x, y } => {
                self.with(&session, |s| s.pointer_motion(toplevel, x, y))
            }
            Inbound::PointerButton { session, toplevel, button, pressed } => {
                self.with(&session, |s| s.pointer_button(toplevel, button, pressed))
            }
            Inbound::PointerAxis { session, toplevel, dx, dy, v120x, v120y, wheel } => {
                self.with(&session, |s| s.pointer_axis(toplevel, dx, dy, v120x, v120y, wheel))
            }
            Inbound::PointerLeave { session } => self.with(&session, |s| s.pointer_leave()),
            Inbound::Key { session, keycode, pressed } => self.with(&session, |s| s.key(keycode, pressed)),
            Inbound::Configure { session, toplevel, width, height, maximized, fullscreen } => {
                self.with(&session, |s| s.configure(toplevel, (width, height), maximized, fullscreen))
            }
            Inbound::Close { session, toplevel } => {
                let limit = self.answer_limit;
                self.with(&session, |s| s.close(toplevel, limit))
            }
            Inbound::Position { session, toplevel, x, y } => self.with(&session, |s| s.position(toplevel, x, y)),
            Inbound::PressOutside { session } => self.with(&session, |s| s.press_outside()),
            Inbound::Resync { session, codecs } => self.with(&session, |s| {
                s.set_codecs(&codecs);
                s.resync();
            }),
            Inbound::Keyframe { session, toplevel } => self.with(&session, |s| s.keyframe(toplevel)),
            Inbound::Freeze { session, frozen } => {
                if let Some(s) = self.sessions.get(&session) {
                    let mut s = s.borrow_mut();
                    s.state.set_frozen(frozen);
                    s.sound.set_frozen(frozen);
                }
            }
            Inbound::Visibility { session, visible } => self.with(&session, |s| s.set_visible(visible)),
            Inbound::KeyboardLayout { session, layout } => {
                self.with(&session, |s| s.set_keyboard_layout(&layout))
            }
            Inbound::ToplevelVisible { session, toplevel, visible } => {
                self.with(&session, |s| s.set_toplevel_visible(toplevel, visible))
            }
            Inbound::Clipboard { session, text } => self.with(&session, |s| s.set_clipboard(text)),
            Inbound::TextEdit { session, toplevel, commit, preedit, delete } => {
                self.with(&session, |s| s.text_edit(toplevel, commit, preedit, delete))
            }
        }
    }

    fn with(&mut self, session: &str, f: impl FnOnce(&mut SessionState)) {
        if let Some(s) = self.sessions.get(session) {
            f(&mut s.borrow_mut().state);
        }
    }

    fn open(&mut self, id: String, width: u32, height: u32, ratio: f64) {
        if !valid_session_id(&id) {
            log("refused a session with an invalid id");
            return;
        }
        if let Some(s) = self.sessions.get(&id) {
            let x11_display = s.borrow().state.x11_display();
            let display = format!("wayland-{id}");
            self.send(&Outbound::SessionReady { session: id, display, x11_display });
            return;
        }
        match self.try_open(&id, width, height, ratio) {
            Ok((display, x11_display)) => self.send(&Outbound::SessionReady { session: id, display, x11_display }),
            Err(reason) => {
                log(&format!("session {}…: {reason}", &id[..8]));
                self.send(&Outbound::SessionFailed { session: id, reason });
            }
        }
    }

    fn try_open(&mut self, id: &str, width: u32, height: u32, ratio: f64) -> Result<(String, Option<u32>), String> {
        let mut display: Display<SessionState> = Display::new().map_err(|e| e.to_string())?;
        let name = format!("wayland-{id}");
        let listener = ListeningSocketSource::with_name(&name).map_err(|e| e.to_string())?;
        let poll_fd = display.backend().poll_fd().try_clone_to_owned().map_err(|e| e.to_string())?;
        let x11_loop: EventLoop<'static, SessionState> = EventLoop::try_new().map_err(|e| e.to_string())?;
        let x11_fd = x11_loop.as_fd().try_clone_to_owned().map_err(|e| e.to_string())?;
        let x11 = self.xwayland.clone().map(|config| (config, x11_loop.handle()));
        let state = SessionState::new(id.to_string(), &display.handle(), width, height, ratio, self.started, x11);
        let x11_display = state.x11_display();
        let session = Rc::new(RefCell::new(Session {
            display,
            state,
            x11_loop,
            tokens: Vec::new(),
            sound: Sound::default(),
            sound_clients: HashMap::new(),
            sound_path: None,
            #[cfg(feature = "profile")]
            opened: profile::Totals::now(),
        }));

        let for_clients = Rc::clone(&session);
        let listen_token = self
            .handle
            .insert_source(listener, move |stream, _, _host| {
                let mut guard = for_clients.borrow_mut();
                let s = &mut *guard;
                let data = Arc::new(ClientState::default());
                match s.display.handle().insert_client(stream, data.clone()) {
                    Ok(client) => {
                        let pid = client.get_credentials(&s.display.handle()).map(|c| c.pid as u32).unwrap_or(0);
                        s.state.add_client(pid, data);
                    }
                    Err(e) => log(&format!("could not add a client: {e}")),
                }
            })
            .map_err(|e| e.error.to_string())?;

        let for_dispatch = Rc::clone(&session);
        let dispatch_token = self
            .handle
            .insert_source(Generic::new(poll_fd, Interest::READ, Mode::Level), move |_, _, _host| {
                let mut guard = for_dispatch.borrow_mut();
                let s = &mut *guard;
                if let Err(e) = s.display.dispatch_clients(&mut s.state) {
                    log(&format!("dispatch failed: {e}"));
                }
                Ok(PostAction::Continue)
            })
            .map_err(|e| e.error.to_string())?;

        let for_x11 = Rc::clone(&session);
        let x11_token = self
            .handle
            .insert_source(Generic::new(x11_fd, Interest::READ, Mode::Level), move |_, _, _host| {
                let mut guard = for_x11.borrow_mut();
                let s = &mut *guard;
                if let Err(e) = s.x11_loop.dispatch(Some(Duration::ZERO), &mut s.state) {
                    log(&format!("X11 dispatch failed: {e}"));
                }
                Ok(PostAction::Continue)
            })
            .map_err(|e| e.error.to_string())?;

        let mut tokens = vec![listen_token, dispatch_token, x11_token];
        let runtime_dir = std::env::var_os("XDG_RUNTIME_DIR").map(PathBuf::from).unwrap_or_default();
        let sound_path = sound::socket_path(&runtime_dir, id);
        match listen_for_sound(&sound_path) {
            Ok(listener) => {
                let for_sound = Rc::clone(&session);
                let token = self
                    .handle
                    .insert_source(Generic::new(listener, Interest::READ, Mode::Level), move |_, listener, host| {
                        loop {
                            match listener.accept() {
                                Ok((stream, _)) => host.add_sound_client(&for_sound, stream),
                                Err(e) if e.kind() == ErrorKind::Interrupted => continue,
                                Err(_) => break,
                            }
                        }
                        Ok(PostAction::Continue)
                    })
                    .map_err(|e| e.error.to_string())?;
                tokens.push(token);
                session.borrow_mut().sound_path = Some(sound_path);
            }
            Err(e) => log(&format!("session {}… has no sound: {e}", &id[..8])),
        }
        session.borrow_mut().tokens = tokens;
        self.sessions.insert(id.to_string(), session);
        Ok((name, x11_display))
    }

    fn add_sound_client(&mut self, session: &Rc<RefCell<Session>>, stream: UnixStream) {
        let Ok(writer) = stream.try_clone() else {
            return;
        };
        if stream.set_nonblocking(true).is_err() {
            return;
        }
        let Some(id) = session.borrow_mut().sound.connect() else {
            log("a sound client was refused: too many in the session");
            return;
        };
        let for_client = Rc::clone(session);
        let token = self.handle.insert_source(Generic::new(stream, Interest::READ, Mode::Level), move |_, stream, _| {
            let mut guard = for_client.borrow_mut();
            let s = &mut *guard;
            let mut buf = [0u8; 64 * 1024];
            loop {
                match (&**stream).read(&mut buf) {
                    Ok(0) => {
                        s.drop_sound_client(id);
                        return Ok(PostAction::Remove);
                    }
                    Ok(n) => {
                        if !s.sound.receive(id, &buf[..n]) {
                            s.drop_sound_client(id);
                            return Ok(PostAction::Remove);
                        }
                    }
                    Err(e) if e.kind() == ErrorKind::WouldBlock => break,
                    Err(e) if e.kind() == ErrorKind::Interrupted => continue,
                    Err(_) => {
                        s.drop_sound_client(id);
                        return Ok(PostAction::Remove);
                    }
                }
            }
            if !s.flush_sound_client(id) {
                s.drop_sound_client(id);
                return Ok(PostAction::Remove);
            }
            Ok(PostAction::Continue)
        });
        let mut s = session.borrow_mut();
        match token {
            Ok(token) => {
                s.sound_clients.insert(id, SoundClient { token, writer });
            }
            Err(_) => s.sound.disconnect(id),
        }
    }

    fn ensure_sound_clock(&mut self) {
        if self.sound_clock.is_some() || !self.sessions.values().any(|s| s.borrow().sound.wants_clock()) {
            return;
        }
        let token = self.handle.insert_source(Timer::from_duration(SOUND_TICK), |_, _, host: &mut Host| {
            host.sound_tick();
            if host.sessions.values().any(|s| s.borrow().sound.wants_clock()) {
                TimeoutAction::ToDuration(SOUND_TICK)
            } else {
                host.sound_clock = None;
                TimeoutAction::Drop
            }
        });
        self.sound_clock = token.ok();
    }

    fn sound_tick(&mut self) {
        let now = Instant::now();
        let mut packets = Vec::new();
        for (id, session) in &self.sessions {
            let mut s = session.borrow_mut();
            s.sound.tick(now);
            for body in s.sound.take_packets() {
                packets.push(encode_audio(id, &body));
            }
            for client in s.sound.client_ids() {
                if !s.flush_sound_client(client) {
                    if let Some(c) = s.sound_clients.remove(&client) {
                        self.handle.remove(c.token);
                    }
                    s.sound.disconnect(client);
                }
            }
        }
        for p in packets {
            self.out.extend_from_slice(&p);
        }
    }

    fn close(&mut self, id: &str) {
        if let Some(session) = self.sessions.remove(id) {
            let mut s = session.borrow_mut();
            #[cfg(feature = "profile")]
            eprintln!("{}", profile::session_line(id, &s.opened));
            s.shutdown_x11();
            for token in s.tokens.drain(..) {
                self.handle.remove(token);
            }
            for (_, client) in s.sound_clients.drain() {
                self.handle.remove(client.token);
            }
            if let Some(path) = s.sound_path.take() {
                let _ = std::fs::remove_file(path);
            }
        }
    }

    fn wants_tick(&self) -> bool {
        !self.out.is_empty() || self.sessions.values().any(|s| s.borrow().state.wants_tick())
    }

    fn tick(&mut self) {
        self.last_tick = Instant::now();
        for session in self.sessions.values() {
            let mut s = session.borrow_mut();
            s.state.prune_clients();
            s.state.fire_idle_callbacks();
        }
        self.queue_messages();
        let mut frames = Vec::new();
        for (id, session) in &self.sessions {
            let mut s = session.borrow_mut();
            for body in s.state.take_frames(self.encoding) {
                frames.push(encode_frame(id, &body));
            }
        }
        for f in frames {
            self.out.extend_from_slice(&f);
        }
    }

    /// Moves what the sessions have to say into the output, at the end of each round and before a step adds its frames:
    /// the tab drops a frame of a window it hasn't heard of.
    fn queue_messages(&mut self) {
        let mut outbound = Vec::new();
        for session in self.sessions.values() {
            let mut s = session.borrow_mut();
            s.state.flush_text_input();
            s.state.flush_cursor();
            s.state.flush_keep_awake();
            outbound.append(&mut s.state.outbox);
        }
        for msg in outbound {
            self.send(&msg);
        }
    }

    /// An app's first picture in the size it was sent goes at once, not with the step.
    fn send_resized(&mut self) {
        let mut frames = Vec::new();
        for (id, session) in &self.sessions {
            for body in session.borrow_mut().state.take_resized_frames(self.encoding) {
                frames.push(encode_frame(id, &body));
            }
        }
        for f in frames {
            self.out.extend_from_slice(&f);
        }
    }

    fn after_dispatch(&mut self) {
        let mut clipboard_reads = Vec::new();
        for (id, session) in &self.sessions {
            let mut s = session.borrow_mut();
            if let Some(reader) = s.state.start_clipboard_read() {
                clipboard_reads.push((id.clone(), reader));
            }
            let _ = s.display.flush_clients();
        }
        self.queue_messages();
        self.send_resized();
        for (id, reader) in clipboard_reads {
            self.read_clipboard(id, reader);
        }
        self.ensure_sound_clock();
        self.ensure_frame_clock();
        self.ensure_answer_clock();
        self.flush_control();
    }

    fn ensure_answer_clock(&mut self) {
        let next = self.sessions.values().filter_map(|s| s.borrow().state.next_answer_due()).min();
        if self.answer_clock.as_ref().map(|(_, at)| *at) == next {
            return;
        }
        if let Some((token, _)) = self.answer_clock.take() {
            self.handle.remove(token);
        }
        let Some(at) = next else { return };
        let token = self.handle.insert_source(Timer::from_deadline(at), |_, _, host: &mut Host| {
            host.answer_clock = None;
            let now = Instant::now();
            for session in host.sessions.values() {
                session.borrow_mut().state.tell_late_answers(now);
            }
            TimeoutAction::Drop
        });
        self.answer_clock = token.ok().map(|token| (token, at));
    }

    fn ensure_frame_clock(&mut self) {
        if self.frame_clock.is_some() || !self.wants_tick() {
            return;
        }
        let wait = TICK.saturating_sub(self.last_tick.elapsed());
        let token = self.handle.insert_source(Timer::from_duration(wait), |_, _, host: &mut Host| {
            host.tick();
            if host.wants_tick() {
                TimeoutAction::ToDuration(TICK)
            } else {
                host.frame_clock = None;
                TimeoutAction::Drop
            }
        });
        self.frame_clock = token.ok();
    }

    fn read_clipboard(&mut self, session: String, reader: PipeReader) {
        let token = Rc::new(Cell::new(None::<RegistrationToken>));
        let mut collector = clipboard::Collector::default();
        let registered = self.handle.insert_source(Generic::new(reader, Interest::READ, Mode::Level), {
            let token = Rc::clone(&token);
            move |_, reader, host| {
                let mut buf = [0u8; 64 * 1024];
                let done = match (&**reader).read(&mut buf) {
                    Ok(0) => {
                        if let Some(text) = std::mem::take(&mut collector).finish() {
                            host.send(&Outbound::Clipboard { session: session.clone(), text });
                        }
                        true
                    }
                    Ok(n) => !collector.push(&buf[..n]),
                    Err(e) if e.kind() == ErrorKind::Interrupted => false,
                    Err(_) => true,
                };
                if done {
                    token.set(None);
                    return Ok(PostAction::Remove);
                }
                Ok(PostAction::Continue)
            }
        });
        let Ok(registered) = registered else {
            return;
        };
        token.set(Some(registered));
        let _ = self.handle.insert_source(Timer::from_duration(CLIPBOARD_READ_TIMEOUT), move |_, _, host| {
            if let Some(t) = token.take() {
                host.handle.remove(t);
            }
            TimeoutAction::Drop
        });
    }

    fn flush_control(&mut self) {
        while !self.out.is_empty() {
            #[cfg(feature = "profile")]
            let _span = profile::span(profile::Stage::Write);
            match self.control.write(&self.out) {
                Ok(0) => break,
                Ok(n) => {
                    self.out.drain(..n);
                }
                Err(e) if e.kind() == ErrorKind::WouldBlock => break,
                Err(e) if e.kind() == ErrorKind::Interrupted => continue,
                Err(e) => {
                    log(&format!("control socket write failed: {e}"));
                    self.signal.stop();
                    break;
                }
            }
        }
    }

    fn read_control(&mut self) {
        let mut buf = [0u8; 64 * 1024];
        loop {
            match self.control.read(&mut buf) {
                Ok(0) => {
                    self.signal.stop();
                    return;
                }
                Ok(n) => self.decoder.push(&buf[..n]),
                Err(e) if e.kind() == ErrorKind::WouldBlock => break,
                Err(e) if e.kind() == ErrorKind::Interrupted => continue,
                Err(e) => {
                    log(&format!("control socket read failed: {e}"));
                    self.signal.stop();
                    return;
                }
            }
        }
        loop {
            match self.decoder.next_inbound() {
                Ok(Some(msg)) => self.handle(msg),
                Ok(None) => break,
                Err(e) => {
                    log(&format!("bad control message: {e:?}"));
                    self.signal.stop();
                    return;
                }
            }
        }
    }
}

struct Args {
    control: String,
    encoding: Encoding,
    xwayland: Option<PathBuf>,
    answer_limit: Duration,
}

fn parse_args(mut args: impl Iterator<Item = String>) -> Result<Args, String> {
    let mut control = None;
    let mut encoding = Encoding::Deflate;
    let mut xwayland = None;
    let mut answer_limit = ANSWER_LIMIT;
    while let Some(a) = args.next() {
        match a.as_str() {
            "--control" => control = args.next(),
            "--xwayland" => xwayland = Some(PathBuf::from(args.next().ok_or("--xwayland needs a path")?)),
            "--encoding" => {
                let v = args.next().unwrap_or_default();
                encoding = Encoding::parse(&v).ok_or(format!("unknown encoding {v}"))?;
            }
            // Only the end-to-end tests pass it: the backend never does.
            "--answer-limit-ms" => {
                let v = args.next().unwrap_or_default();
                answer_limit = Duration::from_millis(v.parse().map_err(|_| format!("not a time: {v}"))?);
            }
            other => return Err(format!("unknown argument {other}")),
        }
    }
    Ok(Args { control: control.ok_or("--control <socket path> is required")?, encoding, xwayland, answer_limit })
}

fn main() {
    // Started by smithay as `Xwayland`: become the real one (xwayland.rs).
    xwayland::run_as_launcher_if_called();
    let args = match parse_args(std::env::args().skip(1)) {
        Ok(a) => a,
        Err(e) => {
            log(&e);
            std::process::exit(2);
        }
    };
    if std::env::var_os("XDG_RUNTIME_DIR").is_none() {
        log("XDG_RUNTIME_DIR is not set");
        std::process::exit(2);
    }
    #[cfg(feature = "profile")]
    if let Some(Err(e)) = std::env::var_os("XDG_RUNTIME_DIR").map(|dir| profile::listen(std::path::Path::new(&dir))) {
        log(&format!("the profile socket is off: {e}"));
    }
    let control = match UnixStream::connect(&args.control) {
        Ok(s) => s,
        Err(e) => {
            log(&format!("cannot connect to {}: {e}", args.control));
            std::process::exit(1);
        }
    };
    let xwayland = args.xwayland.and_then(|binary| {
        let dir = std::path::Path::new(&args.control).parent()?.join("xwayland");
        match XwaylandConfig::new(binary, dir) {
            Ok(config) => Some(Rc::new(config)),
            Err(e) => {
                log(&format!("X11 apps are off: cannot prepare Xwayland's launcher: {e}"));
                None
            }
        }
    });
    let reader = control.try_clone().expect("clone the control socket");
    control.set_nonblocking(true).expect("non-blocking control socket");

    let mut event_loop: EventLoop<'static, Host> = EventLoop::try_new().expect("event loop");
    let mut host = Host {
        sessions: HashMap::new(),
        control,
        decoder: Decoder::default(),
        out: Vec::new(),
        encoding: args.encoding,
        xwayland,
        started: Instant::now(),
        handle: event_loop.handle(),
        signal: event_loop.get_signal(),
        sound_clock: None,
        frame_clock: None,
        last_tick: Instant::now(),
        answer_limit: args.answer_limit,
        answer_clock: None,
    };
    host.send(&Outbound::Hello { version: PROTOCOL_VERSION });
    host.flush_control();
    host.ensure_frame_clock();

    event_loop
        .handle()
        .insert_source(Generic::new(reader, Interest::READ, Mode::Level), |_, _, host: &mut Host| {
            host.read_control();
            Ok(PostAction::Continue)
        })
        .expect("watch the control socket");
    event_loop
        .run(None, &mut host, |host| host.after_dispatch())
        .expect("event loop");
    let ids: Vec<String> = host.sessions.keys().cloned().collect();
    for id in ids {
        host.close(&id);
    }
}

#[cfg(test)]
mod tests {
    use super::parse_args;
    use std::time::Duration;

    #[test]
    fn an_app_has_five_seconds_to_answer_unless_a_test_says_otherwise() {
        let limit = |args: &[&str]| parse_args(args.iter().map(|a| a.to_string())).map(|a| a.answer_limit);
        assert_eq!(limit(&["--control", "/srv/x"]), Ok(Duration::from_secs(5)));
        assert_eq!(limit(&["--control", "/srv/x", "--answer-limit-ms", "500"]), Ok(Duration::from_millis(500)));
        assert!(limit(&["--control", "/srv/x", "--answer-limit-ms", "soon"]).is_err());
    }
}
