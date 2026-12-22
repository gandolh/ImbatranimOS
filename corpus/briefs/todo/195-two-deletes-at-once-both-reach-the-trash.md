# Brief 195: Two deletes at once both reach the Trash

**Depends on:** none. Brief 184 changes another function in the same file, so don't build them at the same time.

**Builder:** Sonnet: one function and its specs.

**Before you start:** run `brief-board guide`.

Filed 2026-12-22 by the second, deeper improvements sweep over the estate's repos. The code was read again before
filing. Line numbers are from that day.

## Context

Deleting files with the same name at the same moment loses one of them for good, though both deletes answer that they
worked. Selecting several files and pressing Delete is enough.

`apps/backend/src/modules/files/trash.service.ts:95-108` looks for a free name in the Trash, then `:134-137` writes
the record and moves the file there. Two requests can find the same free name, and the second move replaces the first
file. File Manager sends six deletes at a time (`BATCH_AT_ONCE` in
`apps/add-ons/file-manager/src/queries/filesQueries.ts:152`) and the desktop sends them all together
(`apps/core/src/shared/components/desktop/desktopActions.ts:66-69`).

Measured twice on 2026-12-22 on a running copy:

- `index.html` deleted in two folders at once: a file was lost in 38 of 40 rounds.
- `photo.jpg` and `photo-1.jpg` selected together, with an older `photo.jpg` already in the Trash: lost in 38 to 40 of
  40 rounds.

## Decisions

All settled. None is open.

- **The record claims the name.** Write `<id>.trashinfo` with the exclusive flag (`wx`). If it exists, take the next
  number. That is the order the freedesktop Trash specification asks for.
- **A name is also taken when `files/` holds it without a record**, as today.
- **If the move fails, the claimed record goes**, as today.
- **The numbering stays**, and so do both clients.

## Files you OWN

- `trash` and `uniqueName` in `apps/backend/src/modules/files/trash.service.ts`, `trash.service.spec.ts`

## Files you must NOT touch

- `restore` (brief 184), File Manager and the desktop

## What to do

1. Write a spec that trashes ten files called `a.txt` from ten folders with `Promise.all` and expects ten entries with
   ten different contents. See it fail.
2. Write the second case above as a spec.
3. Claim the name with the record.

## Acceptance

- Both specs pass 20 times in a row.
- The existing spec for a taken name passes unchanged.
- `npm run check` exits 0. Deploy step: `all`, the owner's.
