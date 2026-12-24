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
