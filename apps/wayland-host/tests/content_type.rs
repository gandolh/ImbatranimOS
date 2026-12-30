//! An app that says what its picture is (`wp_content_type_v1`): a video or a game goes lossy from its second change on.

mod common;

use std::time::Duration;

use common::{args, start, Client, SID};
use serde_json::json;

const WAIT: Duration = Duration::from_secs(10);
/// `wl_surface` and `wp_content_type_v1` requests and types, as the protocols number them.
const COMMIT: u16 = 6;
const SET_CONTENT_TYPE: u16 = 1;
const PHOTO: i32 = 1;
const VIDEO: i32 = 2;
const GAME: i32 = 3;
/// How a rectangle is encoded, as PROTOCOL.md numbers it.
const LOSSLESS: u8 = 2;
const VP8: u8 = 4;

/// The encodings of a playing window's first eight pictures, for an app that says `kind` (or nothing).
fn plays(kind: Option<i32>) -> Vec<u8> {
    let (_host, mut control) = start(&["--encoding", "webp"]);
    control.send(json!({"type": "resync", "session": SID, "codecs": ["vp8"]}));
    control.recv("clients");
    let mut client = Client::connect(&control.socket);
    let t = client.toplevel();
    client.ready(t);
    if let Some(kind) = kind {
        let manager = client.global("wp_content_type_manager_v1");
        let says = client.of_surface(manager, t.surface);
        client.req(says, SET_CONTENT_TYPE, &args(&[kind]));
        client.req(t.surface, COMMIT, &[]);
    }
    let mut sent = Vec::new();
    for shade in 1..=8 {
        client.draw(t, (320, 180), shade * 20);
        control.next_frame(WAIT).expect("a picture");
        assert_eq!(control.drawn.len(), 1);
        sent.push(control.drawn[0].encoding);
        control.send(json!({"type": "frame_ack", "session": SID, "toplevel": 1}));
    }
    sent
}

/// `n` lossless pictures, then the stream.
fn video_after(n: usize) -> Vec<u8> {
    [vec![LOSSLESS; n], vec![VP8; 8 - n]].concat()
}

#[test]
fn a_video_or_a_game_is_a_stream_from_its_third_picture() {
    assert_eq!(plays(Some(VIDEO)), video_after(2));
    assert_eq!(plays(Some(GAME)), video_after(2));
}

#[test]
fn a_photo_and_an_app_that_says_nothing_wait_for_six_changes() {
    assert_eq!(plays(None), video_after(5));
    assert_eq!(plays(Some(PHOTO)), video_after(5));
    assert_eq!(plays(Some(0)), video_after(5));
}
