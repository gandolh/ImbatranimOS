//! What an app's keyboard holds when its window gets the focus back.

mod common;

use common::{start, Client, SID};
use serde_json::json;

const GET_KEYBOARD: u16 = 1;
/// `wl_keyboard` events, as the protocol numbers them.
const ENTER: u16 = 1;
const KEY: u16 = 3;
const MODIFIERS: u16 = 4;
/// Two keys by their evdev codes, and Ctrl's bit among the modifiers.
const LEFT_CTRL: u32 = 29;
const F: u32 = 33;
const CTRL: u32 = 4;
/// AltGr and 9 are an acute accent on the Romanian layout.
const ALT_GR: u32 = 100;
const DIGIT_9: u32 = 10;
const E: u32 = 18;

#[test]
fn a_key_let_go_after_the_window_lost_the_focus_is_not_held_when_it_is_back() {
    let (_host, mut control) = start(&[]);
    let mut client = Client::connect(&control.socket);
    let keyboard = client.new_id();
    client.req(client.seat, GET_KEYBOARD, &keyboard.to_le_bytes());
    let t = client.toplevel();
    client.show(t);
    let id = control.recv("toplevel_created")["toplevel"].clone();
    let word = |a: &[u8], i: usize| u32::from_le_bytes(a[i * 4..i * 4 + 4].try_into().unwrap());

    control.send(json!({"type": "focus", "session": SID, "toplevel": id}));
    control.send(json!({"type": "key", "session": SID, "keycode": LEFT_CTRL, "pressed": true}));
    client.until(|e| e.0 == keyboard && e.1 == MODIFIERS && word(&e.2, 1) == CTRL);

    // The desktop's own shortcut takes the focus while Ctrl is still down.
    control.send(json!({"type": "focus", "session": SID, "toplevel": null}));
    control.send(json!({"type": "key", "session": SID, "keycode": LEFT_CTRL, "pressed": false}));
    control.send(json!({"type": "focus", "session": SID, "toplevel": id}));
    control.send(json!({"type": "key", "session": SID, "keycode": F, "pressed": true}));

    let events = client.until(|e| e.0 == keyboard && e.1 == KEY && word(&e.2, 2) == F);
    let last = |op: u16| events.iter().rev().find(|e| e.0 == keyboard && e.1 == op).unwrap().2.clone();
    assert_eq!(word(&last(ENTER), 2), 0, "bytes of keys that are down as the window gets the focus");
    assert_eq!(word(&last(MODIFIERS), 1), 0, "modifiers under the F");
}

#[test]
fn an_app_with_no_text_field_gets_the_accent_and_the_letter_as_keys() {
    let (_host, mut control) = start(&[]);
    let mut client = Client::connect(&control.socket);
    let keyboard = client.new_id();
    client.req(client.seat, GET_KEYBOARD, &keyboard.to_le_bytes());
    let t = client.toplevel();
    client.show(t);
    let id = control.recv("toplevel_created")["toplevel"].clone();
    control.send(json!({"type": "keyboard_layout", "session": SID, "layout": "ro"}));
    control.send(json!({"type": "focus", "session": SID, "toplevel": id}));

    let keys = [(ALT_GR, 1), (DIGIT_9, 1), (DIGIT_9, 0), (ALT_GR, 0), (E, 1), (E, 0)];
    for (keycode, pressed) in keys {
        control.send(json!({"type": "key", "session": SID, "keycode": keycode, "pressed": pressed == 1}));
    }
    control.settle();
    let word = |a: &[u8], i: usize| u32::from_le_bytes(a[i * 4..i * 4 + 4].try_into().unwrap());
    let events = client.roundtrip();
    let heard: Vec<_> = events
        .iter()
        .filter(|e| e.0 == keyboard && e.1 == KEY)
        .map(|e| (word(&e.2, 2), word(&e.2, 3)))
        .collect();
    assert_eq!(heard, keys);
}
