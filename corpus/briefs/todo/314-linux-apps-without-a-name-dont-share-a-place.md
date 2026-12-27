# Brief 314: A Linux app that gives no name doesn't open where another one was

**Depends on:** none.

**Builder:** Sonnet: one condition and its tests.

**Before you start:** run `brief-board guide`.

Filed 2026-12-27 from this repo's open todos, which the owner had read and asked to be built: stored data stays as it
is, and nothing a person sees changes without an approved drawing. The code was read again before filing. Line numbers
are from that day.

## Context

A window opens where the last window of its app was closed. A Linux app that tells the desktop no name of its own
shares that memory with every other nameless app, so it can open where a different program was. Nobody has seen it:
few apps leave their name out.

Read in the code by the builder of brief 213, and again for this brief. Not run. `created` gives such a window the id
`linux:app` (`apps/core/src/modules/linux-windows/connection.ts:630`). `rememberPlace` keeps the place under that id
(`apps/core/src/shared/store/windowStore.ts:787-792`), and `openWindow` reads it back (`:858`).

## Decisions

All settled. None is open.

- **No place is kept for a nameless app, and none is read.** It opens in the middle of the desktop, as an app does the
  first time. A place that belongs to an unknown program is worse than none.
- **The id stays `linux:app`.** The taskbar, the notifications and the saved layout read it.
- **The rule stands in one place,** `windowPlaces.ts`, and the id is a constant in
  `apps/core/src/modules/linux-windows/kind.ts` that `connection.ts` uses too.
- **A reload still brings such a window back to its own place.** That comes from the layout and not from this memory.
- **Stored data stays as it is:** a place that is already kept under that id stays in the browser's storage and isn't
  read.

## Files you OWN

- `apps/core/src/shared/store/windowPlaces.ts`, `apps/core/src/shared/store/windowPlaces.test.ts`
- `apps/core/src/modules/linux-windows/kind.ts`, with `connection.ts` and `connection.test.ts` beside it

## Files you must NOT touch

- `apps/wayland-host/`, `apps/core/src/modules/linux-windows/launches.ts`

## What to do

1. The test that shows it: two windows with an empty `app_id`. The first is moved and closed, and the second should
   open in the middle. See it open where the first one was. If it doesn't, stop and write why.
2. The rule, and a test that a named app still opens where it was closed.

## Acceptance

- `apps/core/src/modules/linux-windows/placesAfterReload.test.ts` passes unchanged.
- In a browser: Mousepad, moved and closed, opens where it was. The stored places of three made-up apps, and one under
  `linux:app`, are the same text before and after.
- `npm run check` exits 0. Deploy step: `server`, the owner's.
