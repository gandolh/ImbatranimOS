//! An accent key and the letter after it, put together here for an app whose text field is switched on through
//! text-input. GTK 4 leaves that to the display once it speaks text-input, and gave `e` for an acute accent and an
//! `e`. The two keys stay in the host, and the letter goes to the field as text. Every other app gets its keys as they
//! are and puts accents together itself.

use smithay::input::keyboard::xkb::compose::{
    FeedResult, State, Status, Table, COMPILE_NO_FLAGS, FORMAT_TEXT_V1, STATE_NO_FLAGS,
};
use smithay::input::keyboard::xkb::{Context, CONTEXT_NO_FLAGS};
use smithay::input::keyboard::{Keycode, Keysym, ModifiersState};

const TABLE: &str = include_str!("accents.compose");

#[derive(Debug, PartialEq)]
pub(super) enum Typed {
    /// The key goes to the app.
    Key,
    /// It stays here: an accent, which waits for its letter.
    Accent,
    /// It stays here, and the app gets this text.
    Text(String),
}

pub(super) struct Accents {
    state: State,
    /// The keys whose press stayed here. The app doesn't hear them come up either.
    kept: Vec<Keycode>,
}

impl Accents {
    pub fn new() -> Accents {
        let context = Context::new(CONTEXT_NO_FLAGS);
        let table = Table::new_from_buffer(&context, TABLE, "en_US.UTF-8", FORMAT_TEXT_V1, COMPILE_NO_FLAGS)
            .expect("the table of accents is part of the host");
        Accents { state: State::new(&table, STATE_NO_FLAGS), kept: Vec::new() }
    }

    /// What a pressed key is. `field`: the app has a text field on.
    pub fn press(&mut self, key: Keycode, sym: Keysym, held: &ModifiersState, field: bool) -> Typed {
        self.kept.retain(|k| *k != key);
        if !field || held.ctrl || held.alt || held.logo {
            self.forget();
            return Typed::Key;
        }
        if self.state.feed(sym) == FeedResult::Ignored {
            // Shift or AltGr, on the way to the letter.
            return Typed::Key;
        }
        if self.state.status() == Status::Cancelled {
            // It makes nothing with the accent, so it counts as if it came alone.
            self.state.feed(sym);
        }
        let typed = match self.state.status() {
            Status::Composing => Typed::Accent,
            Status::Composed => Typed::Text(self.state.utf8().unwrap_or_default()),
            Status::Nothing | Status::Cancelled => return Typed::Key,
        };
        self.kept.push(key);
        typed
    }

    /// Whether a key that comes up was one whose press stayed here.
    pub fn release(&mut self, key: Keycode) -> bool {
        let kept = self.kept.len();
        self.kept.retain(|k| *k != key);
        self.kept.len() < kept
    }

    /// Drops an accent that waits for its letter.
    pub fn forget(&mut self) {
        self.state.reset();
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use smithay::input::keyboard::keysyms;

    #[test]
    fn each_accent_of_the_romanian_layout_makes_its_letter() {
        for (accent, letter, text) in [
            (keysyms::KEY_dead_tilde, 'n', "ñ"),
            (keysyms::KEY_dead_caron, 's', "š"),
            (keysyms::KEY_dead_circumflex, 'a', "â"),
            (keysyms::KEY_dead_breve, 'a', "ă"),
            (keysyms::KEY_dead_abovering, 'a', "å"),
            (keysyms::KEY_dead_ogonek, 'e', "ę"),
            (keysyms::KEY_dead_grave, 'e', "è"),
            (keysyms::KEY_dead_abovedot, 'z', "ż"),
            (keysyms::KEY_dead_acute, 'e', "é"),
            (keysyms::KEY_dead_doubleacute, 'o', "ő"),
            (keysyms::KEY_dead_diaeresis, 'u', "ü"),
            (keysyms::KEY_dead_cedilla, 'c', "ç"),
        ] {
            let mut accents = Accents::new();
            let held = ModifiersState::default();
            assert_eq!(accents.press(18u32.into(), accent.into(), &held, true), Typed::Accent, "{text}");
            let letter = Keysym::from_char(letter);
            assert_eq!(accents.press(26u32.into(), letter, &held, true), Typed::Text(text.into()));
        }
    }
}
