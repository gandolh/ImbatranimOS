# Brief 273: A backup with long file names can be read

**Depends on:** none. Not beside another brief that changes the restore.

**Builder:** Sonnet: one listing read line by line, with a measured limit.

**Before you start:** run `brief-board guide`.

Filed 2026-12-24 from this repo's open todos, which the owner had read and asked to be built: stored data stays as it
is, and nothing a person sees changes without an approved drawing. The code was read again before filing. Line numbers
are from that day.

## Context

A backup with many files and long names is refused with a wrong reason. The docs promise 200,000 files and folders.
With names of more than about 105 characters on average the person reads "That file could not be read as a .tar.gz
archive".

The listing of `tar` is taken whole, into a buffer of 32 MB (`apps/backend/src/modules/archive/tar-listing.ts:42-46`,
with the limits from `apps/backend/src/modules/backup/backup.service.ts:49` and from
`apps/backend/src/modules/archive/archive.service.ts:40` when the restore unpacks). `listTarball` turns the overrun
into that sentence (`backup.service.ts:826-829`).

Measured on 2026-12-24 with an invented archive of 200,000 empty files and a local busybox, the whole Node process
each time:

| Characters in a name | Size of `tar -tv` | Today | Whole, with a larger buffer | Line by line |
|---|---|---|---|---|
| 95 | 30 MB | read | 437 ms, 165 MB | 393 ms, 157 MB |
| 115 | 34 MB | refused | 484 ms, 168 MB | 443 ms, 157 MB |
| 200 | 50 MB | refused | 587 ms, 222 MB | 497 ms, 173 MB |

## Decisions

All settled. None is open.

- **`readTarListing` reads the output line by line,** so the number of entries is what ends it, as the docs say. It
  needs less memory than a larger buffer and isn't slower.
- **It splits at `\n` only.** Node's `readline` also splits at `\r`, and a file name may hold one. A letter that is
  cut between two pieces is put together by a `StringDecoder`.
- **`tar` is stopped as soon as there is one entry more than allowed,** with today's sentence for too many, and as
  soon as a line passes `LONGEST_LINE`, with today's sentence for that.
- **One listing may still not pass 128 MB.** That is 200,000 names of about 600 characters. Past it the archive is
  refused with the sentence of today. Without any limit a made-up archive could take the server's memory.
- **The time limit and the way both listings are matched line by line (`readEntries`) stay.**
- **Stored data stays as it is:** this only reads an uploaded file.

## Files you OWN

- `apps/backend/src/modules/archive/tar-listing.ts`, a new spec beside it
- `apps/backend/src/modules/backup/backup.service.ts` and `apps/backend/src/modules/archive/archive.service.ts`, only
  the limits they pass to `readTarListing`
- `.claude/skills/verify-restore/model.json`, only through its script

## Files you must NOT touch

- `listTar` and `compressTarGz` in `archive.service.ts`, `readEntries`, `refuseUnsafeEntries`, the sentences

## What to do

1. A failing test with an archive of many entries whose listing passes 32 MB. Make it in the test from `tarball()` in
   `apps/backend/src/modules/archive/testing.ts`, and keep it as small as that allows.
2. Names with `\r`, with a line break and with letters of two and three bytes, on both programs, give the same entries
   as before the change. Compare with the old function's answer.
3. The change, then the table above once more in the dev container, with the image's `tar`.
4. Step 3 of the `verify-restore` skill.

## Acceptance

- An invented backup of 200,000 files with names of 200 characters gets a preview over HTTP in the dev container, and
  one with 200,001 is refused for its number.
- The memory of the server while it reads that backup is in the outcome, before and after.
- Every existing spec of the archive and backup folders passes unchanged.
- `npm run check` exits 0. Deploy step: `server`, the owner's.

## Outcome (2026-12-26)

Built as written, 1.804.0. A backup with long names gets its preview, up to 200,000 files and folders. Ready for deploy
(`server`).

- **Where things are.** `linesOfTar` in `tar-listing.ts` takes the lines as they come. `readTarListing` asks it twice and
  matches the two lists as before. Its limit is called `maxBytes` now, 128 MB from both services; `ARCHIVE_TAR_MAX_BUFFER` and
  `BACKUP_TAR_MAX_BUFFER` still set it.
- **Why `execFile` and not `spawn`.** `archive.busy-server.spec.ts` counts what is started with `spawn`, and passes unchanged this
  way. `execFile` also brings the time limit and an error that the sentences of
  [brief 272](272-a-failed-unpacking-says-why-and-not-its-command.md) know. Its own listener, which would keep the whole list,
  is taken off.
- **The second list stops too,** at one line more than the first one has, with the sentence it had for a list that doesn't match.
- **Tests first.** `tar-listing.spec.ts` (with GNU `tar` and with busybox) and `backup.long-names.spec.ts`: 12 of the first 20
  cases failed on the old code. Both archives of 34 MB of names are made in the test, 8,500 names of 4,000 letters, because
  busybox takes no name much longer. The two have a limit of 60 s: one passed Jest's 5 s once, in a run of both folders.
- **Each rule broken once, and seen by a test** (14): a letter cut between two pieces, a return that ends a line, no limit of
  lines, of a line that hasn't ended, of bytes or of time, one entry fewer than allowed, `tar` that goes on after a refusal, a
  second list longer than the first, a failure that isn't read, one without `tar`'s words, the list kept twice, and 32 MB left in
  either service. The test for the cut letter let its break through at first: `tar` ends each piece at a line, so the test
  has pieces of its own now.
- **The same answer as before,** old function against new, for 15 odd names (returns, line breaks, letters of two and three
  bytes, arrows, a backslash) one by one, and for them with 4,000 more, a link, a second name and a closed folder in one archive:
  packed and read by GNU `tar` and by busybox in all four ways, 64 comparisons, no difference.
- **Over HTTP in the dev container,** an upload and its preview by a server of its own for each row, with the image's busybox. The
  memory is the most that the server's process had, 129 MB when it is at rest. The count is the 200,000 with its folders:

  | Backup | Before | After |
  | --- | --- | --- |
  | 200,000, names of 95 letters | 201, 388 MB (with GNU `tar`) | 201, 361 MB (362 MB with GNU `tar`) |
  | 200,000, names of 115 | 201, 404 MB | 201, 356 MB |
  | 200,000, names of 200 | 400, "That file could not be read as a .tar.gz archive", 224 MB | 201, 416 MB |
  | 200,001, names of 200 | 400, the same sentence, 220 MB | 413, "Archive has too many entries (max 200000)", 390 MB |
  | 100,000, names of 255 bytes, two bytes a letter | 201, 299 MB | 201, 287 MB |
  | 9,000 files, 15 folders of 255 bytes deep | 400, the same sentence, 180 MB | 201, 252 MB |
  | 100 folders of 255 bytes, one in another | 400, the same sentence, 130 MB | the same, 132 MB |
  | 200,000, names of 560, near the limit | 400, the same sentence, 212 MB | 201, 824 MB |
  | the same with one heart in each name | not measured | 201, 1,338 MB |
  | 200,000, names of 700, past the limit | 400, the same sentence, 221 MB | the same, 346 MB |

  With names of 115 letters the brief said "refused". They pass by a little in this measurement, because the made-up archive has
  no owner's name in its lines. The path of 100 folders is longer than Linux takes; busybox itself refuses it.
- **With GNU `tar` and `LC_ALL=C`,** where it spells each byte of `é` as four characters: 100,000 names of 255 bytes went from
  refused (225 MB) to read (629 MB).
- **What the limit of 128 MB costs.** Both lists are in memory at the same time, and one letter outside Latin-1 in a piece makes
  the whole piece take twice the room. So a made-up backup near the limit takes the server to 1.3 GB for some seconds. Only the
  signed-in owner can upload one. An ordinary home is far below: 200,000 names of 95 letters take less than before.

The full `npm run check` runs once for [272](272-a-failed-unpacking-says-why-and-not-its-command.md), this brief and 274; the
outcome of 274 has its result.
