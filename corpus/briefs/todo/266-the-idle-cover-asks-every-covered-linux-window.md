# Brief 266: The idle cover asks every covered Linux window before it comes

**Depends on:** none. Not beside 206, 210, 211, 212, 221, 223 or 226, which edit the same connection file.

**Builder:** Opus: a check that decides at once learns to wait, and a wrong answer freezes someone's running build.

**Before you start:** run `brief-board guide`.

Filed 2026-12-24 from this repo's open todos, which the owner had read and asked to be built: stored data stays as it
is, and nothing a person sees changes without an approved drawing. The code was read again before filing. Line numbers
are from that day.

## Context

The idle cover can come while a covered terminal is still printing, and the cover freezes the session's apps. That
happens when the terminal was at rest at the moment another window covered it. After this the idle check looks at
every covered Linux window for four seconds before it decides.

Since brief 208 the host stops sending a Linux window nobody can see, so the tab only remembers whether the window
drew in the three seconds before it was covered. `cover()` keeps that
(`apps/core/src/modules/linux-windows/connection.ts:465`) and `askCovered()` skips every window whose `drawing` is
false (`apps/core/src/modules/linux-windows/connection.ts:520-528`). A build that starts printing after a long wait is
never looked at again. The idle check can't wait for a look today: `fire()` in
`apps/core/src/shared/hooks/idleLock.ts:54-70` locks or re-arms at once, and
`apps/core/src/shared/hooks/useIdleLock.ts:28` gives it one yes or no. Named by the builder of brief 208 and written
as "The limit" in `corpus/wiki/status-linux-apps-layer.md`. Read in the code, not run.

The same memory costs the other way too: a covered terminal that stopped printing holds the cover off for one whole
period more than a visible one (seen by the builder of brief 208: 600 s in place of 300 s).

## Decisions

All settled. None is open.

- **Look first, then decide.** At the deadline the check asks as today whether media plays or a visible Linux window
  draws. If not, and at least one Linux window is quiet, it shows all quiet windows for 4 s and asks again. If
  something drew, a new period starts; if not, the cover comes.
- **One rule for every covered window, and the memory goes.** The remembered `drawing`, the per-window look and the
  look with any frame size are removed, because the memory is what caused the gap. A window that comes back covered
  from another workspace stays hidden and is asked at the next deadline like the rest.
- **A frame counts as it does today:** 64 by 64 pixels or more, in the last 3 s. After a look of 4 s that already
  leaves out the first second, in which the host sends the window whole and the app draws what it held back. So a
  blinking cursor doesn't hold the cover off.
- **No covered Linux window, no wait.** The cover then comes at the same second as today. With one, it comes 4 s later
  at most, which nobody sees, because nobody is at the desktop.
- **Someone who moves during the look stops it:** the deadline is worked out again from the last activity, as `fire()`
  does today.
- **No look in a hidden tab, on the return to a tab, or while the cover is up already.** A hidden tab gets no frames
  from any window, and frozen apps draw nothing. There the check decides at once, as it does for a visible window.
- **The controller stays free of the DOM and keeps the wall clock,** so a laptop that slept counts as idle.

## Files you OWN

- `apps/core/src/shared/hooks/idleLock.ts`, `apps/core/src/shared/hooks/idleLock.test.ts`,
  `apps/core/src/shared/hooks/useIdleLock.ts`
- `apps/core/src/modules/linux-windows/connection.ts`, `apps/core/src/modules/linux-windows/linuxWindowsStore.ts`,
  `apps/core/src/modules/linux-windows/connection.covered.test.ts`
- `corpus/wiki/status-linux-apps-layer.md` (it has room)

## Files you must NOT touch

- `apps/wayland-host/`, `apps/core/src/modules/linux-windows/covered.ts`,
  `apps/core/src/modules/linux-windows/sound.ts`

## What to do

1. Write the failing test first, among the covered-window tests: a terminal at rest is covered, starts printing two
   minutes later, and the cover must not come at five minutes.
2. Teach the controller a second, optional question: "start a look and say how long to wait, or say there is nothing
   to look at". Its tests: a look that finds drawing, one that finds none, activity during it, `checkNow`, `dispose`.
3. Make the look one timer over all quiet windows. A window uncovered during a look leaves it, and is not hidden at
   its end.
4. Change the tests that hold the memory (the ones named "at the second check after it stops", "held off for one
   check", "nobody looks at it", "looks at a covered window when its workspace comes back") to the new rule, one by
   one, and say in the commit which and why.
5. Replace "The limit" on the status page with what is true now.

## Acceptance

- The nine tests that `apps/core/src/shared/hooks/idleLock.test.ts` has today pass unchanged.
- In the dev container, with the cover at five minutes: a covered terminal that ran `sleep 200` and then prints a line
  every second is not covered after eleven minutes, and one that stays at rest is covered between 300 and 306 s.
- In the same walk, a covered terminal that stopped printing after 100 s is covered at the first check, not the
  second.
- `npm run check` exits 0.
