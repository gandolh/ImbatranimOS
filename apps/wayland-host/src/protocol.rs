use serde::{Deserialize, Serialize};

pub const KIND_JSON: u8 = 1;
pub const KIND_FRAME: u8 = 2;
pub const KIND_AUDIO: u8 = 3;

pub const MAX_MESSAGE: usize = 64 * 1024 * 1024;

pub const PROTOCOL_VERSION: u32 = 10;

/// The most text a text-input message carries, in UTF-8 bytes: text-input-v3
/// caps surrounding text there, under the Wayland message size.
pub const MAX_TEXT_INPUT_BYTES: usize = 4000;

pub const ENC_DEFLATE_RGBA: u8 = 1;
pub const ENC_WEBP_LOSSLESS: u8 = 2;
pub const ENC_JPEG: u8 = 3;
pub const ENC_VP8: u8 = 4;
pub const ENC_COPY: u8 = 5;

#[derive(Debug, Clone, PartialEq, Deserialize, Serialize)]
#[serde(tag = "type", rename_all = "snake_case")]
pub enum Inbound {
    SessionOpen {
        session: String,
        width: u32,
        height: u32,
        #[serde(default = "one")]
        ratio: f64,
        #[serde(default)]
        codecs: Vec<String>,
    },
    SessionClose { session: String },
    Output {
        session: String,
        width: u32,
        height: u32,
        #[serde(default = "one")]
        ratio: f64,
    },
    FrameAck { session: String, toplevel: u32 },
    Focus { session: String, toplevel: Option<u32> },
    PointerMotion {
        session: String,
        toplevel: u32,
        x: f64,
        y: f64,
    },
    PointerButton {
        session: String,
        toplevel: u32,
        button: u32,
        pressed: bool,
    },
    PointerAxis {
        session: String,
        toplevel: u32,
        dx: f64,
        dy: f64,
        v120x: i32,
        v120y: i32,
        wheel: bool,
    },
    PointerLeave { session: String },
    Key {
        session: String,
        keycode: u32,
        pressed: bool,
    },
    Configure {
        session: String,
        toplevel: u32,
        width: u32,
        height: u32,
        maximized: bool,
        #[serde(default)]
        fullscreen: bool,
    },
    Close { session: String, toplevel: u32 },
    Position {
        session: String,
        toplevel: u32,
        x: i32,
        y: i32,
    },
    PressOutside { session: String },
    Resync {
        session: String,
        #[serde(default)]
        codecs: Vec<String>,
    },
    Keyframe { session: String, toplevel: u32 },
    Freeze { session: String, frozen: bool },
    Visibility { session: String, visible: bool },
    ToplevelVisible {
        session: String,
        toplevel: u32,
        visible: bool,
    },
    KeyboardLayout { session: String, layout: String },
    Clipboard { session: String, text: String },
    TextEdit {
        session: String,
        toplevel: u32,
        #[serde(default)]
        commit: Option<String>,
        #[serde(default)]
        preedit: Option<TextPreedit>,
        #[serde(default)]
        delete: Option<TextDelete>,
    },
}

#[derive(Debug, Clone, PartialEq, Eq, Deserialize, Serialize)]
pub struct TextPreedit {
    pub text: String,
    #[serde(default)]
    pub cursor_begin: Option<i32>,
    #[serde(default)]
    pub cursor_end: Option<i32>,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Deserialize, Serialize)]
pub struct TextDelete {
    pub before: u32,
    pub after: u32,
}

fn one() -> f64 {
    1.0
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Deserialize, Serialize)]
#[serde(rename_all = "snake_case")]
pub enum Decorations {
    Server,
    Client,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Deserialize, Serialize)]
pub struct Geometry {
    pub x: i32,
    pub y: i32,
    pub width: u32,
    pub height: u32,
}

#[derive(Debug, Clone, PartialEq, Deserialize, Serialize)]
pub struct ToplevelInfo {
    pub toplevel: u32,
    /// The app's process, 0 when the host doesn't know it.
    pub pid: u32,
    /// The window it is a dialog of, one the tab knows already.
    pub parent: Option<u32>,
    /// The app wants its parent out of use while it is open.
    pub modal: bool,
    pub title: String,
    pub app_id: String,
    pub width: u32,
    pub height: u32,
    pub scale: u32,
    pub geometry: Geometry,
    pub decorations: Decorations,
    pub min_width: u32,
    pub min_height: u32,
    pub max_width: u32,
    pub max_height: u32,
}

#[derive(Debug, Clone, PartialEq, Deserialize, Serialize)]
pub struct PopupInfo {
    pub popup: u32,
    pub parent: u32,
    pub x: i32,
    pub y: i32,
    pub width: u32,
    pub height: u32,
    pub scale: u32,
    pub geometry: Geometry,
    pub grab: bool,
}

#[derive(Debug, Clone, PartialEq, Eq, Deserialize, Serialize)]
pub struct CursorImage {
    pub png: String,
    pub width: u32,
    pub height: u32,
    pub scale: u32,
    pub hotspot_x: u32,
    pub hotspot_y: u32,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Deserialize, Serialize)]
pub struct TextRect {
    pub x: i32,
    pub y: i32,
    pub width: i32,
    pub height: i32,
}

#[derive(Debug, Clone, PartialEq, Deserialize, Serialize)]
pub struct TextInputInfo {
    pub toplevel: u32,
    pub enabled: bool,
    pub purpose: String,
    pub hints: Vec<String>,
    pub text: Option<String>,
    pub cursor: u32,
    pub anchor: u32,
    pub rect: Option<TextRect>,
    pub cause: String,
}

impl TextInputInfo {
    pub fn disabled(toplevel: u32) -> TextInputInfo {
        TextInputInfo {
            toplevel,
            enabled: false,
            purpose: "normal".into(),
            hints: Vec::new(),
            text: None,
            cursor: 0,
            anchor: 0,
            rect: None,
            cause: "input_method".into(),
        }
    }
}

#[derive(Debug, Clone, PartialEq, Deserialize, Serialize)]
#[serde(tag = "type", rename_all = "snake_case")]
pub enum Outbound {
    Hello {
        version: u32,
    },
    SessionReady {
        session: String,
        display: String,
        x11_display: Option<u32>,
    },
    SessionFailed {
        session: String,
        reason: String,
    },
    ToplevelCreated {
        session: String,
        /// The id the app was started with, empty when the host doesn't know one.
        launch: String,
        #[serde(flatten)]
        info: ToplevelInfo,
    },
    ToplevelUpdated {
        session: String,
        #[serde(flatten)]
        info: ToplevelInfo,
    },
    ToplevelDestroyed {
        session: String,
        toplevel: u32,
    },
    Responding {
        session: String,
        toplevel: u32,
        responding: bool,
    },
    PopupCreated {
        session: String,
        #[serde(flatten)]
        info: PopupInfo,
    },
    PopupUpdated {
        session: String,
        #[serde(flatten)]
        info: PopupInfo,
    },
    PopupDestroyed {
        session: String,
        popup: u32,
    },
    Clients {
        session: String,
        pids: Vec<u32>,
    },
    Cursor {
        session: String,
        name: String,
        #[serde(default, skip_serializing_if = "Option::is_none")]
        image: Option<CursorImage>,
    },
    Request {
        session: String,
        toplevel: u32,
        action: String,
        #[serde(skip_serializing_if = "Option::is_none")]
        edges: Option<String>,
    },
    Clipboard {
        session: String,
        text: String,
    },
    /// Whether an app in sight asks to keep the screen on.
    KeepAwake {
        session: String,
        on: bool,
    },
    TextInput {
        session: String,
        #[serde(flatten)]
        info: TextInputInfo,
    },
}

#[derive(Debug, Clone, Copy, Default, PartialEq, Eq)]
pub struct Rect {
    pub x: u32,
    pub y: u32,
    pub w: u32,
    pub h: u32,
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct EncodedRect {
    pub rect: Rect,
    pub encoding: u8,
    pub data: Vec<u8>,
}

pub fn valid_session_id(id: &str) -> bool {
    (16..=64).contains(&id.len())
        && id
            .bytes()
            .all(|b| b.is_ascii_alphanumeric() || b == b'-' || b == b'_')
}

fn push_message(out: &mut Vec<u8>, kind: u8, payload: &[u8]) {
    let len = u32::try_from(payload.len() + 1).expect("message under 4 GiB");
    out.extend_from_slice(&len.to_le_bytes());
    out.push(kind);
    out.extend_from_slice(payload);
}

pub fn encode_json(msg: &Outbound) -> Vec<u8> {
    let json = serde_json::to_vec(msg).expect("outbound messages serialize");
    let mut out = Vec::with_capacity(json.len() + 5);
    push_message(&mut out, KIND_JSON, &json);
    out
}

pub fn encode_frame_body(toplevel: u32, width: u32, height: u32, rects: &[EncodedRect]) -> Vec<u8> {
    let size: usize = 14 + rects.iter().map(|r| 21 + r.data.len()).sum::<usize>();
    let mut body = Vec::with_capacity(size);
    body.extend_from_slice(&toplevel.to_le_bytes());
    body.extend_from_slice(&width.to_le_bytes());
    body.extend_from_slice(&height.to_le_bytes());
    let count = u16::try_from(rects.len()).expect("at most 65535 rectangles");
    body.extend_from_slice(&count.to_le_bytes());
    for r in rects {
        for v in [r.rect.x, r.rect.y, r.rect.w, r.rect.h] {
            body.extend_from_slice(&v.to_le_bytes());
        }
        body.push(r.encoding);
        let len = u32::try_from(r.data.len()).expect("rectangle under 4 GiB");
        body.extend_from_slice(&len.to_le_bytes());
        body.extend_from_slice(&r.data);
    }
    body
}

pub fn encode_frame(session: &str, body: &[u8]) -> Vec<u8> {
    encode_for_session(KIND_FRAME, session, body)
}

pub fn encode_audio(session: &str, body: &[u8]) -> Vec<u8> {
    encode_for_session(KIND_AUDIO, session, body)
}

fn encode_for_session(kind: u8, session: &str, body: &[u8]) -> Vec<u8> {
    let sid = session.as_bytes();
    let sid_len = u8::try_from(sid.len()).expect("session ids are at most 64 bytes");
    let mut payload = Vec::with_capacity(1 + sid.len() + body.len());
    payload.push(sid_len);
    payload.extend_from_slice(sid);
    payload.extend_from_slice(body);
    let mut out = Vec::with_capacity(payload.len() + 5);
    push_message(&mut out, kind, &payload);
    out
}

#[derive(Debug, PartialEq)]
pub enum DecodeError {
    TooLarge(usize),
    Empty,
    UnknownKind(u8),
    BadJson(String),
}

#[derive(Default)]
pub struct Decoder {
    buf: Vec<u8>,
}

impl Decoder {
    pub fn push(&mut self, bytes: &[u8]) {
        self.buf.extend_from_slice(bytes);
    }

    pub fn next_inbound(&mut self) -> Result<Option<Inbound>, DecodeError> {
        if self.buf.len() < 4 {
            return Ok(None);
        }
        let len = u32::from_le_bytes([self.buf[0], self.buf[1], self.buf[2], self.buf[3]]) as usize;
        if len > MAX_MESSAGE {
            return Err(DecodeError::TooLarge(len));
        }
        if len == 0 {
            return Err(DecodeError::Empty);
        }
        if self.buf.len() < 4 + len {
            return Ok(None);
        }
        let kind = self.buf[4];
        let payload: Vec<u8> = self.buf[5..4 + len].to_vec();
        self.buf.drain(..4 + len);
        if kind != KIND_JSON {
            return Err(DecodeError::UnknownKind(kind));
        }
        serde_json::from_slice(&payload)
            .map(Some)
            .map_err(|e| DecodeError::BadJson(e.to_string()))
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn fixtures_dir() -> std::path::PathBuf {
        std::path::Path::new(env!("CARGO_MANIFEST_DIR")).join("protocol-fixtures")
    }

    fn sample_frame() -> Vec<u8> {
        let body = encode_frame_body(
            7,
            640,
            480,
            &[EncodedRect {
                rect: Rect { x: 1, y: 2, w: 3, h: 4 },
                encoding: ENC_DEFLATE_RGBA,
                data: vec![0xde, 0xad, 0xbe, 0xef],
            }],
        );
        encode_frame("abcdefghijklmnop", &body)
    }

    fn sample_created() -> Vec<u8> {
        encode_json(&Outbound::ToplevelCreated {
            session: "abcdefghijklmnop".into(),
            launch: "3f0c8a52-6f0e-4a55-9a52-1d2f3a4b5c6d".into(),
            info: ToplevelInfo {
                toplevel: 7,
                pid: 4242,
                parent: Some(3),
                modal: true,
                title: "foot".into(),
                app_id: "foot".into(),
                width: 640,
                height: 480,
                scale: 1,
                geometry: Geometry { x: 0, y: 0, width: 640, height: 480 },
                decorations: Decorations::Server,
                min_width: 0,
                min_height: 0,
                max_width: 0,
                max_height: 0,
            },
        })
    }

    fn sample_audio() -> Vec<u8> {
        let mut body = 513u32.to_le_bytes().to_vec();
        body.extend_from_slice(&[0xfc, 0xff, 0xfe]);
        encode_audio("abcdefghijklmnop", &body)
    }

    fn sample_attention() -> Vec<u8> {
        encode_json(&Outbound::Request {
            session: "abcdefghijklmnop".into(),
            toplevel: 7,
            action: "attention".into(),
            edges: None,
        })
    }

    fn sample_responding() -> Vec<u8> {
        encode_json(&Outbound::Responding { session: "abcdefghijklmnop".into(), toplevel: 7, responding: false })
    }

    fn sample_clipboard() -> Vec<u8> {
        encode_json(&Outbound::Clipboard { session: "abcdefghijklmnop".into(), text: "copied ș\n\"x\"".into() })
    }

    fn sample_keep_awake() -> Vec<u8> {
        encode_json(&Outbound::KeepAwake {
            session: "abcdefghijklmnop".into(),
            on: true,
        })
    }

    fn sample_popup() -> Vec<u8> {
        encode_json(&Outbound::PopupCreated {
            session: "abcdefghijklmnop".into(),
            info: PopupInfo {
                popup: 9,
                parent: 7,
                x: 12,
                y: -4,
                width: 200,
                height: 120,
                scale: 2,
                geometry: Geometry {
                    x: 8,
                    y: 8,
                    width: 184,
                    height: 104,
                },
                grab: true,
            },
        })
    }

    fn sample_cursor_image() -> Vec<u8> {
        encode_json(&Outbound::Cursor {
            session: "abcdefghijklmnop".into(),
            name: "default".into(),
            image: Some(CursorImage {
                png: "iVBORw0KGgo=".into(),
                width: 48,
                height: 48,
                scale: 2,
                hotspot_x: 4,
                hotspot_y: 20,
            }),
        })
    }

    #[test]
    fn a_named_cursor_carries_no_image() {
        let named = Outbound::Cursor { session: "abcdefghijklmnop".into(), name: "text".into(), image: None };
        let json: serde_json::Value = serde_json::to_value(&named).unwrap();
        assert_eq!(json, serde_json::json!({"type": "cursor", "session": "abcdefghijklmnop", "name": "text"}));
    }

    fn sample_text_input() -> Vec<u8> {
        encode_json(&Outbound::TextInput {
            session: "abcdefghijklmnop".into(),
            info: TextInputInfo {
                toplevel: 7,
                enabled: true,
                purpose: "email".into(),
                hints: vec!["completion".into(), "spellcheck".into()],
                text: Some("ana@ex ș".into()),
                cursor: 6,
                anchor: 4,
                rect: Some(TextRect { x: 40, y: -2, width: 1, height: 18 }),
                cause: "other".into(),
            },
        })
    }

    #[test]
    fn text_edits_decode_with_their_parts_left_out() {
        let mut bytes = Vec::new();
        for json in [
            r#"{"type":"text_edit","session":"abcdefghijklmnop","toplevel":3,"commit":"bună ","delete":{"before":3,"after":0}}"#,
            r#"{"type":"text_edit","session":"abcdefghijklmnop","toplevel":3,"preedit":{"text":"zi","cursor_begin":2,"cursor_end":2}}"#,
            r#"{"type":"text_edit","session":"abcdefghijklmnop","toplevel":3,"preedit":{"text":"zi"}}"#,
            r#"{"type":"text_edit","session":"abcdefghijklmnop","toplevel":3}"#,
        ] {
            push_message(&mut bytes, KIND_JSON, json.as_bytes());
        }
        let mut d = Decoder::default();
        d.push(&bytes);
        assert_eq!(
            d.next_inbound(),
            Ok(Some(Inbound::TextEdit {
                session: "abcdefghijklmnop".into(),
                toplevel: 3,
                commit: Some("bună ".into()),
                preedit: None,
                delete: Some(TextDelete { before: 3, after: 0 }),
            }))
        );
        let preedit = |begin, end| Some(TextPreedit { text: "zi".into(), cursor_begin: begin, cursor_end: end });
        assert!(matches!(d.next_inbound(), Ok(Some(Inbound::TextEdit { preedit: p, commit: None, delete: None, .. })) if p == preedit(Some(2), Some(2))));
        assert!(matches!(d.next_inbound(), Ok(Some(Inbound::TextEdit { preedit: p, .. })) if p == preedit(None, None)));
        assert!(matches!(
            d.next_inbound(),
            Ok(Some(Inbound::TextEdit { commit: None, preedit: None, delete: None, .. }))
        ));
    }

    #[test]
    fn a_disabled_field_says_nothing_about_its_text() {
        let json = serde_json::to_value(Outbound::TextInput {
            session: "abcdefghijklmnop".into(),
            info: TextInputInfo::disabled(4),
        })
        .unwrap();
        assert_eq!(
            json,
            serde_json::json!({
                "type": "text_input", "session": "abcdefghijklmnop", "toplevel": 4, "enabled": false,
                "purpose": "normal", "hints": [], "text": null, "cursor": 0, "anchor": 0, "rect": null,
                "cause": "input_method"
            })
        );
    }

    #[test]
    fn input_messages_decode() {
        let mut d = Decoder::default();
        let mut bytes = Vec::new();
        for json in [
            r#"{"type":"focus","session":"abcdefghijklmnop","toplevel":null}"#,
            r#"{"type":"pointer_axis","session":"abcdefghijklmnop","toplevel":2,"dx":0,"dy":15,"v120x":0,"v120y":120,"wheel":true}"#,
            r#"{"type":"key","session":"abcdefghijklmnop","keycode":30,"pressed":true}"#,
            r#"{"type":"position","session":"abcdefghijklmnop","toplevel":2,"x":-30,"y":40}"#,
            r#"{"type":"press_outside","session":"abcdefghijklmnop"}"#,
            r#"{"type":"freeze","session":"abcdefghijklmnop","frozen":true}"#,
            r#"{"type":"toplevel_visible","session":"abcdefghijklmnop","toplevel":4,"visible":false}"#,
            r#"{"type":"keyboard_layout","session":"abcdefghijklmnop","layout":"ro"}"#,
            r#"{"type":"clipboard","session":"abcdefghijklmnop","text":"pasted ș\n"}"#,
            r#"{"type":"output","session":"abcdefghijklmnop","width":800,"height":600,"ratio":2.5}"#,
            r#"{"type":"session_open","session":"abcdefghijklmnop","width":800,"height":600,"ratio":1,"codecs":["vp8","copy"]}"#,
            r#"{"type":"resync","session":"abcdefghijklmnop","codecs":["vp8"]}"#,
            r#"{"type":"keyframe","session":"abcdefghijklmnop","toplevel":5}"#,
        ] {
            push_message(&mut bytes, KIND_JSON, json.as_bytes());
        }
        d.push(&bytes);
        assert_eq!(
            d.next_inbound(),
            Ok(Some(Inbound::Focus { session: "abcdefghijklmnop".into(), toplevel: None }))
        );
        assert!(matches!(d.next_inbound(), Ok(Some(Inbound::PointerAxis { v120y: 120, wheel: true, .. }))));
        assert!(matches!(d.next_inbound(), Ok(Some(Inbound::Key { keycode: 30, pressed: true, .. }))));
        assert!(matches!(d.next_inbound(), Ok(Some(Inbound::Position { toplevel: 2, x: -30, y: 40, .. }))));
        assert!(matches!(d.next_inbound(), Ok(Some(Inbound::PressOutside { .. }))));
        assert!(matches!(d.next_inbound(), Ok(Some(Inbound::Freeze { frozen: true, .. }))));
        assert!(matches!(d.next_inbound(), Ok(Some(Inbound::ToplevelVisible { toplevel: 4, visible: false, .. }))));
        assert_eq!(
            d.next_inbound(),
            Ok(Some(Inbound::KeyboardLayout { session: "abcdefghijklmnop".into(), layout: "ro".into() }))
        );
        assert_eq!(
            d.next_inbound(),
            Ok(Some(Inbound::Clipboard { session: "abcdefghijklmnop".into(), text: "pasted ș\n".into() }))
        );
        assert_eq!(
            d.next_inbound(),
            Ok(Some(Inbound::Output { session: "abcdefghijklmnop".into(), width: 800, height: 600, ratio: 2.5 }))
        );
        assert!(matches!(d.next_inbound(), Ok(Some(Inbound::SessionOpen { codecs, .. })) if codecs == ["vp8", "copy"]));
        assert!(matches!(d.next_inbound(), Ok(Some(Inbound::Resync { codecs, .. })) if codecs == ["vp8"]));
        assert!(matches!(d.next_inbound(), Ok(Some(Inbound::Keyframe { toplevel: 5, .. }))));
    }

    #[test]
    fn session_ids_are_file_name_safe() {
        assert!(valid_session_id("abcdefghijklmnop"));
        assert!(valid_session_id("A-b_c0123456789xyzXYZ"));
        assert!(!valid_session_id("short"));
        assert!(!valid_session_id("abcdefghijklmnop/../x"));
        assert!(!valid_session_id(&"a".repeat(65)));
    }

    #[test]
    fn frames_have_the_documented_layout() {
        let msg = sample_frame();
        let len = u32::from_le_bytes(msg[0..4].try_into().unwrap()) as usize;
        assert_eq!(len, msg.len() - 4);
        assert_eq!(msg[4], KIND_FRAME);
        assert_eq!(msg[5], 16);
        assert_eq!(&msg[6..22], b"abcdefghijklmnop");
        let body = &msg[22..];
        assert_eq!(u32::from_le_bytes(body[0..4].try_into().unwrap()), 7);
        assert_eq!(u32::from_le_bytes(body[4..8].try_into().unwrap()), 640);
        assert_eq!(u32::from_le_bytes(body[8..12].try_into().unwrap()), 480);
        assert_eq!(u16::from_le_bytes(body[12..14].try_into().unwrap()), 1);
        assert_eq!(body[30], ENC_DEFLATE_RGBA);
        assert_eq!(u32::from_le_bytes(body[31..35].try_into().unwrap()), 4);
        assert_eq!(&body[35..], &[0xde, 0xad, 0xbe, 0xef]);
    }

    #[test]
    fn sound_messages_have_the_documented_layout() {
        let msg = sample_audio();
        let len = u32::from_le_bytes(msg[0..4].try_into().unwrap()) as usize;
        assert_eq!(len, msg.len() - 4);
        assert_eq!(msg[4], KIND_AUDIO);
        assert_eq!(msg[5], 16);
        assert_eq!(&msg[6..22], b"abcdefghijklmnop");
        assert_eq!(u32::from_le_bytes(msg[22..26].try_into().unwrap()), 513);
        assert_eq!(&msg[26..], &[0xfc, 0xff, 0xfe]);
    }

    #[test]
    fn inbound_messages_decode_across_split_reads() {
        let json = br#"{"type":"session_open","session":"abcdefghijklmnop","width":1280,"height":720}"#;
        let mut bytes = Vec::new();
        push_message(&mut bytes, KIND_JSON, json);
        push_message(&mut bytes, KIND_JSON, br#"{"type":"frame_ack","session":"abcdefghijklmnop","toplevel":3}"#);
        let mut d = Decoder::default();
        d.push(&bytes[..7]);
        assert_eq!(d.next_inbound(), Ok(None));
        d.push(&bytes[7..]);
        assert_eq!(
            d.next_inbound(),
            Ok(Some(Inbound::SessionOpen {
                session: "abcdefghijklmnop".into(),
                width: 1280,
                height: 720,
                ratio: 1.0,
                codecs: vec![],
            }))
        );
        assert_eq!(
            d.next_inbound(),
            Ok(Some(Inbound::FrameAck {
                session: "abcdefghijklmnop".into(),
                toplevel: 3
            }))
        );
        assert_eq!(d.next_inbound(), Ok(None));
    }

    #[test]
    fn oversized_and_unknown_messages_are_refused() {
        let mut d = Decoder::default();
        d.push(&(MAX_MESSAGE as u32 + 1).to_le_bytes());
        assert!(matches!(d.next_inbound(), Err(DecodeError::TooLarge(_))));
        let mut d = Decoder::default();
        let mut bytes = Vec::new();
        push_message(&mut bytes, 9, b"x");
        d.push(&bytes);
        assert_eq!(d.next_inbound(), Err(DecodeError::UnknownKind(9)));
    }

    #[test]
    fn fixtures_match_the_encoder() {
        let cases = [
            ("frame.bin", sample_frame()),
            ("toplevel-created.bin", sample_created()),
            ("popup-created.bin", sample_popup()),
            ("clipboard.bin", sample_clipboard()),
            ("audio.bin", sample_audio()),
            ("text-input.bin", sample_text_input()),
            ("cursor-image.bin", sample_cursor_image()),
            ("request-attention.bin", sample_attention()),
            ("responding.bin", sample_responding()),
            ("keep-awake.bin", sample_keep_awake()),
        ];
        for (name, bytes) in cases {
            let path = fixtures_dir().join(name);
            if std::env::var_os("UPDATE_FIXTURES").is_some() {
                std::fs::create_dir_all(fixtures_dir()).unwrap();
                std::fs::write(&path, &bytes).unwrap();
            }
            let on_disk = std::fs::read(&path).unwrap_or_else(|_| panic!("missing fixture {name}"));
            assert_eq!(on_disk, bytes, "{name} differs from the encoder");
        }
    }
}
