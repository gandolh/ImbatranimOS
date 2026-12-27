# Brief 316: A damaged record in the saved layout costs one window, not all

**Depends on:** none. 322, 315 and 318 change the same file: one after the other.

**Builder:** Sonnet: a check that exists already, used in a second place.

**Before you start:** run `brief-board guide`.

Filed 2026-12-27 from this repo's open todos, which the owner had read and asked to be built: stored data stays as it
is, and nothing a person sees changes without an approved drawing. The code was read again before filing. Line numbers
are from that day.

## Context

After a reload the windows come back from a list the tab keeps. If one entry of the list is damaged, no window comes
back at all. Nobody has seen it happen.

Read in the code by the builder of brief 265, and again for this brief. Not run. `readKeptLayout` takes any list it
finds for a list of windows (`apps/core/src/shared/store/windowStore.ts:347-354`). `restoreLayout` then asks each
entry for its `appId` (`:1341-1343`), and an entry that is `null` or has none throws there. The copy that comes from
the server for the next tab is checked already: `readWindow` skips what names no app and fills in what an older
version didn't write (`apps/core/src/shared/lib/desktopCopy.ts:42-58`).

## Decisions

All settled. None is open.

- **One check for both lists.** `readWindow` moves into a small module beside the window store, and `readKeptLayout`
  and `desktopCopy.ts` both use it.
- **An entry that names no app is skipped,** without a message: there is nothing to say which window it was.
- **A `snapState` that names no region is left out,** so that window floats at its place.
- **What the check takes today it still takes,** with the same defaults, so a good layout comes back as it does now. A
  field that a newer brief added to the kept windows passes through untouched.
- **Stored data stays as it is:** the check reads and writes nothing. The tab writes its list anew with every change
  of the windows, as today, and no entry is guessed back into it.

## Files you OWN

- `apps/core/src/shared/store/windowStore.ts` (`readKeptLayout`), a new module beside it and its tests
- `apps/core/src/shared/lib/desktopCopy.ts` (the import)

## Files you must NOT touch

- `apps/backend/`, `apps/core/src/shared/lib/leftDesktop.ts`

## What to do

1. The test that shows it: a layout of three entries whose middle one is `null`, then one without an `appId`, then one
   with a text for a size. See the first two throw on today's code. If they don't, stop and write why.
2. Move the check and use it.

## Acceptance

- In a browser: open Notepad, Files and Calculator, put `null` in the middle of `imbatranimos:window-layout` in the
  tab's storage, and reload. The windows of the other entries are back at their places.
- The tests in `apps/core/src/shared/store/workspaces.test.ts` that restore an older and a corrupt layout pass
  unchanged, and so does `apps/core/src/shared/lib/leftDesktop.test.ts`.
- `npm run check` exits 0. Deploy step: `server`, the owner's.
