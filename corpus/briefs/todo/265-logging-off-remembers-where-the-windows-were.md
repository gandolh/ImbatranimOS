# Brief 265: Logging off remembers where the open windows were

**Depends on:** none. Not beside 264, 210, 211, 212, 214, 216, 217 or 218, which edit the same files.

**Builder:** Sonnet: one store action, one call and its tests.

**Before you start:** run `brief-board guide`.

Filed 2026-12-24 from this repo's open todos, which the owner had read and asked to be built: stored data stays as it
is, and nothing a person sees changes without an approved drawing. The code was read again before filing. Line numbers
are from that day.

## Context

An app's window opens where its last one was closed, but a window that is still open at a log-off leaves nothing
behind. The next one opens at the place from an older close, or in the middle. After this a log-off counts as closing
them.

`endSession` (`apps/core/src/shared/components/power/sessionActions.ts:20-25`) empties the window list with `setState`
and clears the layout. Only `closeWindow` calls `rememberPlace` (`apps/core/src/shared/store/windowStore.ts:633`,
called at `:722`), so no place is written. Read in the code by the builder of brief 213 and again for this draft, not
run.

## Decisions

All settled. None is open.

- **A new action of the window store remembers every open window** with the `rememberPlace` it has already.
  `endSession` calls it before it empties the list, so it runs only after every question about unsaved text was
  answered.
- **In stacking order, the front window last.** Places are kept per app and the last one written wins, so of two
  Notepad windows the one in front decides.
- **A phone and a touch-only screen write nothing,** as at a close: `rememberPlace` has that rule.
- **Stored data stays as it is.** Records of apps with no open window are not touched, and the form of a record
  doesn't change.
- **`closeWindow` isn't used for it,** because it would ask the guards again and run each app's close.
- **No drawing:** a window opening where its last one was is what a close does already.

## Files you OWN

- `apps/core/src/shared/store/windowStore.ts`, `apps/core/src/shared/store/windowStore.test.ts`
- `apps/core/src/shared/components/power/sessionActions.ts`,
  `apps/core/src/shared/components/power/sessionActions.test.tsx`

## Files you must NOT touch

- `apps/core/src/shared/store/windowPlaces.ts`, `apps/core/src/modules/auth/`

## What to do

1. Show it first: a test that moves a Notepad window, logs off and opens Notepad again. It opens in the middle today.
2. Add the action and the call. Tests: two windows of one app, a maximised one, a snapped one, a Linux window (place
   only), a phone.
3. A "Cancel" at the question writes nothing.

## Acceptance

- The tests that `apps/core/src/shared/components/power/sessionActions.test.tsx` has today pass unchanged.
- In a real browser: move Files to a corner, log off, sign in, open Files. It is in that corner, and the stored record
  of an app that was not open is the same text as before.
- `npm run check` exits 0.
