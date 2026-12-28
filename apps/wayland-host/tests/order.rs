//! A window's picture never comes before the message that announces it, also when both fall due in one round of the
//! host's loop.

mod common;

use std::thread::sleep;
use std::time::Duration;

use common::{start, Client, Control, Host, Message, Toplevel, SID};
use serde_json::{json, Value};

const WAIT: Duration = Duration::from_secs(10);
/// Longer than one step of the host's frame clock (33 ms).
const OVER_A_STEP: Duration = Duration::from_millis(60);

/// An app whose window keeps drawing, so that the host's frame clock runs.
struct Playing {
    client: Client,
    window: Toplevel,
    id: Value,
    shade: u8,
}

impl Playing {
    fn start(control: &mut Control) -> Playing {
        let mut client = Client::connect(&control.socket);
        let window = client.toplevel();
        client.show(window);
        let id = control.recv("toplevel_created")["toplevel"].clone();
        control.next_frame(WAIT).expect("the first picture");
        Playing { client, window, id, shade: 0 }
    }

    /// Stops the host while its frame clock waits with this window's next picture.
    fn stop_before_a_step(&mut self, host: &Host, control: &mut Control) {
        loop {
            // The last picture has just come, so the next step is up to 33 ms away.
            self.shade = self.shade.wrapping_add(1);
            self.client.draw(self.window, (4, 4), self.shade);
            self.client.roundtrip();
            control.send(json!({"type": "frame_ack", "session": SID, "toplevel": self.id}));
            control.settle();
            host.stop();
            if control.next_frame(Duration::ZERO).is_none() {
                return;
            }
            // Too late on a busy machine: the picture is out already.
            host.go_on();
        }
    }
}

/// The messages up to the first picture of `window`, or of any window when it isn't known yet.
fn until_frame_of(control: &mut Control, wanted: impl Fn(u64) -> bool) -> Vec<Message> {
    let mut out = Vec::new();
    loop {
        let message = control.next(WAIT).expect("a picture");
        let last = matches!(&message, Message::Frame { window, .. } if wanted(*window));
        out.push(message);
        if last {
            return out;
        }
    }
}

fn created(message: &Message) -> Option<u64> {
    match message {
        Message::Json(v) if v["type"] == "toplevel_created" => v["toplevel"].as_u64(),
        _ => None,
    }
}

#[test]
fn a_window_that_opens_beside_a_playing_one_is_announced_before_its_picture() {
    let (host, mut control) = start(&[]);
    let mut playing = Playing::start(&mut control);
    let first = playing.id.as_u64().unwrap();
    let mut client = Client::connect(&control.socket);
    let second = client.toplevel();
    client.ready(second);
    client.roundtrip();

    playing.stop_before_a_step(&host, &mut control);
    client.draw(second, (4, 4), 9);
    sleep(OVER_A_STEP);
    host.go_on();

    let messages = until_frame_of(&mut control, |window| window != first);
    let Some(Message::Frame { window, .. }) = messages.last() else { unreachable!() };
    assert!(messages.iter().any(|m| created(m) == Some(*window)), "no toplevel_created before it: {messages:?}");
}

#[test]
fn a_tab_that_comes_back_hears_of_a_window_before_its_picture() {
    let (host, mut control) = start(&[]);
    let mut playing = Playing::start(&mut control);
    let first = playing.id.as_u64().unwrap();

    playing.stop_before_a_step(&host, &mut control);
    control.send(json!({"type": "resync", "session": SID}));
    sleep(OVER_A_STEP);
    host.go_on();

    let messages = until_frame_of(&mut control, |_| true);
    assert!(messages.iter().any(|m| created(m) == Some(first)), "no toplevel_created before it: {messages:?}");
}
