# Brief 184: A restored file keeps its extension

**Depends on:** none.

**Builder:** Sonnet: one name.

**Before you start:** run `brief-board guide`.

Filed 2026-12-22 by an improvements sweep over the estate's repos. The code was read again before filing. Line numbers
are from that day.

## Context

A file restored from the Trash next to a newer one with the same name gets a number, and still opens in its app.

`apps/backend/src/modules/files/trash.service.ts:214-224` puts the number after the whole name:
`photo.png-restored-1`. The file has lost its extension, so a double click no longer opens it as a picture.
`numberedName` in `apps/backend/src/modules/archive/archive.service.ts:110` already gives `photo (2).png`, the way
Files names a copy.

## Decisions

All settled. None is open.

- **Use `numberedName`,** so the file comes back as `photo (2).png`. Move the function to a shared file if the import
  would make a cycle.
- **Nothing is ever overwritten**, as today.

## Files you OWN

- `apps/backend/src/modules/files/trash.service.ts` and its spec; `numberedName`'s file if it moves

## Files you must NOT touch

- `uniqueName`, which follows the Trash's own standard

## What to do

1. Test `photo.png`, `.bashrc`, a folder, and a name that is taken twice.
2. Build the name with the function.

## Acceptance

- They come back as `photo (2).png`, `.bashrc (2)`, `folder (2)` and `photo (3).png`.
- `npm run check` exits 0. Deploy step: the owner's.
