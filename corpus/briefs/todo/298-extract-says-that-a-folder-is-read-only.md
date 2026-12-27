# Brief 298: Extract says in plain words that a folder is read-only

**Drawing:** design/298-extract-says-that-a-folder-is-read-only/, approved 2026-12-27. Where a number here and the
drawing differ, the drawing wins.

**Depends on:** none.

**Builder:** Sonnet: one sentence for an error that is caught in three places.

**Before you start:** run `brief-board guide`.

Filed 2026-12-27 from this repo's open todos, which the owner had read and asked to be built: stored data stays as it
is, and nothing a person sees changes without an approved drawing. The code was read again before filing. Line numbers
are from that day.

## Context

When an archive has a file for a folder that is read-only, Files shows the computer's own error with the whole path in
it: "Could not extract x.tar.gz: EACCES: permission denied, rename" and two long paths. A person can't tell from it
which folder is meant or what to do.

`mergeTree` moves the unpacked files into place one by one
(`apps/backend/src/modules/archive/archive.service.ts:971`), and its `rename` fails there. `startExtractJob` passes
the message on as it is (line 337), and Files puts "Could not extract x.tar.gz: " in front of it
(`apps/add-ons/file-manager/src/FileManager.tsx:384`).
`apps/backend/src/modules/archive/archive.read-only-folders.spec.ts:297` expects the raw error today.

The same error can come earlier. The staging folder is made beside the destination (lines 595 and 685), and a
compressed single file is staged in the destination itself (line 1083). Those two were read in the code, not run.

## To draw first

The error line at the top of Files and the notification, in light and dark, at 1280x800 and 390x844, with today's text
beside the new one:

- Could not extract x.tar.gz: The folder "cache" is read-only, so nothing could be put into it.
- Could not extract x.tar.gz: Your home folder is read-only, so nothing could be put into it. (only when the folder is
  the home itself)

It follows the sentence that Extract has for another clash: "cache" is a folder here, but a file in the archive;
nothing under it was changed.

## Decisions

All settled. None is open.

- **The sentence names the folder that refused,** by its name and not by its path.
- **It doesn't claim that nothing was unpacked.** Files that were merged into other folders before the clash stay, as
  today.
- **It is said only when it is true:** the error is `EACCES` or `EPERM`, and a look at the folder shows that the
  server may not write into it. Every other error keeps the way it has today.
- **Nothing is made writable.** The folder's mode is the person's own choice, and an unpacking doesn't change it.
- **The raw error goes to the log,** the way brief 272 does it for a failed `tar`.
- **Stored data stays as it is.** Only the words of an answer change, not what is moved or in which order.

## From the drawing (2026-12-27)

Found while the proposal was drawn. Where a line here and a line above differ, this one wins.

- **One more place throws it.** The `mkdir` of the new folder in `apps/backend/src/modules/archive/archive.service.ts`
  fails first in the most common case: Extract beside an archive that lies in a read-only folder. The sketch catches
  the error in one place, from the path in the error; tar, zip and a single `.gz` all gave the sentence.
- **The folder that is named is the one that refused.** The staging folder is made beside the destination, so
  extracting into a writable folder whose parent is read-only names the parent. The owner saw this in the drawing and
  said yes.
- **The Notes root reads `The folder "notes"`,** as drawn.

## Files you OWN

- `apps/backend/src/modules/archive/archive.service.ts`,
  `apps/backend/src/modules/archive/archive.read-only-folders.spec.ts`

## Files you must NOT touch

- `apps/add-ons/file-manager/`, `apps/backend/src/modules/archive/tar-listing.ts`, `apps/backend/src/modules/backup/`

## What to do

1. The owner said yes on 2026-12-27: the Drawing line above has it.
2. Change the case at line 297 of the spec to the new sentence, and add one for a read-only destination with a tar, a
   zip and a compressed single file. See them fail.
3. Turn the error into the sentence where the folder is known.

## Acceptance

- The built page or picture is captured beside the pictures in `design/298-extract-says-that-a-folder-is-read-only/`,
  and the outcome names every difference.
- The four cases answer with the sentence, and none shows a path or `EACCES`.
- The folder and everything in it are the same before and after, by names, modes, sizes and checksums, on a throwaway
  home with invented files. The spec's comparison at line 299 stays.
- In the dev container, a walk in Files shows the drawn line for an invented archive, in light and dark, at both
  sizes.
- An unpacking that fails for another reason says what it says today.
- `npm run check` exits 0.

Deploy step: `server`, the owner's.
