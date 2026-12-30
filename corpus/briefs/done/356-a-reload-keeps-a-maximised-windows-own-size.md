# Brief 356: A maximised window keeps its own size over a reload

**Depends on:** none

**Builder:** Sonnet: one optional field, written and read in three places, with tests.

**Before you start:** run `brief-board guide`.

Filed 2026-12-29 from the open todos of this project, after each was read again in the code. Line numbers are from
that day.

## Context

A window that is maximised or snapped when the page reloads forgets the size it had before. Restore then gives it a
default size in the middle of the screen. It should go back to its own place, as it does without a reload.

From the todo `a-maximised-window-gets-the-default-size-after-a-reload`.

`persisted()` in `apps/core/src/shared/store/windowStore.ts:296` writes the frame a window has now. The frame from
before lives in two lists, `preMaximizeStates` and `preSnapStates`, and `restoreLayout` empties both (lines 1395 and
1396). `restoreWindow` then falls back to `fallbackFloatingGeometry` (line 762), and `unsnap` leaves the window at the
half's size.

Seen on 2026-12-27 in a walk of the production build: Notepad at 260,98 with 760x560, snapped left, maximised,
reloaded, restored. It came back as 960x567 at 160,94.

By the code a Linux window loses its size more often. `keepLinuxPlaces` (line 336) uses the same `persisted()` at
every dropped connection, and `adoptLinuxWindow` (line 1335) gives the window its place back without the one from
before.

## Decisions

All settled. None is open.

- **One optional field, `floating`, with a position and a size,** in the kept window. It is written only for a window
  that is maximised or snapped and has an entry in one of the two lists. One field is enough, because a window is
  never both.
- **A reload puts it back into the list it belongs to:** `preMaximizeStates` for a maximised window, `preSnapStates`
  for a snapped one. Restore and letting go of a half then work as they do without a reload, with their own fitting to
  the screen.
- **`readWindow` checks it** (`apps/core/src/shared/store/keptWindows.ts:38`) as `isPlace` does. A damaged one is
  dropped, and the window stays.
- **Stored data stays as it is.** An older layout has no such field and behaves as today. An older version of the
  desktop ignores the field.
- **A Linux window gets it too:** kept when the connection drops and at a reload, given back by `adoptLinuxWindow`.
- **Each size of screen has its own.** The desktop can go on in a tab on another screen, and a window then remembers a
  place for each size (`elsewhere`). `ScreenPlace` gets the same optional field, and `onThisScreen` in
  `apps/core/src/shared/lib/desktopCopy.ts:71` takes it from the place it picks. A phone gives a window its own place,
  so there the field is absent and Restore does what it does today.
- **What a closed window leaves for the app's next one gets right by itself.** `rememberPlace` (`windowStore.ts:805`)
  reads the same two lists. Its comment about a reload changes with it.

## Files you OWN

- `apps/core/src/shared/store/windowStore.ts`, `apps/core/src/shared/store/windowStore.test.ts`
- `apps/core/src/shared/store/keptWindows.ts`, `apps/core/src/shared/store/keptWindows.test.ts`
- `apps/core/src/shared/lib/desktopCopy.ts`, `apps/core/src/shared/lib/leftDesktop.test.ts`
- `apps/core/src/modules/linux-windows/placesAfterReload.test.ts`

## Files you must NOT touch

- `apps/core/src/modules/linux-windows/connection.ts`, `apps/core/src/shared/store/windowPlaces.ts`, `apps/backend/`,
  `packages/ui/`

## What to do

1. Write the tests first and see them fail:
   - the steps of the Context, in `windowStore.test.ts`: the window is at 260,98 with 760x560 after Restore
   - only maximised, reloaded, restored
   - snapped, reloaded, let go
   - snapped, reloaded, maximised, restored
   - maximised, two reloads in a row, restored
   - a Linux window that was maximised, the socket drops and comes back, restored
   - the same with a reload in place of the dropped socket
   - maximised on a large screen, on with the desktop on a small one and back on the large one, restored
   - a damaged `floating` in a kept window
2. "keeps its half when a reload lost the place from before it was snapped" (`windowStore.test.ts:215`) says the old
   rule. Make it the test of an older layout: take the field out of the kept text first, and the result stays as it is
   there.
3. Write the field in `persisted`, read it in `readWindow`, put it back in `restoreLayout` and `adoptLinuxWindow`, and
   carry it in `onThisScreen`.

## Acceptance

- All tests of step 1 pass. An older layout gives the same windows as before.
- In the built desktop, the steps of the Context end with Notepad at 260,98 and 760x560. A maximised Linux window that
  was at its own size before gets it back after a reload and Restore.
- `npm run check` exits 0. Deploy step: `server`, the owner's.

## Outcome (2026-12-30)

- A kept window has `floating` while it is maximised or snapped. A reload, a dropped Linux windows connection and a
  desktop taken on by another tab keep it. A damaged one is dropped, also in a place of another screen size.
- Two tests of `windowStore.test.ts` besides the one named in step 2 counted on a reload losing the place ("closed …
  after a reload"). They now strip the field first, as an older layout, and a new one says what a layout with the field
  gives.
- Walked at 1280x800 in Chrome, on the built desktop and backend run natively as an ordinary user, with the Wayland
  host built from this tree. Notepad ended at 260,98 with 760x560 after the steps of the Context. Snapped, reloaded and
  dragged off its half it had 760x560 again. A maximised `foot` window got its own place and size back after a reload
  and Restore, and after its connection was cut and Restore.
- Not checked here: the image and the dev container. After the `server` deploy, run the steps of the Context once.
- Checks run: `npm run check:fast`, the tests under `apps/core/src/shared` and `apps/core/src/modules/linux-windows`
  (1157 tests), Prettier on the changed files, `npm run check:conventions` and `corpus/lint.sh`. The full gate was the
  controller's.
- Deploy step: `server`, the owner's.
