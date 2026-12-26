//! The host tells the tab which window a dialog belongs to and whether it blocks it, as the app says so.

mod common;

use std::time::Duration;

use common::{args, start, Client, Control, Host, Toplevel, SID};
use serde_json::{json, Value};

fn session() -> (Host, Control, Client) {
    let (host, control) = start(&[]);
    let client = Client::connect(&control.socket);
    (host, control, client)
}

fn window(control: &mut Control, client: &mut Client) -> (Toplevel, Value) {
    let t = client.toplevel();
    client.show(t);
    (t, control.recv("toplevel_created"))
}

/// The next thing the host says about windows, without what a dialog has nothing to do with.
fn said(control: &mut Control) -> Value {
    let types = ["toplevel_created", "toplevel_updated", "toplevel_destroyed"];
    let v = control.next_of(&types, Duration::from_secs(10)).expect("the host says something");
    if v["type"] == "toplevel_destroyed" {
        json!([v["type"], v["toplevel"]])
    } else {
        json!([v["type"], v["toplevel"], v["parent"], v["modal"]])
    }
}

#[test]
fn a_dialog_names_its_window_from_the_first_message() {
    let (_host, mut control, mut client) = session();
    let (app, created) = window(&mut control, &mut client);
    assert_eq!((&created["parent"], &created["modal"]), (&Value::Null, &json!(false)));

    let dialog = client.toplevel();
    client.set_parent(dialog, Some(app));
    client.show(dialog);
    let created_dialog = control.recv("toplevel_created");
    assert_eq!(created_dialog["parent"], created["toplevel"]);
    assert_eq!(created_dialog["modal"], json!(false));
}

#[test]
fn a_parent_set_later_and_taken_back_comes_in_an_update() {
    let (_host, mut control, mut client) = session();
    let (app, one) = window(&mut control, &mut client);
    let (dialog, two) = window(&mut control, &mut client);
    let (one, two) = (&one["toplevel"], &two["toplevel"]);
    client.set_parent(dialog, Some(app));
    assert_eq!(said(&mut control), json!(["toplevel_updated", two, one, false]));
    client.set_parent(dialog, None);
    assert_eq!(said(&mut control), json!(["toplevel_updated", two, null, false]));
}

#[test]
fn a_parent_the_tab_does_not_know_yet_follows_in_an_update() {
    let (_host, mut control, mut client) = session();
    let dialog = client.toplevel();
    let app = client.toplevel();
    client.set_parent(dialog, Some(app));
    client.show(dialog);
    let two = control.recv("toplevel_created");
    assert_eq!(two["parent"], Value::Null);

    client.show(app);
    let one = said(&mut control);
    assert_eq!((&one[0], &one[2]), (&json!("toplevel_created"), &Value::Null));
    assert_eq!(said(&mut control), json!(["toplevel_updated", two["toplevel"], one[1], false]));

    // A tab that comes back hears of them in the order they were made, and never of a parent it doesn't know.
    control.send(json!({"type": "resync", "session": SID}));
    assert_eq!(said(&mut control), json!(["toplevel_created", two["toplevel"], null, false]));
    assert_eq!(said(&mut control), json!(["toplevel_created", one[1], null, false]));
    assert_eq!(said(&mut control), json!(["toplevel_updated", two["toplevel"], one[1], false]));
}

#[test]
fn a_tab_that_comes_back_hears_the_window_of_a_dialog_with_the_dialog() {
    let (_host, mut control, mut client) = session();
    let (app, one) = window(&mut control, &mut client);
    let dialog = client.toplevel();
    client.set_parent(dialog, Some(app));
    client.show(dialog);
    let two = control.recv("toplevel_created");
    control.send(json!({"type": "resync", "session": SID}));
    assert_eq!(said(&mut control), json!(["toplevel_created", one["toplevel"], null, false]));
    assert_eq!(said(&mut control), json!(["toplevel_created", two["toplevel"], one["toplevel"], false]));
}

#[test]
fn a_dialog_whose_window_goes_first_belongs_to_none() {
    let (_host, mut control, mut client) = session();
    let (app, one) = window(&mut control, &mut client);
    let dialog = client.toplevel();
    client.set_parent(dialog, Some(app));
    client.show(dialog);
    let two = control.recv("toplevel_created");

    client.destroy(app);
    assert_eq!(said(&mut control), json!(["toplevel_destroyed", one["toplevel"]]));
    assert_eq!(said(&mut control), json!(["toplevel_updated", two["toplevel"], null, false]));
}

#[test]
fn a_dialog_says_when_it_blocks_its_window_and_when_it_stops() {
    let (_host, mut control, mut client) = session();
    let (dialog, two) = window(&mut control, &mut client);
    assert_ne!(client.wm_dialog, 0, "the host offers xdg_wm_dialog_v1");
    let hints = client.new_id();
    client.req(client.wm_dialog, 1, &args(&[hints as i32, dialog.toplevel as i32]));
    let modal = |on: bool| json!(["toplevel_updated", two["toplevel"], null, on]);

    client.req(hints, 1, &[]);
    assert_eq!(said(&mut control), modal(true));
    client.req(hints, 2, &[]);
    assert_eq!(said(&mut control), modal(false));
    client.req(hints, 1, &[]);
    assert_eq!(said(&mut control), modal(true));
    client.req(hints, 0, &[]);
    assert_eq!(said(&mut control), modal(false));
}
