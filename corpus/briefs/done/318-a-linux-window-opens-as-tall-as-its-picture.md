# Brief 318: A Linux window with our title bar opens as tall as its picture

**Depends on:** none. 315 and 316 change the same file: one after the other.

**Builder:** Sonnet: one number that two places read.

**Before you start:** run `brief-board guide`.

Filed 2026-12-27 from this repo's open todos, which the owner had read and asked to be built: stored data stays as it
is, and nothing a person sees changes without an approved drawing. The code was read again before filing. Line numbers
are from that day.

## Context

A Linux app that lets the desktop draw its title bar opens in a window that is 10 px too low in the Apricot look. mpv
shows 350 of the 360 rows of a film, and a terminal is told a smaller height than the one it asked for. The size of
our title bar is written in two places, and one of them only knows the classic look.

Seen by the builder of brief 212, and older than that brief.

- `linuxWindowChrome` adds 32 px, a bar of 30 and a border of 2 (`apps/core/src/modules/linux-windows/kind.ts:20`).
- The bar is 30 px in the classic look, 40 in Apricot and 48 on a touch screen or a phone
  (`apps/core/src/shared/components/window/Window.tsx:410-411`).
- `created` sizes the window with it (`apps/core/src/modules/linux-windows/connection.ts:622`), and so does the
  smallest height at a shared edge (`apps/core/src/shared/components/window/sharedEdge.ts:10`).

## Decisions

All settled. None is open.

- **A function `titleBarHeight()` beside `taskbarHeight()`** (`apps/core/src/shared/store/windowStore.ts:152`) answers
  48, 40 or 30: a phone's width or a touch-only screen first, then the look, which it reads from the root element's
  `data-os-theme`.
- **`linuxWindowChrome` gets the height as an argument.** `kind.ts` stays free of imports, because the window store
  reads it.
- **The title bar itself doesn't change,** and keeps its classes. A test holds them and the function together.
- **A window that is open keeps its size when the look changes,** as today, and so does one that comes back after a
  reload.
- **An app that draws its own title bar isn't touched.**

## Files you OWN

- `apps/core/src/modules/linux-windows/kind.ts`, with `connection.ts` and `connection.test.ts` beside it
- `apps/core/src/shared/store/windowStore.ts`, `apps/core/src/shared/components/window/sharedEdge.ts`
- `apps/core/src/shared/components/window/Window.test.tsx`

## Files you must NOT touch

- `apps/core/src/shared/components/window/Window.tsx`, `apps/core/src/index.css`, `packages/ui/`

## What to do

1. Tests first: the function in each look, on a touch screen and at a phone's width; the heights in the bar's class
   list, read from the rendered bar; the size of a new Linux window in both looks; the smallest height at a shared
   edge.
2. The function and its two readers.

## Acceptance

- In the dev container mpv shows all 360 rows of a film of 640x360, in Apricot and in the classic look. The film has a
  line in its last row, and the report has both captures.
- `foot` started with a window of 80 by 24 says 24 rows in both looks.
- Mousepad and Firefox open at the same size as before.
- `npm run check` exits 0. Deploy step: `server`, the owner's.

## Outcome (2026-12-27)

Built as written. The window of a Linux app that leaves its title bar to the desktop opens with room for the bar that is
drawn: 40 px in Apricot, 30 in Classic, 48 on a phone or a touch-only screen. Ready for deploy (`server`).

- **Where it is.** `titleBarHeight()` is beside `taskbarHeight()` in `apps/core/src/shared/store/windowStore.ts`.
  `linuxWindowChrome` in `kind.ts` takes the height as an argument, from `connection.ts` for a new window and from
  `sharedEdge.ts` for the smallest height at a shared edge. `kind.ts` still imports nothing.
- **The bar and the number are held together** by a test in `Window.test.tsx`: it reads the heights from the class list of
  the rendered bar and compares each with what the function answers in that look, on that screen.
- **Tests first:** four failed on the old code. A window for an 800 by 600 picture was 632 high in Apricot and is 642; the
  line above a Linux window whose own minimum is 300 px stopped at 624 of 956 and stops at 614; and the two tests of the
  function, which wasn't there. The same tests in the classic look passed before and after. An app that draws its own bar
  gets 602 in both.
- **An open window keeps its size when the look changes,** which the same test holds, and one that comes back after a
  reload has its kept size (`placesAfterReload.test.ts`, unchanged).
- **Not run by this build:** mpv with a 640x360 film, `foot` at 80 by 24, Mousepad and Firefox in the dev container, and
  the full `npm run check`. They run once for the six briefs of this batch (315, 316, 318, 322, 314 and 323), after their
  merge. Until then nobody has seen the last row of the film.
