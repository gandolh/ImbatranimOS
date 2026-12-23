# Brief 208: A covered Linux window goes quiet

**Depends on:** nothing. Not beside 206, which also changes `connection.ts`, nor beside 210 to 214, which change the
same window files.

**Builder:** Opus: small, but it must not make the idle cover come sooner.

**Before you start:** run `brief-board guide`.

Filed 2026-12-23 from [the Hyprland research](../../wiki/research-hyprland.md), after the owner asked for its briefs.
Calls marked (planner) are Claude's. Line numbers are from that day.

## Context

The tab tells the host which Linux windows are shown, and the host stops drawing and sending the others. "Shown" today
means not minimised and on this workspace (`syncShown()`, `apps/core/src/modules/linux-windows/connection.ts:363`). A
window that lies entirely behind another one still counts, so a film behind a maximised window is encoded, sent and
painted for nobody. On a phone or a touch-only screen every window is maximised, so every window but one is covered.
Hyprland skips a window that nothing of can be seen.

One thing leans on those frames. A Linux window that draws holds the idle cover off (`linuxWindowsDrawing()`,
`linuxWindowsStore.ts:160`), and the cover freezes the session's Linux apps. If a covered window simply went quiet, a
long build in a covered terminal would be frozen earlier than today.

## Decisions

All settled. None is open.

- **Covered means nothing of it can be seen** (planner): take its rectangle, subtract every visible window above it on
  this workspace, and see whether anything is left. Two snapped halves cover together what neither covers alone. A
  floating window has round corners, so it covers its rectangle less the corner radius on each side.
- **Any window can cover,** ours or a Linux one: the window frame has an opaque background.
- **Hide late, show at once** (planner). A window goes quiet after 500 ms of being covered, and comes back in the same
  update that uncovers it. The message is today's `toplevel_visible`, and the host already sends the whole window when
  it is shown again, so the protocol doesn't change.
- **Never covered:** a window with an open menu or other popup, because popups are drawn above every window.
- **A window being dragged covers nothing until it is dropped** (planner). The frame moves by a CSS `translate` and the
  store learns the place only at the drop, so what is under it can already be seen.
- **The idle cover doesn't come sooner than today** (planner). Remember whether a window was drawing when it went quiet.
  When the idle check asks, such a window answers "drawing", and is shown for 3 s so that the next check has a fresh
  answer.
- **Left out:** the `suspended` state of xdg-shell and a slower tick for covered windows. Quiet is enough.

## Files you OWN

- A new `apps/core/src/modules/linux-windows/covered.ts` with its test: rectangles in, the covered ids out, no DOM
- `connection.ts`, `linuxWindowsStore.ts` and `apps/core/src/shared/components/window/Window.tsx` (one signal: this
  window is being dragged)
- `corpus/wiki/status-linux-apps-layer.md`, `corpus/log.md`

## Files you must NOT touch

- The host, `PROTOCOL.md` and the backend. `useIdleLock.ts` and `idleLock.ts`: the answer changes in
  `linuxWindowsDrawing()`.

## What to do

1. Write `covered.ts`, tests first: one window over another, two halves together, a gap of one pixel, a floating cover
   with its corners, a minimised window above, another workspace, a popup open, a window being dragged.
2. Use it in `syncShown()`, with the 500 ms wait on the way out only. A resync and a reconnect start from "shown".
3. Keep the memory of a covered window that was drawing, and the 3 s look when the idle check asks.
4. Try it with a film in mpv and a maximised Files window over it.

## Acceptance

- With mpv playing behind a maximised window the host sends no frame for it for 20 s, and its CPU falls to what it is
  with mpv minimised. Quote both numbers.
- Un-covering it shows a moving picture within 200 ms, also when the cover is dragged away and not dropped yet.
- With the idle cover at its shortest setting, a covered terminal that prints a line every second holds the cover off as
  it does today, and a covered terminal at rest doesn't.
- `npm run check` exits 0. Deploy step: `server`, the owner's.
