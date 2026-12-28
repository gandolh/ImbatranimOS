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

## Outcome (2026-12-28)

Built, with one deviation. Ready for deploy (`server`).

- **The cause was in the vendored window manager.** When a paste was over, smithay kept it in its list. At the same window's next paste it refused
  the finished one once more, ahead of the new answer. xterm and Java go by the time in the answer and ignored that. Tk and Emacs took it for the
  new answer and asked for a poorer type. A finished paste leaves the list now, and both ask for `UTF8_STRING` only.
- **The condition is built as decided:** the tab's text is offered as `STRING` only when Latin-1 holds every letter. Alone it made Tk worse: its second and
  third paste of `ăâ` then gave nothing. With the other change they are whole.

**Deviation: `vendor/smithay/` changed against this brief's list,** by the controller's decision, as the fourth change that `vendor/README.md` lists. The
cause is there, and the condition alone doesn't make these pastes whole. The newest release, 0.7.1, still has the fault, and smithay's
main branch doesn't.

What arrived, pasted one after the other into the same window:

| App on Xwayland | Before | With both changes |
|---|---|---|
| xterm with `LC_ALL=C.UTF-8`, Shift+Insert: `ăâ`, `é`, plain English | whole, asks for `UTF8_STRING` | the same |
| xterm with no language set, the same three | `é` and plain English whole, `ăâ` as `#â`; asks for `UTF8_STRING` | the same |
| Java (Swing): the same three | whole, asks for `TARGETS` and `UTF8_STRING` | the same |
| Tk: plain English, `ăâ`, `ăâ` | the second is `?â`: it asks for `UTF8_STRING`, then `STRING` | whole, asks for `UTF8_STRING` only |
| Emacs: `plain`, `ăâ`, `é`, `ăâ`, `é` | the first is whole. From the second on it asks for `UTF8_STRING`, then `COMPOUND_TEXT`, and `é` is `Ã©` | whole, asks for `UTF8_STRING` and `TIMESTAMP` |
| Tk: 200 KB, `é`, 200 KB, `ăâ` | the second 200 KB are broken: it asks for `STRING` too | whole |

With both changes a fourth paste into xterm and Java, `ăâ` again, went as the first did.

- **xterm with no language set** works in Latin-1, which has no `ă`. It is given the letter and shows `#`. That is xterm's own mode and not the paste.
- **A copy in xterm** reaches the desktop: pasted into Notepad it is the same text, with its `é`. xterm was started with `selectToClipboard` for this,
  since a highlight alone never goes to the desktop.
- **Left as it is:** text that the session holds already when Xwayland starts is still offered as `STRING` too, whatever its letters
  (`src/session/x11.rs`, where the window manager starts). The first X11 app meets that, and the apps above ask for `UTF8_STRING` first.
- **Tests:** three in `tests/x11.rs`, whose play X server can now ask for a selection. Two hold which types are offered for `ăâ` and for text up to `ÿ`. One pastes
  twice into the same window, and without the smithay change its second paste is refused. The tests there from before pass unchanged. The host's
  `cargo test --locked` exits 0.
- `PROTOCOL.md` says when `STRING` is left out.
