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

- **Use `numberedName`,** so the file comes back as `photo (2).png`. The function moves to a small file of its own. The
  Trash shouldn't load the whole archive service for one name.
- **Nothing is ever overwritten**, as today.

## Files you OWN

- `apps/backend/src/modules/files/trash.service.ts` and its spec, `numberedName` and its importers

## Files you must NOT touch

- `uniqueName`, which follows the Trash's own standard

## What to do

1. Test `photo.png`, `.bashrc`, a folder, and a name that is taken twice.
2. Build the name with the function.

## Acceptance

- They come back as `photo (2).png`, `.bashrc (2)`, `folder (2)` and `photo (3).png`.
- `npm run check` exits 0. Deploy step: the owner's.

## Outcome (2026-12-23)

Built in the commit ending `(brief 184)`, ready for deploy.

- **The name** comes from `numberedName`, now in `files/numbered-name.ts`: `photo (2).png`, `.bashrc (2)`, `folder (2)`.
  `archive.tar.gz` comes back as `archive.tar (2).gz`, as a copy in Files is numbered, and a folder with a dot in its
  name is numbered the same way (`v1 (2).2`).
- **Two restores at once** had the gap two deletes had. Restore now claims the place with an empty file or folder, then
  moves over it. Asked twice for one entry, it restores once and answers "No such trash entry" to the other.

**Checks:** seven new cases failed before the change.

**Owner step:** from the vps-deploy checkout, `node cli.ts imbatranim-os all`.
