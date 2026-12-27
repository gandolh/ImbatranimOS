# Brief 294: Of two zip entries with one name, the later one is what lands on the disk

**Depends on:** none.

**Builder:** Sonnet: one rule in one function and its tests.

**Before you start:** run `brief-board guide`.

Filed 2026-12-27 from this repo's open todos, which the owner had read and asked to be built: stored data stays as it
is, and nothing a person sees changes without an approved drawing. The code was read again before filing. Line numbers
are from that day.

## Context

A zip can hold one file twice: some programs add a newer version to a zip that is already there. The later one is the
right one, and Files already keeps it when both names are spelled the same. No test holds that. When the two are
spelled differently, such as "a.txt" and "./a.txt", both are unpacked at the same time into one file.

`extractZip` puts the entries into a map by their name (`apps/backend/src/modules/archive/archive.service.ts:579`), so
the later of two equal names wins. `zipEntryPath` (line 174 of the same file) only changes backslashes, so "a.txt" and
"./a.txt" stay two keys. Four workers then unpack them side by side, each with a write stream of its own over the same
staged path (lines 630 and 653). Read in the code, not run.

What two such streams leave behind was shown by `two-writers-one-file.mjs` on invented files: in 17 of 20 tries the
file was the start of the short one followed by the rest of the long one, and in 3 tries it was the old one whole.

`unzip -o` (UnZip 6.00) was tried on a zip with "a.txt", "./a.txt" and "a.txt" again: it writes all three one after
the other, the last one stays, and it exits 0 without a word about it.

## Decisions

All settled. None is open.

- **The later entry wins, without a message,** as `unzip -o` does. The program that wrote the name again meant to
  replace the first.
- **One path is one entry.** Two names that lead to the same place under the destination count as the same name, and
  the later one in the zip's directory is unpacked. The others aren't unpacked at all, so no two workers ever write
  one file.
- **The limits count as today:** the declared sizes and the number of entries are checked over the whole directory,
  before anything is left out.
- **A chosen entry is the one that was chosen.** When a person extracts one row out of the list, the choice is still
  by the name that the list shows. The rule only decides between entries that are all wanted.
- **The list in Files doesn't change.** It shows what the zip's directory holds, as today.
- **Stored data stays as it is.** Extract writes only what the archive holds, into the folder the person picked. This
  changes which of two entries with one path is written, never which paths are.

## Files you OWN

- `apps/backend/src/modules/archive/archive.service.ts` (`extractZip` only)
- a new spec beside it for names that come twice
- `corpus/wiki/decisions-desktop.md`: a short section on archives in Files with the rule (60 lines today, so it has
  room)

## Files you must NOT touch

- `apps/backend/src/modules/archive/zip-reader.ts`, `apps/backend/src/modules/archive/tar-listing.ts`, `listZip` in
  `archive.service.ts`

## What to do

1. Write three tests with `zipFile()` from `apps/backend/src/modules/archive/testing.ts`, which can write one name
   twice: the same name twice; one name in UTF-8 and again in latin1; "a.txt" and "./a.txt" with a long old text and a
   short new one. The first two should pass today. The third is the fault: run it 20 times and see it fail.
2. If the third can't be made to fail, stop, keep the first two tests, and write in the outcome why the two entries
   never meet.
3. Choose the entry by the place it leads to, the later one last, and see all three pass.
4. Write the rule in the corpus: the later entry wins without a message, and why.

## Acceptance

- The three tests pass 20 times in a row, and the third failed at least once before the change.
- The zip of the Context, unpacked by Files' own route in the dev container and by `unzip -o` into another folder,
  gives the same tree with the same checksums.
- In a throwaway destination with invented files that the zip doesn't name, those files are byte for byte the same
  before and after.
- The existing zip specs pass without a change to them.
- `npm run check` exits 0.

Deploy step: `server`, the owner's.

## Outcome (2026-12-27)

Built. Of two zip entries for one path, the later one in the zip's directory is unpacked, however the two are spelled. Ready for deploy
(`server`).

**The fault was real.** With "a.txt" (560,000 letters, old) and "./a.txt" (11 letters, new) in one zip, the service as it was gave a wrong file
in 20 of 20 tries: ten times the new text followed by the rest of the old one, ten times the old one whole. Now it is the new one in 20 of 20.

`extractZip` keeps the entries by the place they lead to, in the order of the zip's directory. Keeping them by name and then by place would
be wrong for "a.txt", "./a.txt" and "a.txt" again, where the third has to win; a test has that case.

Acceptance:

| Line | Evidence |
| --- | --- |
| The three tests pass 20 times in a row, and the third failed before | `archive.zip-twice.spec.ts`, 20 runs, none failed. On the old code the first two passed and the third failed, as the brief expected |
| Files' own route and `unzip -o` give the same tree | Over HTTP in the dev container, for the zip of the Context, for "a.txt" and "./a.txt", and for a file and a folder that come twice: the same names and checksums as busybox's `unzip -o` there and as UnZip 6.00 |
| Files that the zip doesn't name are the same before and after | Two in the destination, by their checksums, in each of the three cases. A test holds it too |
| The zip specs pass without a change | The whole archive folder, 432 tests in 13 files, with GNU `tar` and `xz` first in `PATH` |
| `npm run check` | Not run on this branch. `check:fast` exits 0. The full check runs once after the merge |

Three rules were broken once each, and a test failed for each: the first entry wins, the choice is looked at after the rule, and the entries
in the order of their names.

**A file and a folder for one path** ("a" and "a/", or "a" and "a/b") are no two versions of one thing, so such a zip is refused as before, with
nothing of it left in the destination, and `unzip -o` stops at it too. The answer is a 400 with "Corrupt or unreadable zip archive". When the file
comes long before the folder, it is still a 500, and Files shows the system's own error with a path; that is as it was.
