# Brief 267: A Linux window that opens out of sight is quiet from its first moment

**Depends on:** none. Not beside 266, 206, 210, 211, 212, 221, 223 or 226, which edit the same connection file.

**Builder:** Sonnet: one call and two tests.

**Before you start:** run `brief-board guide`.

Filed 2026-12-24 from this repo's open todos, which the owner had read and asked to be built: stored data stays as it
is, and nothing a person sees changes without an approved drawing. The code was read again before filing. Line numbers
are from that day.

## Context

A Linux window that comes back on another workspace is drawn and sent by the host until something else in the desktop
moves, although nobody can see it. This tells the host at once. A test also ties the corner a floating window leaves
open to the themes' own value.

`created()` in `apps/core/src/modules/linux-windows/connection.ts:636` opens the window, gives it its old place and
adds it to the list of Linux windows. The window store tells `syncShown()` about the first two, but the toplevel isn't
in the list yet then, and nothing calls it after the `add`. Named by the builder of brief 208, read in the code, not
measured. The todo also names a window that comes back minimised: that can't happen, because `adoptLinuxWindow`
(`apps/core/src/shared/store/windowStore.ts:1132`) doesn't bring the minimised state back.

`WINDOW_CORNER_PX` is 12 (`apps/core/src/modules/linux-windows/connection.ts:55`), and `--k-radius-window` is `12px`
in one theme and `0px` in the other (`apps/core/src/index.css:278` and `apps/core/src/index.css:288`). Nothing fails
when a theme gets a larger corner, and a window behind it would then go quiet with a few of its pixels in sight.

## Decisions

All settled. None is open.

- **`created()` calls `syncShown()` after the `add`.** It is the one function that knows all the rules, and it sends
  nothing for a window that can be seen.
- **The number stays in the code and a test holds it to the stylesheet.** Reading the style at run time would cost a
  layout at every window move. The constant moves to `apps/core/src/modules/linux-windows/covered.ts`, beside the
  function that uses it, and is exported so the test can read it without a connection.
- **The test takes the largest `--k-radius-window` in the stylesheet** and expects the constant to be the same.

## Files you OWN

- `apps/core/src/modules/linux-windows/connection.ts`,
  `apps/core/src/modules/linux-windows/connection.covered.test.ts`
- `apps/core/src/modules/linux-windows/covered.ts`, `apps/core/src/modules/linux-windows/covered.test.ts`

## Files you must NOT touch

- `apps/core/src/index.css`, `apps/core/src/shared/store/windowStore.ts`, `apps/wayland-host/`

## What to do

1. Show it first: a session taken back with a window on workspace 2 while workspace 1 is open. Expect a
   `toplevel_visible` with `visible: false` for it with no other change of the desktop. It fails today.
2. Add the call. Check that a window that opens in sight still sends no such message.
3. Move the constant and write the test against the stylesheet. Set `12px` to `16px` for a moment and see it fail.

## Acceptance

- The tests that `apps/core/src/modules/linux-windows/connection.covered.test.ts` and
  `apps/core/src/modules/linux-windows/covered.test.ts` have today pass unchanged.
- In the dev container: a Linux window that moves all the time on workspace 2, then a reload with workspace 1 open.
  The stream stats count no frame until workspace 2 is opened.
- `npm run check` exits 0.

## Outcome (2026-12-25)

Built as written, 1.789.0. A Linux window that comes back on a workspace that isn't open is hidden from the host in the moment it
arrives. Ready for deploy (`server`).

- **Where it is.** One call of `syncShown()` at the end of `created()` in `connection.ts`, after the `add`. `WINDOW_CORNER_PX` is
  in `covered.ts` now, exported.
- **Tests first:** the window taken back on workspace 2 with workspace 1 open failed on the old code, with no message at all.
  Beside it, a window that comes back in sight and a new one send none, as before. The corner's test reads every
  `--k-radius-window` in `index.css`; with `12px` set to `16px` for a moment it failed, "expected 12 to be 16". The tests that
  both files had pass unchanged.
- **By hand in the dev container,** on a throwaway home and Nix profile: foot, a small terminal, running `yes`, moved to
  workspace 2, then a reload with workspace 1 open. The frames counted on the connection, which are the ones the stream stats
  count: 2 on their way before the message arrived, then 0 in ten seconds, and 24 in the first three seconds of workspace 2.
  With the one call taken out: 77 in the same ten seconds.

The typecheck, lint and touched tests passed after this change. The full `npm run check` runs once for briefs 264, 265, 252, 267
and 268 together; its result is in the outcome of [brief
268](../todo/268-an-icon-set-is-applied-when-it-arrives.md).
