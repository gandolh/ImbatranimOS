# Brief 313: An X11 app that starts full screen is full screen

**Depends on:** none. Not beside 206, 221 or 223, which change the same host files.

**Builder:** Opus: a third change to the vendored window manager.

**Before you start:** run `brief-board guide`.

Filed 2026-12-27 from this repo's open todos, which the owner had read and asked to be built: stored data stays as it
is, and nothing a person sees changes without an approved drawing. The code was read again before filing. Line numbers
are from that day.

## Context

LTris2 asks for the whole screen as it starts and gets a window of one pixel, in which nothing can be seen or pressed.
An X11 app that asks before its window shows isn't heard. A Wayland app that does the same gets its full screen since
brief 212.

Seen by the builder of brief 205 (a window of 1 by 1) and of brief 212 (`xterm -fullscreen` opens as a window).

- An X11 app can say it before its window shows, by setting the property `_NET_WM_STATE`. The vendored smithay never
  reads that property: `update_properties` skips it on purpose
  (`apps/wayland-host/vendor/smithay/src/xwayland/xwm/surface.rs:632`).
- An app can also say it by a message right after it shows its window. Then `fullscreen_request` in
  `apps/wayland-host/src/session/x11.rs` finds no window yet, or passes the request on for one the tab doesn't know,
  and the tab drops it.
- For Wayland apps the host keeps the wish in `starts_full_screen` (`ask_full_screen`,
  `apps/wayland-host/src/session.rs:1007`) and passes it on right after `toplevel_created` (`:1082`).
- Why the window is so small, from memory of SDL and not checked: a game that wants the whole screen creates its
  window with no size, and SDL makes that one pixel.

## Decisions

All settled. None is open.

- **The wish goes the way a Wayland app's goes:** into `starts_full_screen`, and out right after the window is
  announced.
- **The vendored smithay reads `_NET_WM_STATE` once, when the app asks to show its window,** and keeps the full-screen
  state it finds. From then on the window manager owns the property, as today. It is the third entry in
  `apps/wayland-host/vendor/README.md`, with its reason and what to look for in a newer smithay.
- **A message that comes before the window is announced is kept too,** by the same rule as `ask_full_screen`.
- **Only full screen is read.** An app that starts maximised opens as it does today: the desktop decides where a
  window opens.
- **An app that leaves full screen** goes back to the size it asked for, held to the desktop's smallest window as
  today.

## Files you OWN

- `apps/wayland-host/src/session/x11.rs`, `apps/wayland-host/src/session.rs`
- `apps/wayland-host/vendor/smithay/src/xwayland/xwm/surface.rs` and `mod.rs` beside it,
  `apps/wayland-host/vendor/README.md`
- `apps/wayland-host/PROTOCOL.md` (`:183-186`), `corpus/wiki/status-linux-apps-layer.md` (the line on an app that
  starts full screen)

## Files you must NOT touch

- `apps/core/`, `apps/backend/`

## What to do

1. Find out which of the two ways LTris2 and `xterm -fullscreen` use, with `xprop` and `xtrace` from Nix in the dev
   container.
2. A unit test for the kept wish, on a session with no X server: asked before the window is announced, asked and taken
   back, asked after.
3. The change, then the walk. SDL's games end at their start until 309 is built: use `SDL_AUDIO_DRIVER=dummy` for this
   walk if it isn't.

## Acceptance

- In the dev container `xterm -fullscreen` and LTris2 open over the whole tab. Leaving full screen in xterm gives a
  window with xterm's own size. The report has captures.
- xterm without the option, and Emacs, open as before, at the same place and size.
- `apps/wayland-host/tests/full_screen.rs` passes unchanged.
- The host's `cargo test --locked` and `npm run check` exit 0. Deploy step: `server`, the owner's.
