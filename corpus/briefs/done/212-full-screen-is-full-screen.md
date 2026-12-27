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

## Outcome (2026-12-27)

Built as decided. Ready for deploy (`server`). `fullScreen` is a state of its own on the window, so the place, the size, the half and the maximised
state stay as they are under it and all come back at its end, also after a reload. `configure` carries `fullscreen`, and the host tells the app.

**The acceptance, walked at 1280x800 and 390x844 in light and dark:**

- **The three apps are mpv, Firefox and Mousepad.** Each went full from floating, from a right half and from maximised: the frame is the whole tab,
  with no border, round corner or resize edge, and the taskbar is gone. The app's own key gave back the same place, size and state, 9 of 9 by numbers.
  Firefox hides its tabs, toolbar and title bar, and Mousepad its title bar.
- **Chromium was left out:** its own sandbox is refused in the development container, so it doesn't start there. foot has no full-screen key by default.
- **What one does differently:** Mousepad keeps a switch of its own for F11. After Mod+Enter has ended its full screen, its first F11
  asks to leave and the second makes it full. mpv and Firefox are full at the first press.
- **An X11 app:** xterm went full by Alt+Enter and back, by its own key and by Mod+Enter, to the same place and size.
- **A film and Alt+Tab:** with Notepad over it the taskbar is back, and returning hides it. Workspace 3 has the taskbar, and back on 1 the film is
  full. After a reload too, and `f` then puts the window back.
- **The end-to-end tests:** `tests/full_screen.rs`, 4 cases. `cargo test --locked` exits 0. The full `npm run check` wasn't run by the builder: it
  runs once on the merged main.

**Also seen:**

- **A menu opened low is whole, and off the pointer.** The desktop tells the host a screen that ends above the taskbar, so a menu asked for in the
  last 44 px opens up to 40 px above the pointer (Mousepad and Firefox, by a right click at 790 and 795 of 800). Not mended, since nothing is cut.
- **On a touch-only screen** the film ends above the taskbar: 390x788 of 390x844.
- **The colour behind a window** is the theme's in light and dark: no black edge 60 ms after a light window was maximised.
- **`mpv --fs`** opens full. A Wayland app that asks before its first picture got nothing at first, since the tab didn't know its window yet: the host
  now passes the request right after `toplevel_created`. smithay doesn't read that wish from an X11 app, so `xterm -fullscreen` opens as a window.

**The walk found a fault older than this brief, and it is mended.** Ctrl+3 and Ctrl+1 left the app with Ctrl held, so its own key to leave full screen
did nothing until Ctrl was pressed again. The desktop's shortcut takes the focus while Ctrl is down, and the host dropped the release because no
window had the focus. A release always counts now, and `tests/keyboard.rs` failed before it.

- **Not tried:** the three apps on the code from before (step 1). What Chromium did is in [brief 205's walk](../blocked/205-linux-apps-start-on-wayland.md).
- **More than the brief said:** the taskbar menu's Maximise row reads Restore for a full-screen window and leaves full screen. Without that it would
  change, unseen, the place the window goes back to. A dialog of a full-screen window opens in the middle of the screen.
- **No fixture changed:** `protocol-fixtures/` holds what the host sends, and `configure` goes the other way.
- **Left as a todo:** [a Linux window with our title bar opens 10 px too short](../../todos/a-linux-window-with-our-title-bar-opens-too-short.md).
