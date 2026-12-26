//! The launch a window comes from: the desktop gives an app it starts an id in its environment, as
//! `XDG_ACTIVATION_TOKEN` and, for X11 apps, `DESKTOP_STARTUP_ID`, and the tab gets it back with the app's windows.

use std::fs::File;
use std::io::Read;

const VARIABLES: [&[u8]; 2] = [b"XDG_ACTIVATION_TOKEN=", b"DESKTOP_STARTUP_ID="];
const MAX_ENVIRON: u64 = 2 * 1024 * 1024;

/// `id` when it has the form of the desktop's own ids (8 to 64 letters, digits and dashes), else nothing.
pub fn checked(id: &str) -> Option<String> {
    let own = (8..=64).contains(&id.len()) && id.bytes().all(|b| b.is_ascii_alphanumeric() || b == b'-');
    own.then(|| id.to_string())
}

/// The id process `pid` was started with. Empty when it has none, is gone, or belongs to somebody else.
pub fn of_process(pid: u32) -> String {
    let mut environ = Vec::new();
    let read = File::open(format!("/proc/{pid}/environ")).and_then(|f| f.take(MAX_ENVIRON).read_to_end(&mut environ));
    match read {
        Ok(_) => in_environ(&environ),
        Err(_) => String::new(),
    }
}

fn in_environ(environ: &[u8]) -> String {
    VARIABLES
        .iter()
        .find_map(|name| {
            let value = environ.split(|b| *b == 0).find_map(|entry| entry.strip_prefix(*name))?;
            checked(std::str::from_utf8(value).ok()?)
        })
        .unwrap_or_default()
}

#[cfg(test)]
mod tests {
    use super::*;

    const ID: &str = "3f0c8a52-6f0e-4a55-9a52-1d2f3a4b5c6d";

    #[test]
    fn the_activation_token_comes_before_the_startup_id() {
        assert_eq!(in_environ(format!("HOME=/srv/x\0XDG_ACTIVATION_TOKEN={ID}\0A=b\0").as_bytes()), ID);
        assert_eq!(in_environ(format!("DESKTOP_STARTUP_ID={ID}\0XDG_ACTIVATION_TOKEN=one-two-3\0").as_bytes()), "one-two-3");
        assert_eq!(in_environ(format!("DESKTOP_STARTUP_ID={ID}\0XDG_ACTIVATION_TOKEN=\0").as_bytes()), ID);
    }

    #[test]
    fn an_id_of_another_form_counts_as_none() {
        for value in ["", "short-1", "with space 12", "gnome_TIME12345", &"a".repeat(65)] {
            assert_eq!(in_environ(format!("XDG_ACTIVATION_TOKEN={value}\0").as_bytes()), "", "{value:?}");
        }
        assert_eq!(in_environ(format!("MY_XDG_ACTIVATION_TOKEN={ID}\0").as_bytes()), "");
        assert_eq!(in_environ(b"XDG_ACTIVATION_TOKEN=\xff\xfe\xff\xfe\xff\xfe\xff\xfe\0"), "");
        assert_eq!(checked(&"a".repeat(64)).map(|id| id.len()), Some(64));
    }

    #[test]
    fn a_process_that_is_gone_or_unknown_has_none() {
        let mut child = std::process::Command::new("true").env("XDG_ACTIVATION_TOKEN", ID).spawn().unwrap();
        let pid = child.id();
        child.wait().unwrap();
        assert_eq!(of_process(pid), "");
        assert_eq!(of_process(0), "");
    }
}
