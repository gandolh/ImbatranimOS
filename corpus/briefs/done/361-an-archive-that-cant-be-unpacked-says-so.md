# Brief 361: An archive that can't be unpacked says so in the app's words

**Depends on:** none. Not beside another brief that changes `archive.service.ts`.

**Builder:** Sonnet: one check before the work, and one reading line by line.

**Before you start:** run `brief-board guide`.

Filed 2026-12-29 from the open todos of this project, after each was read again in the code. Line numbers are from
that day.

## Context

A zip can name one path as a file and as a folder. Files refuses it, but when many entries lie between the two, the
person reads the system's own error with a hidden path in it. A second fault in the same file: packing very many files
into a tar.gz can report a failure although the archive lies there complete.

From the todos `a-zip-with-a-file-and-a-folder-for-one-path-can-answer-500` and
`compressing-very-many-files-can-report-a-failure-after-the-archive-is-written`.

**The zip.** `extractZip` (`apps/backend/src/modules/archive/archive.service.ts:592`) unpacks four entries at a time.
When the two are close together, the write fails and the answer is 400 "Corrupt or unreadable zip archive" (line 681).
When the file is written long before the folder's turn, the `mkdir` at line 657 or 660 throws `EEXIST`, which nobody
catches. The answer is 500, and Files shows `EEXIST: file already exists, mkdir '<home>/.archive-tmp-…/a'`. Seen over
HTTP on 2026-12-27, with 60 entries between the two.

**The tar.gz.** After writing, `compressTarGz` (line 1477) lists the archive to count its files, and reads that list
whole, into 32 MB (`TAR_MAX_BUFFER`, line 50). With about 400,000 files the list is longer, and the request fails.
Read in the code, not seen. Nobody meets it in the desktop: Files asks for zip alone
(`apps/add-ons/file-manager/src/FileManager.tsx:658`), so only a call to the API gets a tar.gz.

## Decisions

All settled. None is open.

- **Such a zip is refused before anything is written.** Once `byPath` is filled (line 635), a file whose path is also
  a folder's, or lies above another entry, ends the request with today's 400 and today's sentence. That is before the
  staging folder is made, so nothing has to be cleaned up.
- **"A folder" is both kinds:** an entry of its own ("a/") and one that another name implies ("a/b", "a/b/c").
- **Only the chosen entries count.** A single file chosen from such a zip still comes out, as today.
- **Two files for one path stay as brief 294 made them:** the later one wins. Two entries for one folder stay fine.
- **The files of a tar.gz are counted line by line** with `eachLineOfTar`
  (`apps/backend/src/modules/archive/tar-listing.ts:42`), as the listing does since brief 297, with today's time limit
  and no limit on bytes. `TAR_MAX_BUFFER` goes, since nothing else reads it.
- **`ARCHIVE_TAR_MAX_BUFFER` stays** for the listing, which has its own limit (line 51).
- **Stored data isn't touched.**

## Files you OWN

- `apps/backend/src/modules/archive/archive.service.ts`: `extractZip`, `compressTarGz` and the constant
- `apps/backend/src/modules/archive/archive.zip-twice.spec.ts`
- `apps/backend/src/modules/archive/archive.long-list.spec.ts`

## Files you must NOT touch

- `apps/backend/src/modules/archive/tar-listing.ts`, `apps/backend/src/modules/archive/zip-reader.ts`,
  `apps/add-ons/file-manager/`, `packages/ui/`

## What to do

1. Write the zip's tests in the table of `archive.zip-twice.spec.ts:119`, each with 60 other files between the two
   entries, and see them fail with the `EEXIST`: "a" and then "a/", "a" and then "a/b.txt", "a" and then "a/b/c.txt".
   Add one that chooses "a" alone from the first zip, and one that chooses "a/b.txt" alone from the second.
2. The check in `extractZip`.
3. Write the tar's test in `archive.long-list.spec.ts`: a folder whose names add up to more than a low
   `ARCHIVE_TAR_MAX_BUFFER` becomes a tar.gz, with the right number of files in the answer. The service reads that
   variable as its file loads, so the test sets it first and loads the service anew. It runs with both programs, as
   the others there. See it fail.
4. The count line by line.

## Acceptance

- Every zip of step 1 that is taken whole answers 400 with "Corrupt or unreadable zip archive", 20 times in a row, and
  nothing of it is left: no `.archive-tmp-` folder and no file in the destination. The two choices come out.
- The tar.gz of step 3 is written, and its count is right.
- The other tests of `apps/backend/src/modules/archive/` pass unchanged.
- `npm run check` exits 0. Deploy step: `server`, the owner's.

## Outcome (2026-12-30)

Built as decided. Ready for deploy (`server`). `hasFileAsFolder` in `archive.service.ts` looks at the chosen entries before the staging folder is made.
`compressTarGz` counts with `eachLineOfTar`, and `TAR_MAX_BUFFER` is gone.

| Acceptance | Evidence |
|---|---|
| Every zip of step 1 answers 400 with the sentence, 20 times in a row, and nothing is left | `archive.zip-twice.spec.ts`: seven kinds of clash, the three of step 1 among them, 20 times each, then once in a home where nothing can be written |
| The two choices come out | The same spec, "unpacks the one that is chosen where one path is a file and a folder" |
| The `tar.gz` of step 3 is written, and its count is right | `archive.long-list.spec.ts`, "counts the files of one that it makes", with GNU's `tar` and with busybox's: 40 files in a folder of a folder, under a limit of 1,000 bytes |
| The other tests of the archive folder pass unchanged | The whole folder, 522 tests in 13 files, with GNU `tar` and `xz` first in `PATH` |
| `npm run check` exits 0 | Prettier, ESLint and the type check exit 0. The whole check wasn't run here: once for the whole batch, on the merged main |

**Tests first.** The count failed with "stdout maxBuffer length exceeded" for both programs. The zips needed another way than step 1 has: under Jest
the system's errors aren't of the `Error` that the code compares with, so the old code answered 400 there, and the three new cases passed. In plain
Node the built service of before answered `EEXIST` for the first two zips and `ENOTDIR` for the third, 20 times of 20, and the new one 400. So each case
of the table asks once more in a home that is read-only: the old code went to make its staging folder there and said so, in all seven.

**One test more than the brief lists:** a zip with "a/", "a-b", "a.txt" and "a/b" comes out whole.
