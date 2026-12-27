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
