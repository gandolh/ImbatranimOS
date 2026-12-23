# Brief 212: Full screen is full screen

**Depends on:** 208, which has to know that a full-screen window covers the others. Not beside 202, 203, 206, 209, 210 or
211, which change the same host files, nor beside 213 or 214, which change the same window files.

**Builder:** Opus: the host, the protocol and the desktop's frame.

**Before you start:** run `brief-board guide`.

Filed 2026-12-23 from [the Hyprland research](../../wiki/research-hyprland.md), after the owner asked for its briefs.
Calls marked (planner) are Claude's. Line numbers are from that day.

## Context

When an app asks for full screen, the tab maximises its window (`request()`, `connection.ts:545`). The title bar and the
taskbar stay. The app is never told that it got what it asked for: the host sends it `Maximized` and no more
(`session.rs:1302`), so a player may keep its own controls on the screen, or ask again. Leaving full screen then restores
a window that was maximised before to its small size, because the two states share one memory.

What Firefox, mpv and Chromium do today with that answer wasn't tried. The first step tries it.

## Decisions

All settled. None is open.

- **Full screen is a state of its own,** `fullScreen` on the window. It never touches the window's place, size, snapping or
  maximised state, so leaving it puts everything back.
- **It fills the browser tab, and not the browser's own full screen** (planner). There the browser takes Esc for itself and
  shows its own message, so a player would lose its key. The desktop menu's "Full screen" row does that already, and the
  two work together.
- **Drawn over the whole tab:** no title bar, border, round corners or resize handles.
- **The taskbar hides while the top window on this workspace is full screen,** and is back as soon as another one is on top.
  On a touch-only screen it stays, and the window ends above it (planner): there is no key to leave with there.
- **The app is told.** `configure` gains `fullscreen`, false when missing. The host sets xdg-shell's `Fullscreen` state,
  and `set_fullscreen` for X11.
- **Three ways out:** the app's own key or button; Mod+Enter and snap-down on the desktop, which tell the app; and closing
  it. Alt+Tab and the workspace keys work as always, and the window is still full screen when the owner comes back.
- **Only the app asks.** The desktop gets no "Full screen" row for a window.
- **The surface behind a Linux window takes the theme's surface colour** in place of `bg-black`
  (`LinuxWindowBody.tsx:224`), so enlarging a light window no longer flashes a black edge.
- **Left out:** Hyprland's "full screen inside its window".

## Files you OWN

- `apps/wayland-host/src/`: `session.rs`, `protocol.rs`, `main.rs`, `session/x11.rs`; `PROTOCOL.md`;
  `protocol-fixtures/`; an end-to-end test in `tests/`
- `apps/backend/src/modules/wayland/`: `wayland.protocol.ts`, and `wayland-input.ts`, which builds `configure` field by
  field and would drop the new one; their specs
- `apps/core/src/modules/linux-windows/`; `windowStore.ts`; `Window.tsx`; `Taskbar.tsx`; `useWindowHotkeys.ts`
- `corpus/wiki/status-linux-apps-layer.md`, `corpus/wiki/decisions-linux-apps-built.md`, `corpus/log.md`

## Files you must NOT touch

- `vendor/smithay/`. The browser's full screen in `fullScreen.ts` and its keyboard lock.

## What to do

1. Try the three apps as they are today and write down what each does, with pictures kept outside the repo.
2. The protocol in one commit, its four places together: `fullscreen` on `configure`.
3. The host, for both kinds of window. A full-screen size isn't held to the app's maximum.
4. The store and the frame, tests first: from floating, snapped and maximised and back; a reload; another window on top;
   two full-screen windows; the phone.
5. The taskbar, the ways out, the background colour, and `covered.ts`.

## Acceptance

- The three apps of step 1 again: each fills the tab, shows its full-screen face, and leaves by its own key to exactly the
  place and size it had. Name anything one of them still does differently.
- The end-to-end test: the client is told `fullscreen`, and told when it ends.
- With a film full screen, Alt+Tab to another window brings the taskbar back, and returning hides it.
- The host's `cargo test --locked` and `npm run check` exit 0. Deploy step: `server`, the owner's.
