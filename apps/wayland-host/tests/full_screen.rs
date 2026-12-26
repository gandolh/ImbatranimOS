//! An app that is full screen is told so, and told when it ends.

mod common;

use common::{args, start, Client, Control, Host, Toplevel, SID};
use serde_json::{json, Value};

/// `xdg_toplevel` requests and states, as the protocol numbers them.
const SET_MAX_SIZE: u16 = 7;
const SET_FULLSCREEN: u16 = 11;
const UNSET_FULLSCREEN: u16 = 12;
const MAXIMIZED: u32 = 1;
const FULLSCREEN: u32 = 2;

fn window() -> (Host, Control, Client, Toplevel, Value) {
    let (host, mut control) = start(&[]);
    let mut client = Client::connect(&control.socket);
    let t = client.toplevel();
    client.show(t);
    let id = control.recv("toplevel_created")["toplevel"].clone();
    (host, control, client, t, id)
}

/// The size and the states the app is told next, without `activated`.
fn told(client: &mut Client, t: Toplevel) -> (i32, i32, Vec<u32>) {
    let events = client.until(|e| e.0 == t.toplevel && e.1 == 0);
    let a = &events.last().unwrap().2;
    let word = |i: usize| u32::from_le_bytes(a[i * 4..i * 4 + 4].try_into().unwrap());
    let states = (0..word(2) as usize / 4).map(|i| word(3 + i)).filter(|s| [MAXIMIZED, FULLSCREEN].contains(s));
    (word(0) as i32, word(1) as i32, states.collect())
}

#[test]
fn an_app_is_told_that_it_is_full_screen_and_that_it_no_longer_is() {
    let (_host, mut control, mut client, t, id) = window();
    let configure = |width: u32, height: u32| {
        json!({"type": "configure", "session": SID, "toplevel": id, "width": width, "height": height, "maximized": false})
    };
    let mut full = configure(800, 600);
    full["fullscreen"] = json!(true);
    control.send(full);
    assert_eq!(told(&mut client, t), (800, 600, vec![FULLSCREEN]));

    // A backend that doesn't know the field yet says nothing of full screen, which is none.
    control.send(configure(300, 200));
    assert_eq!(told(&mut client, t), (300, 200, vec![]));
}

#[test]
fn full_screen_and_maximised_are_two_states() {
    let (_host, mut control, mut client, t, id) = window();
    let mut send = |maximized: bool, fullscreen: bool| {
        control.send(json!({"type": "configure", "session": SID, "toplevel": id, "width": 640, "height": 480,
            "maximized": maximized, "fullscreen": fullscreen}));
    };
    send(true, false);
    assert_eq!(told(&mut client, t).2, vec![MAXIMIZED]);
    send(true, true);
    let mut both = told(&mut client, t).2;
    both.sort();
    assert_eq!(both, vec![MAXIMIZED, FULLSCREEN]);
    send(true, false);
    assert_eq!(told(&mut client, t).2, vec![MAXIMIZED]);
}

#[test]
fn a_full_screen_size_is_not_held_to_the_apps_maximum() {
    let (_host, mut control, mut client, t, id) = window();
    client.req(t.toplevel, SET_MAX_SIZE, &args(&[400, 300]));
    client.req(t.surface, 6, &[]);
    client.roundtrip();
    let mut send = |fullscreen: bool| {
        control.send(json!({"type": "configure", "session": SID, "toplevel": id, "width": 800, "height": 600,
            "maximized": false, "fullscreen": fullscreen}));
    };
    send(true);
    assert_eq!(told(&mut client, t), (800, 600, vec![FULLSCREEN]));
    send(false);
    assert_eq!(told(&mut client, t), (400, 300, vec![]));
}

/// The next `toplevel_created` or `request`, as its type and what was asked.
fn said(control: &mut Control) -> (String, Value) {
    let v = control.next_of(&["toplevel_created", "request"], std::time::Duration::from_secs(10)).expect("a message");
    (v["type"].as_str().unwrap().into(), v["action"].clone())
}

#[test]
fn an_app_that_starts_full_screen_asks_once_the_tab_knows_its_window() {
    let (_host, mut control) = start(&[]);
    let mut client = Client::connect(&control.socket);
    let t = client.toplevel();
    client.req(t.toplevel, SET_FULLSCREEN, &args(&[0]));
    client.show(t);
    assert_eq!(said(&mut control), ("toplevel_created".into(), Value::Null));
    assert_eq!(said(&mut control), ("request".into(), json!("fullscreen")));

    // One that thought better of it before its first picture asks for nothing.
    let other = client.toplevel();
    client.req(other.toplevel, SET_FULLSCREEN, &args(&[0]));
    client.req(other.toplevel, UNSET_FULLSCREEN, &[]);
    client.show(other);
    assert_eq!(said(&mut control), ("toplevel_created".into(), Value::Null));
    client.roundtrip();
    assert_eq!(control.sent_by_now("request"), Vec::<Value>::new());
}
