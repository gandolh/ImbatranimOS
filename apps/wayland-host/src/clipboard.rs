use std::sync::Arc;

use smithay::wayland::selection::SelectionTarget;

const READ_PREFERENCE: [&str; 5] = ["text/plain;charset=utf-8", "UTF8_STRING", "text/plain", "TEXT", "STRING"];

pub const OFFERED_MIME_TYPES: [&str; 5] = ["text/plain;charset=utf-8", "text/plain", "UTF8_STRING", "TEXT", "STRING"];

pub const X11_OFFERED_MIME_TYPES: [&str; 3] = ["text/plain;charset=utf-8", "text/plain", "STRING"];

/// What X11 apps are offered for `text`. X's old `STRING` holds Latin-1 only, and an owner refuses a type it can't
/// convert to: the app asks for the next one, or pastes nothing.
pub fn x11_types_for(text: &str) -> Vec<&'static str> {
    let latin1 = text.chars().all(|c| c <= '\u{ff}');
    X11_OFFERED_MIME_TYPES.into_iter().filter(|t| latin1 || *t != "STRING").collect()
}

pub const FILLED_BY_TAB: [SelectionTarget; 2] = [SelectionTarget::Clipboard, SelectionTarget::Primary];

pub fn goes_to_tab(target: SelectionTarget) -> bool {
    target == SelectionTarget::Clipboard
}

pub fn selection_name(target: SelectionTarget) -> &'static str {
    match target {
        SelectionTarget::Clipboard => "CLIPBOARD",
        SelectionTarget::Primary => "PRIMARY",
    }
}

#[derive(Debug, Default)]
pub struct PerSelection<T> {
    clipboard: T,
    primary: T,
}

impl<T> PerSelection<T> {
    pub fn get(&self, target: SelectionTarget) -> &T {
        match target {
            SelectionTarget::Clipboard => &self.clipboard,
            SelectionTarget::Primary => &self.primary,
        }
    }

    pub fn get_mut(&mut self, target: SelectionTarget) -> &mut T {
        match target {
            SelectionTarget::Clipboard => &mut self.clipboard,
            SelectionTarget::Primary => &mut self.primary,
        }
    }
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub enum HostSelection {
    Tab(Arc<str>),
    X11 { mime: String },
}

#[derive(Debug, PartialEq, Eq)]
pub enum PasteFrom {
    Text(Arc<str>),
    WaylandApp(String),
    X11App(String),
    Nothing,
}

pub fn paste_from(held: Option<&HostSelection>, wayland_mime: Option<&str>, x11: bool) -> PasteFrom {
    match held {
        Some(HostSelection::Tab(text)) => PasteFrom::Text(Arc::clone(text)),
        Some(HostSelection::X11 { .. }) if x11 => PasteFrom::Nothing,
        Some(HostSelection::X11 { mime }) => PasteFrom::X11App(mime.clone()),
        None if x11 => wayland_mime.map_or(PasteFrom::Nothing, |m| PasteFrom::WaylandApp(m.to_string())),
        None => PasteFrom::Nothing,
    }
}

pub const MAX_CLIPBOARD_BYTES: usize = 1024 * 1024;

pub fn text_mime(offered: &[String]) -> Option<String> {
    let normal = |m: &str| m.chars().filter(|c| !c.is_whitespace()).collect::<String>().to_ascii_lowercase();
    READ_PREFERENCE.iter().find_map(|wanted| {
        let wanted = normal(wanted);
        offered.iter().find(|m| normal(m) == wanted).cloned()
    })
}

#[derive(Default)]
pub struct Collector {
    bytes: Vec<u8>,
    too_large: bool,
}

impl Collector {
    pub fn push(&mut self, chunk: &[u8]) -> bool {
        if self.bytes.len() + chunk.len() > MAX_CLIPBOARD_BYTES {
            self.too_large = true;
            self.bytes.clear();
            return false;
        }
        self.bytes.extend_from_slice(chunk);
        true
    }

    pub fn finish(self) -> Option<String> {
        if self.too_large || self.bytes.is_empty() {
            return None;
        }
        Some(String::from_utf8_lossy(&self.bytes).into_owned())
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn offered(types: &[&str]) -> Vec<String> {
        types.iter().map(|s| s.to_string()).collect()
    }

    #[test]
    fn reads_the_best_text_type_offered() {
        // Firefox's offer for copied page text.
        let firefox = offered(&["text/html", "text/_moz_htmlcontext", "text/plain;charset=utf-8", "UTF8_STRING"]);
        assert_eq!(text_mime(&firefox).as_deref(), Some("text/plain;charset=utf-8"));
        assert_eq!(text_mime(&offered(&["STRING", "UTF8_STRING"])).as_deref(), Some("UTF8_STRING"));
        assert_eq!(
            text_mime(&offered(&["text/plain; charset=UTF-8"])).as_deref(),
            Some("text/plain; charset=UTF-8")
        );
    }

    #[test]
    fn ignores_offers_with_no_text() {
        assert_eq!(text_mime(&offered(&["image/png", "text/uri-list", "text/html"])), None);
        assert_eq!(text_mime(&[]), None);
    }

    #[test]
    fn collects_text_up_to_the_limit() {
        let mut c = Collector::default();
        assert!(c.push("ș ț ".as_bytes()));
        assert!(c.push(b"done"));
        assert_eq!(c.finish().as_deref(), Some("ș ț done"));

        let mut c = Collector::default();
        assert!(c.push(&vec![b'a'; MAX_CLIPBOARD_BYTES]));
        assert!(!c.push(b"one byte too many"));
        assert_eq!(c.finish(), None);
    }

    #[test]
    fn empty_or_broken_text() {
        assert_eq!(Collector::default().finish(), None);
        let mut c = Collector::default();
        c.push(&[0x66, 0x6f, 0xff, 0x6f]);
        assert_eq!(c.finish().as_deref(), Some("fo\u{fffd}o"));
    }

    #[test]
    fn the_offer_covers_what_apps_ask_for() {
        for mime in READ_PREFERENCE {
            assert!(OFFERED_MIME_TYPES.contains(&mime));
        }
    }

    #[test]
    fn x11_apps_are_offered_the_text_targets() {
        // smithay names UTF8_STRING and TEXT by these mime types, both ways.
        for mime in ["text/plain;charset=utf-8", "text/plain", "STRING"] {
            assert!(X11_OFFERED_MIME_TYPES.contains(&mime));
        }
        for mime in X11_OFFERED_MIME_TYPES {
            assert!(OFFERED_MIME_TYPES.contains(&mime));
        }
    }

    #[test]
    fn an_x11_copy_is_read_in_its_best_text_type() {
        // xterm's TARGETS as smithay reports them: UTF8_STRING and TEXT by
        // their mime names, COMPOUND_TEXT and STRING dropped.
        assert_eq!(
            text_mime(&offered(&["text/plain;charset=utf-8", "text/plain"])).as_deref(),
            Some("text/plain;charset=utf-8")
        );
        assert_eq!(text_mime(&offered(&["image/png"])), None);
    }

    #[test]
    fn the_tabs_text_fills_both_selections() {
        assert!(FILLED_BY_TAB.contains(&SelectionTarget::Clipboard));
        assert!(FILLED_BY_TAB.contains(&SelectionTarget::Primary));
    }

    #[test]
    fn only_a_copy_goes_to_the_tab_never_a_highlight() {
        assert!(goes_to_tab(SelectionTarget::Clipboard));
        assert!(!goes_to_tab(SelectionTarget::Primary));
    }

    #[test]
    fn each_selection_keeps_its_own_value() {
        let mut slots: PerSelection<Option<&str>> = PerSelection::default();
        *slots.get_mut(SelectionTarget::Clipboard) = Some("copied");
        *slots.get_mut(SelectionTarget::Primary) = Some("highlighted");
        *slots.get_mut(SelectionTarget::Primary) = Some("highlighted again");
        assert_eq!(*slots.get(SelectionTarget::Clipboard), Some("copied"));
        assert_eq!(*slots.get(SelectionTarget::Primary), Some("highlighted again"));
    }

    #[test]
    fn a_paste_reads_whoever_holds_the_clipboard() {
        let tab = HostSelection::Tab(Arc::from("ș"));
        let x11 = HostSelection::X11 { mime: "text/plain;charset=utf-8".into() };
        let text = PasteFrom::Text(Arc::from("ș"));
        assert_eq!(paste_from(Some(&tab), None, false), text);
        assert_eq!(paste_from(Some(&tab), Some("UTF8_STRING"), true), text);
        assert_eq!(paste_from(Some(&x11), None, false), PasteFrom::X11App("text/plain;charset=utf-8".into()));
        assert_eq!(paste_from(Some(&x11), None, true), PasteFrom::Nothing);
        assert_eq!(paste_from(None, Some("UTF8_STRING"), true), PasteFrom::WaylandApp("UTF8_STRING".into()));
        assert_eq!(paste_from(None, None, true), PasteFrom::Nothing);
        assert_eq!(paste_from(None, Some("UTF8_STRING"), false), PasteFrom::Nothing);
    }
}
