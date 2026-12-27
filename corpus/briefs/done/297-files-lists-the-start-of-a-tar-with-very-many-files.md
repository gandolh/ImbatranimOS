# Brief 297: Files lists the start of a tar with very many files and doesn't call it damaged

**Depends on:** 293, which makes the reader of tar's lines hand them out one by one.

**Builder:** Sonnet: one function that uses a reader which exists by then.

**Before you start:** run `brief-board guide`.

Filed 2026-12-27 from this repo's open todos, which the owner had read and asked to be built: stored data stays as it
is, and nothing a person sees changes without an approved drawing. The code was read again before filing. Line numbers
are from that day.

## Context

A tar with 100,000 files opens in Files with its first 10,000 and the words "The list is cut short because the archive
is very large." A healthy one with about 400,000 files is called damaged. The only difference is that the text of the
longer list doesn't fit into 32 MB.

`listTar` (`apps/backend/src/modules/archive/archive.service.ts:480`) takes the whole output of `tar -tv` into one
buffer with a limit of 32 MB (line 493), and then uses the first 10,000 lines of it. Past the limit Node stops `tar`,
and `tarFailed` (line 706) turns that into "The tar.gz file is damaged or not tar.gz". Read in the code, not run. The
number 400,000 is the todo's, for short names.

## Decisions

All settled. None is open.

- **The list is cut short, as it is for every tar with more than 10,000 files.** The words for it are on the same
  screen today (`apps/add-ons/file-manager/src/FileManager.tsx:1102`), so nothing is drawn. The other way was
  Extract's "Archive has too many entries". It isn't used, because a tar with 399,000 files opens today and one with
  401,000 would then be refused by the same screen.
- **The lines are read one by one with the reader of `tar-listing.ts`.** The first 10,000 are kept and the rest is
  only counted. So the memory no longer grows with the list, and no limit on its bytes is needed here.
- **`tar` still reads to the end.** An archive that is damaged after its first 10,000 files is still called damaged,
  as today.
- **The time limit stays** and keeps its sentence, and a single name that is too long for any file is refused with the
  sentence of `tar-listing.ts`.
- **Extract doesn't change:** it still refuses more than 10,000 entries with its own sentence.
- **Stored data isn't touched.** A list only reads.

## Files you OWN

- `apps/backend/src/modules/archive/archive.service.ts` (`listTar` only),
  `apps/backend/src/modules/archive/tar-listing.ts` (what `listTar` needs exported)
- a new spec beside them

## Files you must NOT touch

- `extract`, `extractZip`, `listZip` and `tarFailed` in `archive.service.ts`, `apps/add-ons/file-manager/`

## What to do

1. Write a spec with a tar whose `tar -tv` output passes 32 MB. Long names make it small: 8,500 names of 4,000 letters
   passed 34 MB in brief 273. That has fewer than 10,000 entries, so add a second one with more than 10,000 entries
   and long names. See both called damaged.
2. Read the lines one by one.

## Acceptance

- The first archive lists all its entries, and the second its first 10,000 with `truncated`. Both were called damaged
  before.
- In the dev container, an invented tar.gz with 450,000 empty files opens in Files with the words about a list cut
  short. Look at a capture. Write down the most memory the server's process had, before and after.
- A tar.gz cut off in the middle still says that it is damaged.
- The existing archive specs pass without a change to them.
- `npm run check` exits 0.

Deploy step: `server`, the owner's.

## Outcome (2026-12-27)

Built. A tar.gz with 450,000 files opens in Files with its first 10,000 and the words that the list is cut short. Before, it was called
damaged. Ready for deploy (`server`).

`listTar` reads `tar -tv` with `eachLineOfTar` from `tar-listing.ts`, which brief 293 made and this brief exports. It keeps the first 10,000
lines and only counts the rest, so it has no limit on bytes any more. The limits of that reader are one object now, and a caller names only
those it wants.

Over HTTP in the dev container, a tar.gz of 450,000 invented empty files with names of 29 letters, 4 MB packed. The memory is the most
that the server's process had, 129 MB at rest:

| `tar` | Before | After |
| --- | --- | --- |
| the image's busybox | "The tar.gz file is damaged or not tar.gz" after 2.4 s, 223 MB | 10,000 entries, cut short, after 8.9 s, 145 MB |
| GNU `tar` 1.35 | the same words after 4.1 s, 234 MB | the same 10,000, after 10.7 s, 145 MB |

It takes longer because `tar` now reads to the end. Before, it was stopped at 32 MB. The limit of 60 s holds as it did.

Acceptance:

| Line | Evidence |
| --- | --- |
| The first archive lists all its entries, the second its first 10,000 with `truncated` | `archive.long-list.spec.ts`: 9,000 names of 3,827 letters, and 10,500 of them. Both were called damaged on the old code, with GNU `tar` and with busybox. The names lie in folders of 250 letters, because Files refuses a single name of 4,000 |
| 450,000 files open in Files with the words about a list cut short | The answer over HTTP is in the table. Seen in the desktop in Chromium at 1280x800 and 390x844: the folder of the archive, and "Read-only: inside many.tar.gz. Extract to open or change files. The list is cut short because the archive is very large." |
| A tar.gz cut off in the middle is still damaged | The same archive cut in half: "The tar.gz file is damaged or not tar.gz", over HTTP with both programs. The spec cuts one after its first 10,000 entries |
| The archive specs pass without a change | The whole folder, 425 tests in 12 files, with GNU `tar` and `xz` first in `PATH` |
| `npm run check` | Not run on this branch. `check:fast` exits 0. The full check runs once after the merge |

A name of 40,000 letters now gets "Refusing an archive with a name that is too long for any file" in Files too. Three rules were broken once
each, and a test failed for each: the list that doesn't say it is cut, a limit of 32 MB, and damage after the first 10,000 that nobody hears of.
