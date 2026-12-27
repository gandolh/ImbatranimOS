//! An app that was sent a new size: its last picture is answered at once, and its first picture in that size goes
//! before the host's next step. Everything after it waits for the step again.

mod common;

use std::thread::sleep;
use std::time::Duration;

use common::{start, Client, Control, Host, Message, Toplevel, SID};
use serde_json::{json, Value};

const WAIT: Duration = Duration::from_secs(10);
/// Longer than one step of the host's frame clock (33 ms).
const OVER_A_STEP: Duration = Duration::from_millis(60);
/// `wl_surface` and `xdg_surface` requests, as the protocol numbers them.
const FRAME: u16 = 3;
const COMMIT: u16 = 6;
const ACK_CONFIGURE: u16 = 4;

/// Two windows. The host's step takes the clock's picture first, so a picture of the app that comes before it
/// didn't wait for the step.
struct Desk {
    _host: Host,
    control: Control,
    clock: Window,
    app: Window,
}

struct Window {
    client: Client,
    t: Toplevel,
    id: Value,
    shade: u8,
}

impl Window {
    fn open(control: &mut Control) -> Window {
        let mut client = Client::connect(&control.socket);
        let t = client.toplevel();
        client.show(t);
        let id = control.recv("toplevel_created")["toplevel"].clone();
        control.next_frame(WAIT).expect("the first picture");
        Window { client, t, id, shade: 0 }
    }

    fn draw(&mut self, size: (i32, i32)) {
        self.shade = self.shade.wrapping_add(1);
        self.client.draw(self.t, size, self.shade);
        self.client.roundtrip();
    }

    /// Asks to hear when the picture was shown, and gives back the answer's id.
    fn asks(&mut self) -> u32 {
        let callback = self.client.new_id();
        self.client.req(self.t.surface, FRAME, &callback.to_le_bytes());
        self.client.req(self.t.surface, COMMIT, &[]);
        callback
    }

    fn frame(&self, (width, height): (u32, u32)) -> Message {
        Message::Frame { window: self.id.as_u64().unwrap(), width, height }
    }
}

impl Desk {
    /// Both windows are shown. The app's picture is still on its way to the tab.
    fn new() -> Desk {
        let (host, mut control) = start(&[]);
        let clock = Window::open(&mut control);
        let app = Window::open(&mut control);
        let mut desk = Desk { _host: host, control, clock, app };
        desk.ack_clock();
        desk
    }

    fn ack(&mut self, id: Value) {
        self.control.send(json!({"type": "frame_ack", "session": SID, "toplevel": id}));
    }

    fn ack_clock(&mut self) {
        self.ack(self.clock.id.clone());
    }

    fn ack_app(&mut self) {
        self.ack(self.app.id.clone());
    }

    /// The desktop gives the app's window a size. Everything the app hears by then, and the serial of the size.
    fn configure(&mut self, width: u32, height: u32) -> (Vec<common::Event>, Vec<u8>) {
        self.control.send(json!({"type": "configure", "session": SID, "toplevel": self.app.id, "width": width,
            "height": height, "maximized": false}));
        self.control.settle();
        let events = self.app.client.roundtrip();
        let serial = events.iter().rev().find(|e| e.0 == self.app.t.xdg_surface && e.1 == 0).expect("a size").2.clone();
        (events, serial)
    }

    fn takes(&mut self, serial: &[u8]) {
        self.app.client.req(self.app.t.xdg_surface, ACK_CONFIGURE, serial);
    }

    /// Whether a picture comes within a few rounds of the host's loop, which take far less than a step.
    fn sends_in_a_few_rounds(&mut self) -> bool {
        let mut sent = false;
        for _ in 0..3 {
            self.control
                .send(json!({"type": "session_open", "session": SID, "width": 800, "height": 600, "ratio": 1}));
            loop {
                match self.control.next(WAIT).expect("the host answers") {
                    Message::Json(v) if v["type"] == "session_ready" => break,
                    Message::Json(_) => {}
                    Message::Frame { .. } => sent = true,
                }
            }
        }
        sent
    }

    fn next(&mut self) -> Message {
        self.control.next_frame(WAIT).expect("a picture")
    }
}

fn answered(events: &[common::Event], callback: u32) -> bool {
    events.iter().any(|e| e.0 == callback && e.1 == 0)
}

#[test]
fn a_new_size_answers_the_apps_last_picture_at_once_and_only_once() {
    let mut desk = Desk::new();
    let first = desk.app.asks();
    assert!(!answered(&desk.app.client.roundtrip(), first), "the tab hasn't had the picture yet");
    let (events, _) = desk.configure(8, 6);
    assert!(answered(&events, first));

    let second = desk.app.asks();
    assert!(!answered(&desk.app.client.roundtrip(), second), "a second answer for one size");
    let (events, _) = desk.configure(12, 6);
    assert!(answered(&events, second));
}

#[test]
fn a_picture_that_was_on_its_way_when_the_size_came_is_answered_too() {
    let mut desk = Desk::new();
    desk.configure(8, 6);
    let callback = desk.app.asks();
    assert!(answered(&desk.app.client.roundtrip(), callback));
}

#[test]
fn a_state_without_a_new_size_answers_nothing() {
    let mut desk = Desk::new();
    desk.configure(8, 6);
    let first = desk.app.asks();
    assert!(answered(&desk.app.client.roundtrip(), first));
    let second = desk.app.asks();
    desk.control.send(json!({"type": "configure", "session": SID, "toplevel": desk.app.id, "width": 8, "height": 6,
        "maximized": true}));
    desk.control.settle();
    assert!(!answered(&desk.app.client.roundtrip(), second));
}

#[test]
fn a_hidden_window_gets_its_size_and_no_answer() {
    let mut desk = Desk::new();
    let callback = desk.app.asks();
    desk.control.send(json!({"type": "toplevel_visible", "session": SID, "toplevel": desk.app.id, "visible": false}));
    let (events, _) = desk.configure(8, 6);
    assert!(!answered(&events, callback));
}

#[test]
fn the_first_picture_in_a_new_size_goes_before_the_step_and_the_next_one_with_it() {
    let mut desk = Desk::new();
    let mut before_the_step = false;
    // On a busy machine the step can come before the app has drawn, which says nothing: then it is tried again.
    for round in 1..=20 {
        let size = (8 + 4 * round, 6);
        let (_, serial) = desk.configure(size.0 as u32, 6);
        desk.takes(&serial);
        desk.app.draw(size);
        desk.clock.draw((4, 4));
        desk.ack_app();
        let first = desk.next();
        before_the_step = first == desk.app.frame((size.0 as u32, 6));
        let second = desk.next();
        assert!([&first, &second].contains(&&desk.clock.frame((4, 4))), "{first:?}, {second:?}");
        desk.ack_clock();
        if before_the_step {
            // A second picture in this size goes with the step, behind the clock's.
            desk.clock.draw((4, 4));
            desk.app.draw(size);
            desk.ack_app();
            assert_eq!(desk.next(), desk.clock.frame((4, 4)));
            assert_eq!(desk.next(), desk.app.frame((size.0 as u32, 6)));
            break;
        }
    }
    assert!(before_the_step, "the picture waited for the step twenty times");
}

#[test]
fn a_picture_in_the_old_size_waits_for_the_step() {
    let mut desk = Desk::new();
    desk.ack_app();
    desk.configure(8, 6);
    desk.clock.draw((4, 4));
    // The app hasn't taken the size yet.
    desk.app.draw((4, 4));
    assert_eq!(desk.next(), desk.clock.frame((4, 4)));
    assert_eq!(desk.next(), desk.app.frame((4, 4)));
}

#[test]
fn the_picture_after_a_resized_one_waits_a_whole_step() {
    let mut desk = Desk::new();
    let mut waited = false;
    // As above: on a busy machine the step can be over by the time the test looks.
    for round in 1..=20 {
        let size = (8 + 4 * round, 6);
        let (_, serial) = desk.configure(size.0 as u32, 6);
        desk.takes(&serial);
        desk.ack_app();
        // The clock has stopped, and its last step is long ago.
        sleep(OVER_A_STEP);
        desk.app.draw(size);
        assert_eq!(desk.next(), desk.app.frame((size.0 as u32, 6)));
        desk.app.draw(size);
        desk.ack_app();
        if !desk.sends_in_a_few_rounds() {
            waited = true;
            break;
        }
    }
    assert!(waited, "the second picture came at once twenty times");
}
