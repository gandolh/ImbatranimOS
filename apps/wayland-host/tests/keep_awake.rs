//! An app that asks for a screen that stays on (`zwp_idle_inhibit_manager_v1`): the tab hears when some window in sight
//! begins to ask for it, and when none does any more.

mod common;

use common::{start, Client, Control, Host, Toplevel, SID};
use serde_json::{json, Value};

/// The request of an inhibitor, and `wl_surface.attach`, as the protocols number them.
const DESTROY: u16 = 0;
const ATTACH: u16 = 1;
const COMMIT: u16 = 6;
const NOTHING: [bool; 0] = [];

struct Desk {
    _host: Host,
    control: Control,
    client: Client,
    manager: u32,
}

impl Desk {
    fn new() -> Desk {
        let (host, control) = start(&[]);
        let mut client = Client::connect(&control.socket);
        let manager = client.global("zwp_idle_inhibit_manager_v1");
        Desk {
            _host: host,
            control,
            client,
            manager,
        }
    }

    fn window(&mut self) -> (Toplevel, Value) {
        let t = self.client.toplevel();
        self.client.show(t);
        (t, self.control.recv("toplevel_created")["toplevel"].clone())
    }

    fn asks(&mut self, surface: u32) -> u32 {
        self.client.of_surface(self.manager, surface)
    }

    /// What the tab was told since the last time, once the host has read everything.
    fn told(&mut self) -> Vec<bool> {
        self.client.roundtrip();
        let sent = self.control.sent_by_now("keep_awake");
        sent.iter()
            .map(|m| m["on"].as_bool().expect("on or off"))
            .collect()
    }

    fn says(&mut self, message: Value) -> Vec<bool> {
        self.control.send(message);
        self.told()
    }
}

#[test]
fn the_screen_stays_on_from_the_first_window_that_asks_to_the_last() {
    let mut desk = Desk::new();
    let film = desk.client.toplevel();
    let first = desk.asks(film.surface);
    assert_eq!(desk.told(), NOTHING, "nothing shows yet");
    desk.client.show(film);
    assert_eq!(desk.told(), [true]);

    let (other, _) = desk.window();
    let second = desk.asks(other.surface);
    desk.client.req(first, DESTROY, &[]);
    assert_eq!(desk.told(), NOTHING);
    desk.client.req(second, DESTROY, &[]);
    assert_eq!(desk.told(), [false]);
}

#[test]
fn two_requests_of_one_window_both_have_to_end() {
    let mut desk = Desk::new();
    let (film, _) = desk.window();
    let (first, second) = (desk.asks(film.surface), desk.asks(film.surface));
    assert_eq!(desk.told(), [true]);
    desk.client.req(second, DESTROY, &[]);
    assert_eq!(desk.told(), NOTHING);
    desk.client.req(first, DESTROY, &[]);
    assert_eq!(desk.told(), [false]);
}

#[test]
fn a_window_out_of_sight_keeps_no_screen_on() {
    let mut desk = Desk::new();
    let (film, id) = desk.window();
    desk.asks(film.surface);
    assert_eq!(desk.told(), [true]);
    let shown = |on: bool| json!({"type": "toplevel_visible", "session": SID, "toplevel": id, "visible": on});
    let tab = |on: bool| json!({"type": "visibility", "session": SID, "visible": on});
    let frozen = |on: bool| json!({"type": "freeze", "session": SID, "frozen": on});
    assert_eq!(desk.says(shown(false)), [false]);
    assert_eq!(desk.says(shown(true)), [true]);
    assert_eq!(desk.says(tab(false)), [false]);
    assert_eq!(desk.says(tab(true)), [true]);
    assert_eq!(desk.says(frozen(true)), [false]);
    assert_eq!(desk.says(frozen(false)), [true]);
}

#[test]
fn a_closed_window_lets_the_screen_turn_off() {
    let mut desk = Desk::new();
    let (film, _) = desk.window();
    desk.asks(film.surface);
    assert_eq!(desk.told(), [true]);
    desk.client
        .req(film.surface, ATTACH, &common::args(&[0, 0, 0]));
    desk.client.req(film.surface, COMMIT, &[]);
    assert_eq!(desk.told(), [false], "it took its picture away");

    let (film, _) = desk.window();
    desk.asks(film.surface);
    assert_eq!(desk.told(), [true]);
    desk.client.destroy(film);
    assert_eq!(desk.told(), [false]);
}

#[test]
fn an_app_that_is_gone_keeps_no_screen_on() {
    let mut desk = Desk::new();
    let (film, _) = desk.window();
    desk.asks(film.surface);
    assert_eq!(desk.told(), [true]);
    desk.client = Client::connect(&desk.control.socket);
    assert_eq!(desk.control.recv("keep_awake")["on"], false);
}

#[test]
fn a_tab_that_takes_the_session_back_hears_it_again() {
    let mut desk = Desk::new();
    let resync = json!({"type": "resync", "session": SID});
    assert_eq!(desk.says(resync.clone()), NOTHING);
    let (film, _) = desk.window();
    desk.asks(film.surface);
    assert_eq!(desk.told(), [true]);
    assert_eq!(desk.says(resync), [true]);
}
