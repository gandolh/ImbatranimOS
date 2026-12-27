# Brief 315: A snapped window that is maximised keeps its own size

**Depends on:** none. 316 and 318 change the same file: one after the other.

**Builder:** Sonnet: one function and its tests, the mirror of brief 264.

**Before you start:** run `brief-board guide`.

Filed 2026-12-27 from this repo's open todos, which the owner had read and asked to be built: stored data stays as it
is, and nothing a person sees changes without an approved drawing. The code was read again before filing. Line numbers
are from that day.

## Context

Snap a window to a half, maximise it, then restore it: it floats at the size of the half. Its own size is gone, and
the app's next window opens as large as that half too. Brief 264 mended the other direction, a maximised window that
is snapped.

Read in the code by the builder of brief 264, and again for this brief. `maximizeWindow` keeps the place the window
has at that moment (`apps/core/src/shared/store/windowStore.ts:1064-1067`). For a snapped window that is its half,
while its own place waits in `preSnapStates`. `restoreWindow` (`:1078`) gives the kept one back, and `rememberPlace`
(`:787-792`) passes it on to the app's next window.

## Decisions

All settled. None is open.

- **`maximizeWindow` takes the place from `preSnapStates` when the window is snapped,** and that entry leaves its own
  list at that moment, as brief 264 does the other way round.
- **Restoring still gives a floating window and not the half.** Only its size and place were wrong.
- **After a reload the half is all that is known,** because the tab keeps no place from before a snap. Then the half
  is kept, as today.
- **Stored data stays as it is:** a place that is already remembered for an app isn't changed until that app's next
  close.

## Files you OWN

- `apps/core/src/shared/store/windowStore.ts` (`maximizeWindow`), `apps/core/src/shared/store/windowStore.test.ts`

## Files you must NOT touch

- `apps/core/src/shared/components/window/`, `apps/core/src/shared/store/windowPlaces.ts`

## What to do

1. Tests first: snapped, maximised and restored; snapped, maximised, snapped again and let go; snapped, maximised and
   closed, then the app's next window restored; the same after a reload.
2. The change.

## Acceptance

- By hand in the desktop, on a throwaway home: Notepad at 640 by 650, snapped to the left by the keyboard, maximised
  by its button, restored. It stands where it was, at 640 by 650.
- The tests of briefs 264 and 212 in `windowStore.test.ts` pass unchanged.
- The stored places of three made-up apps are the same text before and after.
- `npm run check` exits 0. Deploy step: `server`, the owner's.

## Outcome (2026-12-27)

Built as written. A snapped window that is maximised goes back to the place and size it had before the snap, and the next
window of its app opens there too. Ready for deploy (`server`).

- **Where it is.** `maximizeWindow` in `apps/core/src/shared/store/windowStore.ts` alone. The place in `preSnapStates` goes
  into the record from before maximising and leaves its own list at that moment. Without one, after a reload, the half is
  kept as before.
- **Tests first:** three failed on the old code, each with the half (800 by 956) in place of the window's own 960 by 700:
  maximised and restored; maximised, snapped again and let go; maximised and closed, then the app's next window restored.
  The fourth, a reload in between, passed before and after: the half is all that is known then. The tests of briefs 212 and
  264 pass unchanged.
- **Not run by this build:** the walk with Notepad in a browser, and the full `npm run check`. Six briefs were built in one
  go (315, 316, 318, 322, 314 and 323), and both run once, after their merge.
