# Brief 246: A zip's names are the same in the list and on the disk

**Depends on:** none.

**Builder:** Sonnet: one function that names an entry, used in two places, with its tests.

**Before you start:** run `brief-board guide`.

Filed 2026-12-24 from this repo's open todos, which the owner had read and asked to be built: stored data stays as it
is, and nothing a person sees changes without an approved drawing. The code was read again before filing. Line numbers
are from that day.

## Context

A file from an older zip can unpack under another name than the one Files shows. `ţ.txt` shows right in the list and
lands as `Å£.txt`, and choosing that file alone fails. Zips from older Windows programs are like this.

A zip entry says with a flag whether its name is UTF-8. Two places read the name, each in its own way:

- The list takes the bytes as UTF-8 whatever the flag says, and puts a replacement sign where that fails
  (`decodeEntryName`, `apps/backend/src/modules/archive/archive.service.ts:146-155`, called at `:409`).
- The unpacking takes UTF-8 only with the flag, else latin1 (`apps/backend/src/modules/archive/zip-reader.ts:78`, used
  at `archive.service.ts:528`).

So three kinds of names differ: UTF-8 bytes without the flag (`Å£.txt`), bytes that aren't UTF-8 (a replacement sign
in the list, a latin1 letter on the disk), and a name with a byte order mark. The sentence "That archive does not
contain an entry named" (`:538`) is what a person reads who chose one of them. Seen by the builder of brief 235 for
the first kind, and shown for all three by a small script on invented names.

`nameRepaired` goes to the browser and is shown nowhere, although the comment over `decodeEntryName` says that the
person is told.

## Decisions

All settled. None is open.

- **One function in `zip-reader.ts` names an entry, and `ZipEntry.name` is what it gives.** The list and the unpacking
  both take that. `zipEntryPath` goes on doing the same for the separators.
- **Bytes that are valid UTF-8 are read as UTF-8, with or without the flag,** and a byte order mark stays a letter of
  the name. This is what the list shows today.
- **All other bytes are read as latin1.** That is what lands on the disk today, so the list changes and the disk
  doesn't. The list's own form can't be used for unpacking: it turns every unknown byte into the same sign, and 128
  different one-letter names became 1 name in the script. Files would be lost over each other.
- **No old code page is guessed.** The comment at `:129-145` settled that: the flag is often wrong, and a wrong guess
  looks like a right name.
- **`nameRepaired` stays in the answer** and is true for a name that isn't UTF-8. Nothing shows it, and this brief
  adds nothing that does. The comment says what is true.
- **Stored data stays as it is.** Files that an earlier unpacking named wrongly keep their names. Every name that is
  refused today for climbing out of the folder is refused.

## Files you OWN

- `apps/backend/src/modules/archive/zip-reader.ts` and `apps/backend/src/modules/archive/zip-reader.spec.ts`
- `apps/backend/src/modules/archive/archive.service.ts` (`decodeEntryName`, `listZip`, `extractZip`)
- `apps/backend/src/modules/archive/testing.ts` (`zipFile` always sets the flag today: give it a way not to, and to
  take a name as bytes)
- `apps/backend/src/modules/archive/archive.brief78.spec.ts`, whose test of a repaired name changes on purpose

## Files you must NOT touch

- `apps/add-ons/file-manager/`, `apps/backend/src/modules/archive/tar-listing.ts`, `zipEntryPath`'s rules

## What to do

1. Write the failing tests: a zip with `ţ.txt` in UTF-8 without the flag, with the bytes `63 61 66 E9`, with two names
   that differ in one byte that isn't UTF-8, and with a byte order mark. For each: the list's name is the file's name
   on the disk, and choosing that one entry gives that one file.
2. Move the naming into one function and take it in both places.
3. Correct the comments at `zip-reader.ts:6-10` and `archive.service.ts:129-145`.

## Acceptance

- For every name in step 1, the name in the list, the file on the disk and the choice of one entry agree.
- A zip with 128 names that differ in one byte unpacks to 128 files.
- A zip made by the `zip` program, or by Python's `zipfile`, with ASCII and with flagged UTF-8 names lists and unpacks
  as before. The outcome says which program made it.
- On a throwaway folder with invented files, unpacking into it leaves every file that isn't in the zip byte for byte
  as before.
- The specs of the archive folder that this brief doesn't name pass unchanged.
- `npm run check` exits 0. Deploy step: `server`, the owner's.
