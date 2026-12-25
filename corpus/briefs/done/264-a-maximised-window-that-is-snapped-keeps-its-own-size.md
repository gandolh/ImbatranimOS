# Brief 264: A maximised window that is snapped goes back to its own size

**Depends on:** none. Not beside 210, 211, 212, 214, 217 or 218, which edit the same window store.

**Builder:** Sonnet: one condition and its tests.

**Before you start:** run `brief-board guide`.

Filed 2026-12-24 from this repo's open todos, which the owner had read and asked to be built: stored data stays as it
is, and nothing a person sees changes without an approved drawing. The code was read again before filing. Line numbers
are from that day.

## Context

Snap a maximised window to one half with Ctrl, Alt, Shift and an arrow key, then take it out of the half: it floats at
the size of the whole desktop. Since windows remember their place, the next window of that app opens as large. After
this it goes back to the size it had before it was maximised.

`snapWindow` (`apps/core/src/shared/store/windowStore.ts:982`) saves `win.position` and `win.size` as the place to go
back to. For a maximised window those are the whole desktop. Its real floating place is in `preMaximizeStates`, which
`snapWindow` neither reads nor clears. `nextSnapState` (`apps/core/src/shared/store/windowStore.ts:335`) sends a
maximised window straight to a half, so the arrow keys get there. `rememberPlace`
(`apps/core/src/shared/store/windowStore.ts:633`) then reads the wrong record at the close. Read in the code by the
builder of brief 213 and again for this draft, not run.

## Decisions

All settled. None is open.

- **A maximised window gives its floating place to the snap record:** the one in `preMaximizeStates`, or
  `fallbackFloatingGeometry` when a reload has lost it. Both exist already, and un-maximising uses the same two.
- **Its entry in `preMaximizeStates` goes at that moment,** because the window isn't maximised any more.
- **Stored data stays as it is.** A place that was already remembered as large as the desktop stays in the browser
  until that app's window is closed the next time. Nothing is read through or repaired.
- **No drawing:** every other window that leaves a half already goes back to its floating size.

## Files you OWN

- `apps/core/src/shared/store/windowStore.ts`, `apps/core/src/shared/store/windowStore.test.ts`

## Files you must NOT touch

- `apps/core/src/shared/store/windowPlaces.ts`, `apps/core/src/shared/components/window/Window.tsx`

## What to do

1. Show it first, with three tests: maximised, snapped, un-snapped gives the size from before; the same with no record
   from before; and closed while snapped, the next window opens at that size.
2. Make the change in `snapWindow` alone.
3. Try it by hand once in the desktop with a Notepad window: resize it, maximise it, then Ctrl, Alt, Shift with the
   left arrow and with the right one.

## Acceptance

- The tests that `apps/core/src/shared/store/windowStore.test.ts` has today pass unchanged, "closed snapped: floating
  where un-snapping would have put it" among them.
- In a browser with invented places for three other apps in its storage, their records are the same text before and
  after the walk of step 3.
- `npm run check` exits 0.

## Outcome (2026-12-25)

Built as written, 1.786.0. A maximised window that is snapped floats at its own size once it leaves the half, and the next window
of its app opens at that size. Ready for deploy (`server`).

- **Where it is.** `snapWindow` in `apps/core/src/shared/store/windowStore.ts` alone. The place in `preMaximizeStates` goes
  into the snap record and leaves its own list at that moment; without one, `fallbackFloatingGeometry` answers, as it does
  for un-maximising.
- **Tests first:** three failed on the old code. Maximised, snapped and un-snapped; the same after a reload lost the place
  from before; and closed in the half, then opened again. Then each rule was broken once and seen by a test: the window's own
  size in place of the fallback, and the entry that stays in `preMaximizeStates`. The tests that were there pass unchanged.
- **By hand in the desktop,** on a throwaway home: a Notepad window moved and resized to 640 by 650 at 490, 88, maximised, then
  Ctrl, Alt, Shift and the left arrow, then the right one. It stands at 490, 88 with 640 by 650 again. Maximised, snapped and
  closed in the half, the next Notepad opens there too. The records of three made-up apps in the browser's storage were the
  same text before and after.

The typecheck, lint and touched tests passed after this change. The full `npm run check` runs once for briefs 264, 265, 252, 267
and 268 together; its result is in the outcome of [brief
268](../todo/268-an-icon-set-is-applied-when-it-arrives.md).
