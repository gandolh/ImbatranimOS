# Brief 185: A file named with a dash can be compressed

**Depends on:** none.

**Builder:** Sonnet: one argument.

**Before you start:** run `brief-board guide`.

Filed 2026-12-22 by an improvements sweep over the estate's repos. The code was read again before filing. Line numbers
are from that day.

## Context

A file may be called `-notes.txt`, and the backend can put it into a `.tar.gz` like any other. No screen asks for one
today: Files always makes a zip (`apps/add-ons/file-manager/src/FileManager.tsx:643`), so this is about the route only.

`apps/backend/src/modules/archive/archive.service.ts:1218` gives the names to `tar` right after its options, so a name
that starts with a dash is read as one. Run on 2026-12-22 with GNU tar: exit 2 without `--` and a good archive with
it. Some option names make GNU tar run a command, so a downloaded file with such a name would be more than a failure.
Extracting already passes `--` (`:696`).

## Decisions

All settled. None is open.

- **`"--"` before the names.** Names inside the archive don't change.
- **Every other program that gets a file name from a person is checked** in this module for the same gap.

## Files you OWN

- `apps/backend/src/modules/archive/archive.service.ts` and its spec

## Files you must NOT touch

- The extraction

## What to do

1. Test with `-notes.txt` and `--checkpoint=1`, on GNU tar and on the image's busybox tar.
2. Add the argument.

## Acceptance

- Both files are in the archive under their own names, and extracting gives them back.
- `npm run check` exits 0. Deploy step: the owner's.
