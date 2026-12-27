# Brief 311: An X11 app is offered only the text types that can hold the text

**Depends on:** none. Not beside 206 or 221, which change the same host file.

**Builder:** Sonnet: one condition and its test, after a look at what apps ask for.

**Before you start:** run `brief-board guide`.

Filed 2026-12-27 from this repo's open todos, which the owner had read and asked to be built: stored data stays as it
is, and nothing a person sees changes without an approved drawing. The code was read again before filing. Line numbers
are from that day.

## Context

Pasting `ăâ` into an app that runs through Xwayland can arrive as `?` and a broken letter. It was seen once, in
Chromium, which stays out of the desktop, so this is about whether any other app does the same. The pane's X11 apps
come first, and nothing changes if none of them does it.

The walk of brief 205 kept the letters that arrived: a question mark and one byte that isn't UTF-8. `latin1_bytes`
answers just so (`apps/wayland-host/src/session.rs:2105`) when an app asks for the old X type `STRING`, which holds
Latin-1 only (`x11_paste`, `:1933-1943`). The host offers `STRING` beside UTF-8 for every text
(`X11_OFFERED_MIME_TYPES`, `apps/wayland-host/src/clipboard.rs:9`), so an app that takes `STRING` first gets the
poorer one.

## Decisions

All settled. None is open.

- **For the tab's text the host offers `STRING` only when every letter fits Latin-1.** Without it smithay refuses the
  type, and the app can ask for the next one, UTF-8. X's own rule says the same: an owner refuses a type it can't
  convert to.
- **An app that knows only `STRING` pastes nothing then,** where it got question marks. Text that fits, such as `é`,
  reaches it as today.
- **A Wayland app's text is offered as today.** The host doesn't know that text before somebody pastes it.
- **Show it first.** If no app of step 1 asks for `STRING` while UTF-8 is offered, stop, write the table into the
  outcome, and change nothing.

## Files you OWN

- `apps/wayland-host/src/session.rs` (`set_clipboard`), `apps/wayland-host/src/clipboard.rs`, their tests

## Files you must NOT touch

- `apps/wayland-host/vendor/smithay/`, `apps/wayland-host/src/session/x11.rs`

## What to do

1. In the dev container, copy `ăâ` on the desktop and paste it into xterm, Emacs, a Tk program and a Java program from
   the pane. Log which type each asks for, in a build of your own that isn't committed. Write the table.
2. Two tests on `set_clipboard`: `ăâ` is offered without `STRING`, `é` with it. Then the condition.

## Acceptance

- The table of step 1 is in the outcome, before and after.
- `ăâ`, `é` and plain English paste whole into xterm with Shift+Insert, and a copy in xterm still reaches Notepad.
- The host's tests that are there today pass unchanged.
- The host's `cargo test --locked` and `npm run check` exit 0. Deploy step: `server`, the owner's.
