//! The host asks an app whether it still answers when the owner presses ×, and says so when it doesn't.

mod common;

use std::time::{Duration, Instant};

use common::{start, Client, Control, Host, Toplevel, SID};
use serde_json::{json, Value};

const LIMIT: Duration = Duration::from_millis(500);
const LONG_AFTER: Duration = Duration::from_millis(1200);

fn session() -> (Host, Control, Client) {
    let (host, control) = start(&["--answer-limit-ms", "500"]);
    let client = Client::connect(&control.socket);
    (host, control, client)
}

fn window(control: &mut Control, client: &mut Client) -> (Toplevel, Value) {
    let t = client.toplevel();
    client.show(t);
    (t, control.recv("toplevel_created"))
}

fn press_close(control: &mut Control, toplevel: &Value) {
    control.send(json!({"type": "close", "session": SID, "toplevel": toplevel}));
}

fn responding(toplevel: &Value, answers: bool) -> Value {
    json!({"type": "responding", "session": SID, "toplevel": toplevel, "responding": answers})
}

#[test]
fn an_app_that_never_answers_is_told_to_the_tab_after_the_limit_and_not_before() {
    let (_host, mut control, mut client) = session();
    let (t, created) = window(&mut control, &mut client);
    assert_eq!(created["pid"], std::process::id());

    let pressed = Instant::now();
    press_close(&mut control, &created["toplevel"]);
    let said = control.recv("responding");
    assert!(pressed.elapsed() >= LIMIT, "told after {:?}", pressed.elapsed());
    assert_eq!(said, responding(&created["toplevel"], false));

    let events = client.roundtrip();
    assert_eq!(events.iter().filter(|e| e.0 == t.toplevel && e.1 == 1).count(), 1, "the app is asked to close too");
    assert_eq!(events.iter().filter(|e| e.0 == client.wm_base && e.1 == 0).count(), 1);
}

#[test]
fn a_late_answer_takes_it_back() {
    let (_host, mut control, mut client) = session();
    let (_, created) = window(&mut control, &mut client);
    press_close(&mut control, &created["toplevel"]);
    assert_eq!(control.recv("responding"), responding(&created["toplevel"], false));

    let ping = client.pings().remove(0);
    client.pong(&ping);
    assert_eq!(control.recv("responding"), responding(&created["toplevel"], true));
}

#[test]
fn an_app_that_answers_is_left_alone() {
    let (_host, mut control, mut client) = session();
    let (_, created) = window(&mut control, &mut client);
    assert!(client.pings().is_empty(), "nothing is asked before a press");
    press_close(&mut control, &created["toplevel"]);
    control.sent_by_now("responding");
    let ping = client.pings().remove(0);
    client.pong(&ping);
    assert_eq!(control.next_of(&["responding"], LONG_AFTER), None);
}

#[test]
fn a_second_press_sends_no_second_ping_and_after_a_wait_asks_again() {
    let (_host, mut control, mut client) = session();
    let (_, created) = window(&mut control, &mut client);
    press_close(&mut control, &created["toplevel"]);
    press_close(&mut control, &created["toplevel"]);
    assert_eq!(control.recv("responding"), responding(&created["toplevel"], false));
    assert_eq!(control.next_of(&["responding"], LONG_AFTER), None, "one press more is not one question more");

    press_close(&mut control, &created["toplevel"]);
    assert_eq!(control.recv("responding"), responding(&created["toplevel"], false));
    assert_eq!(client.pings().len(), 1);
}

#[test]
fn another_window_of_an_app_that_hangs_is_told_of_at_once() {
    let (_host, mut control, mut client) = session();
    let (_, one) = window(&mut control, &mut client);
    let (_, two) = window(&mut control, &mut client);
    press_close(&mut control, &one["toplevel"]);
    assert_eq!(control.recv("responding"), responding(&one["toplevel"], false));
    press_close(&mut control, &two["toplevel"]);
    assert_eq!(control.sent_by_now("responding"), [responding(&two["toplevel"], false)]);

    let pings = client.pings();
    assert_eq!(pings.len(), 1);
    client.pong(&pings[0]);
    assert_eq!(control.recv("responding"), responding(&one["toplevel"], true));
    assert_eq!(control.recv("responding"), responding(&two["toplevel"], true));
}

#[test]
fn a_window_that_goes_in_time_leaves_no_question() {
    let (_host, mut control, mut client) = session();
    let (t, created) = window(&mut control, &mut client);
    let (_, _other) = window(&mut control, &mut client);
    press_close(&mut control, &created["toplevel"]);
    control.sent_by_now("responding");
    client.destroy(t);
    client.roundtrip();
    assert_eq!(control.next_of(&["responding"], LONG_AFTER), None);
}

#[test]
fn a_frozen_session_is_not_a_hung_app() {
    let (_host, mut control, mut client) = session();
    let (_, created) = window(&mut control, &mut client);
    press_close(&mut control, &created["toplevel"]);
    control.send(json!({"type": "freeze", "session": SID, "frozen": true}));
    assert_eq!(control.next_of(&["responding"], LONG_AFTER), None);
    control.send(json!({"type": "freeze", "session": SID, "frozen": false}));
    assert_eq!(control.next_of(&["responding"], LONG_AFTER), None);

    let pressed = Instant::now();
    press_close(&mut control, &created["toplevel"]);
    assert_eq!(control.recv("responding"), responding(&created["toplevel"], false));
    assert!(pressed.elapsed() >= LIMIT, "a new press waits the whole limit");
    assert_eq!(client.pings().len(), 1);
}

#[test]
fn a_closed_session_takes_its_question_along() {
    let (_host, mut control, mut client) = session();
    let (_, created) = window(&mut control, &mut client);
    press_close(&mut control, &created["toplevel"]);
    control.send(json!({"type": "session_close", "session": SID}));
    assert_eq!(control.next_of(&["responding"], LONG_AFTER), None);
    assert!(control.sent_by_now("responding").is_empty(), "the host still runs");
}
