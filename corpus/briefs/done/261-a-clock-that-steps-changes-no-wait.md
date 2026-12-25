# Brief 261: A clock that steps changes no wait and no count

**Depends on:** none. Not beside 202, 203, 221 or 223, which change how frames arrive in the tab.

**Builder:** Sonnet: the same change of clock in two files, with a test for each.

**Before you start:** run `brief-board guide`.

Filed 2026-12-24 from this repo's open todos, which the owner had read and asked to be built: stored data stays as it
is, and nothing a person sees changes without an approved drawing. The code was read again before filing. Line numbers
are from that day.

## Context

Two places measure a length of time with the wall clock, which jumps when the machine corrects it. A jump makes the
tab forget that its video decoder failed, and can stop an app's server while its window is open. Both move to the
monotonic clock.

`fail()` in `apps/core/src/modules/linux-windows/frames.ts:247-253` keeps the failures of the last ten seconds by
`Date.now()`. A step of more than ten seconds between two of them drops the first, so the tab doesn't give VP8 up and
the window stays broken longer. `apps/backend/src/modules/marketplace/marketplace-servers.service.ts` uses
`Date.now()` five times for a length: the lease of a window (`:127`, read in `sweep` at `:160`), the wait for a
server's health (`:257`), the crashes of the last two minutes (`:277`) and the grace before a kill (`:339`). A step of
two minutes forward ends every lease at the next sweep, and the servers of open windows stop. The todo names the first
and the health wait of the second; the rest was read for this draft. Neither was seen to happen to a person.

## Decisions

All settled. None is open.

- **`performance.now()` in both,** because it only goes forward and both runtimes have it. The limits stay the same
  numbers.
- **All five uses in the server file change together.** One file with two clocks would invite the next mistake.
- **`apps/core/src/shared/hooks/idleLock.ts` keeps the wall clock on purpose:** a laptop that slept counts as idle.
- **No other `Date.now()` is touched.** The rest are times that are stored or shown, or limits nobody reported.

## Files you OWN

- `apps/core/src/modules/linux-windows/frames.ts`, `apps/core/src/modules/linux-windows/frames.test.ts`
- `apps/backend/src/modules/marketplace/marketplace-servers.service.ts`,
  `apps/backend/src/modules/marketplace/marketplace-servers.spec.ts`

## Files you must NOT touch

- `apps/core/src/shared/hooks/`, `apps/backend/test/`

## What to do

1. Show each first. In the tab: two failures, the wall clock steps a minute, a third failure, and the tab must give
   VP8 up. In the backend: a lease, the wall clock steps two minutes, a sweep, and the server must still run. Both
   fail today.
2. Change the clock. The one test that hands `sweep` a time ("lets a lease lapse when it is not renewed") hands it one
   of the new clock.

## Acceptance

- The other tests of both files pass unchanged, and `apps/backend/test/marketplace.e2e-spec.ts` too.
- A search for `Date.now` in the two files that are not tests finds nothing.
- `npm run check` exits 0.

## Outcome (2026-12-26)

Built as written, 1.794.0. `performance.now()` in both files; no limit has another number. Ready for deploy (`server`).

- **The tab** keeps its count of the decoder's failures when the wall clock moves.
- **An app's server:** the lease, the sweep, the wait for its health, the crashes of the last two minutes and the grace
  before a kill all go by one clock.
- **Tests first.** In the tab: two failures, the wall clock a minute forward, a third failure, and VP8 is given up. In the
  backend the wall clock jumps three minutes between any two looks at it: a server comes up and a sweep leaves it running;
  one that is told to stop gets its 300 ms to save; one that crashes five times is given up. All four failed on the old
  code, and so did "lets a lease lapse when it is not renewed" once it handed `sweep` a time of the new clock.
- **Each of the five uses** was then put back on the wall clock alone, and each time one of these tests failed.
- The other tests of both files pass unchanged, and so does `marketplace.e2e-spec.ts` (10). A search for `Date.now` in the
  two files finds nothing.

The full `npm run check` runs once for briefs 263, 261, 262, 255 and 256 together; its result is in the outcome of [brief
256](../todo/256-the-docs-path-check-sees-three-more-shapes.md).
