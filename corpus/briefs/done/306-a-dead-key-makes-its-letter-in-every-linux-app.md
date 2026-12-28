# Brief 306: A dead key makes its letter in every Linux app

**Depends on:** none. Not beside 206, 221 or 223, which change the same host files.

**Builder:** Opus: it changes how keys reach every Linux app.

**Before you start:** run `brief-board guide`.

Filed 2026-12-27 from this repo's open todos, which the owner had read and asked to be built: stored data stays as it
is, and nothing a person sees changes without an approved drawing. The code was read again before filing. Line numbers
are from that day.

## Context

With the Romanian layout, AltGr with a digit that holds an accent and then a letter should give the accented letter.
In GNOME Text Editor it gives the plain one: `e` in place of `é`. Other apps on the same desktop get it right.

Seen by the builder of brief 271, on the build before that brief too, and in one GTK 4 app only. A GTK 3, a Qt and an
X11 app weren't tried.

- The layout sends the dead key. `KEYBOARD_LAYOUTS` (`apps/wayland-host/src/session.rs:82`) offers `us` and `ro` in
  its `std` form, which has twelve accents behind AltGr. The `us` layout has none.
- Every key goes to the app as it came: `SessionState::key` (`apps/wayland-host/src/session.rs:1387`) forwards each
  one, and each app puts an accent and a letter together itself.
- The host also offers every app the text-input protocol, for the phone's keyboard
  (`apps/wayland-host/src/session/text_input.rs:252`). GTK 4's Wayland input method is said to leave composing to the
  compositor once that is offered (read in GTK 4.24.1's source by the builder of brief 271, not checked again here).

## Decisions

All settled. None is open.

- **The host composes, for an app whose text field is switched on through text-input.** The accent key is held back,
  the next key is held back with it, and the letter goes to the app as `commit_string` and `done`, the way `text_edit`
  (`apps/wayland-host/src/session/text_input.rs:371`) already sends a phone's text.
- **Every other app gets its keys as today:** an app with no text field on, and every X11 app.
- **A second key that makes no letter with the accent goes on alone,** as it does today, and the accent is dropped.
  Ctrl, Alt or the Super key held down skips composing. A change of focus and a text field that is switched off forget
  a waiting accent.
- **A key that was held back is held back when it comes up too.** smithay forwards a release whose press it was told
  to keep, so the host remembers which keys it kept.
- **The table is a small file inside the host,** read with `xkbcommon`'s compose support, which smithay already
  brings. It holds the two-key sequences of libX11's `en_US.UTF-8` table that start with one of the twelve accents,
  about 770 lines, with libX11's licence at its head. The image has libxkbcommon and not libX11's tables, and a
  package for one file isn't worth it.
- *Rejected*: text-input only for a tab on a touch screen. A desktop that was started on a laptop goes on on a phone,
  and GTK picks its input method once, at its start.
- *Rejected*: answering `gtk-im-module` with `simple` in `apps/backend/src/modules/linux-apps/dbus/gtk4-settings.ts`.
  GTK 4 would compose, and would no longer hear the phone's keyboard.

## Files you OWN

- `apps/wayland-host/src/session.rs`, `apps/wayland-host/src/session/text_input.rs`, a new module for composing, and
  the table
- `apps/wayland-host/tests/text_input.rs`, `apps/wayland-host/tests/keyboard.rs`
- `apps/wayland-host/PROTOCOL.md` (one sentence: no message changes)
- `corpus/wiki/decisions-linux-apps-input-files-look.md` (one entry)

## Files you must NOT touch

- `apps/wayland-host/vendor/smithay/`, `apps/core/`, `apps/backend/`

## What to do

1. Prove the cause before you write code. With the Romanian layout in the dev container, start GNOME Text Editor from
   a Terminal with `GTK_IM_MODULE=simple` and type AltGr and 9, then `e`. If `é` doesn't arrive, the cause is another
   one: stop and write what you saw.
2. Try the same keys in Mousepad (GTK 3), FeatherPad (Qt) and xterm (X11), as they are today. Write the four results
   down.
3. Tests first, with the hand-written client: a field that is on gets one `commit_string` of `é` and no key event for
   either key. A client with no field gets both keys. An accent, a click into another window and a letter give the
   plain letter there.
4. Build it, then go through step 2 again.

## Acceptance

- In the dev container `é`, `ñ` and `ü` arrive in GNOME Text Editor, Mousepad, FeatherPad and xterm. `ă`, `ș` and `€`
  arrive as before. The report has a capture of each app.
- A phone-sized touch tab still types into GNOME Text Editor with the on-screen keyboard, with a suggestion and a
  deletion in it.
- The tests that are in `apps/wayland-host/tests/text_input.rs` and `apps/wayland-host/tests/keyboard.rs` today pass
  unchanged.
- The host's `cargo test --locked` and `npm run check` exit 0. Deploy step: `server`, the owner's.

## Outcome (2026-12-28)

Built as decided. Ready for deploy (`server`).

- **The cause is the one the brief names.** On the host from before, with the Romanian layout, GNOME Text Editor started with
  `GTK_IM_MODULE=simple` gave `é`, and started as usual gave `e`.
- **The four apps, before and after.** The keys were `é ñ ü É`, a plain `e`, `ă ș €`, an accent with a space, an accent with `x`, and `z`.

  | App | Before | After |
  |---|---|---|
  | GNOME Text Editor (GTK 4) | `enuEeăș€ xz` | `éñüÉeăș€'xz` |
  | Mousepad (GTK 3) | `éñüÉeăș€'´xz` | `éñüÉeăș€'xz` |
  | FeatherPad (Qt) | `éñüÉeăș€'xz` | the same |
  | xterm (X11) | `éñüÉe'z` | the same |

- **xterm writes Latin-1** when no language is set, which is how the desktop starts it, so `ă ș €` never reached it. Started with `LC_ALL=C.UTF-8`
  it got them too. An accent with `x` gives nothing there, which is xterm's own doing.
- **One thing changed in Mousepad:** it used to write the accent itself before a letter that takes none. Now the accent is dropped there too, as decided.
- **A phone-sized touch tab** typed into GNOME Text Editor through the hidden text field: a word being composed, a suggestion that replaced it, a
  deletion, then `é` from keys, then the on-screen keyboard again. The app held `Bună ziua éla`, as wanted. This was a browser that plays a phone's
  keyboard, not a real phone.
- **One rule covers the three ways to forget an accent.** A field that is switched on starts with none waiting. A field has to be switched on again after
  its window lost the keyboard, so a change of focus needs no line of its own.
- **The table holds 661 sequences,** not about 770: that is the count in libX11 1.8.14.
- **Tests:** five new ones for a field, one for an app without a field, one for the table. The five failed on the code from before. Sixteen rules were
  broken on purpose, one at a time, and a test failed for each. `cargo test --locked` exits 0, and the tests from before are as they were.
