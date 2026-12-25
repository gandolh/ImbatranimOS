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

## Outcome (2026-12-25)

Built as written, 1.753.0. A zip's name in the list is now the name on the disk, and choosing that entry gives that
file. Ready for deploy (`server`).

- **Where things are.** `entryName` in `zip-reader.ts` names an entry: valid UTF-8 as UTF-8, everything else as latin1.
  `ZipEntry` has `name` and `nameIsUtf8`, and no longer the stored bytes. `decodeEntryName` is gone. `nameRepaired` is
  true for a name that isn't UTF-8.
- **What changes.** On the disk: `ţ.txt` without the flag is no longer `Å£.txt`. In the list: `caf�` is now `café`, as on
  the disk, and a byte order mark is no longer dropped. The brief says that the list kept the mark; it didn't.
- **One case more than the brief named:** a name that has the flag and still isn't UTF-8. The disk had the replacement
  sign there too, so such names could land over each other. They are latin1 now, like the ones without the flag.
- **Tests first:** 12 of 54 failed on the old code. Each rule was broken once and seen by a test: the flag deciding again
  (4 tests failed), every name as UTF-8 (9, the 128 names among them), the mark dropped (4), `nameRepaired` never true (4),
  and a list that spells old names its own way (6). The specs ran as an ordinary user (id 1000), with GNU tar 1.35 first
  in the path; a zip needs no `tar`.
- **Real zips:** made in the dev container by Info-ZIP's `zip` 3.0 (ASCII names, and `ţ.txt` with `docs/mâine.txt`, which
  it flags by itself) and by Python 3.14's `zipfile` (ASCII and flagged). The old and the new code gave the same 37 lines
  for the six zips: the list, the disk, each file chosen alone, and unpacking into a folder with files of its own. Those
  files kept their name, size, mode and checksum.
- **Beside the files named above,** the comment over `nameRepaired` in `dto/archive.dto.ts` said that the screen shows it.
  It now says what is true.

**Not solved:** a zip that holds the same name twice, once in UTF-8 and once in latin1, gives one file, the later one.
Two entries with the same stored name have always done that. No such zip was seen.
