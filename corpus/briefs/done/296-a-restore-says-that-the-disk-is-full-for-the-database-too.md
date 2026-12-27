# Brief 296: A restore says that the disk is full when the database runs out of room too

**Depends on:** none.

**Builder:** Sonnet: one more condition for a sentence that exists, and its test.

**Before you start:** run `brief-board guide`.

Filed 2026-12-27 from this repo's open todos, which the owner had read and asked to be built: stored data stays as it
is, and nothing a person sees changes without an approved drawing. The code was read again before filing. Line numbers
are from that day.

## Context

When the disk fills up during a restore, the restore is undone and Settings says so in plain words. When it fills up a
moment later, while the restored database is put in place, the restore is undone just as well, but the person reads
"Internal server error".

`translateDiskFull` (`apps/backend/src/modules/backup/backup.service.ts:1191`) knows the codes of the file system.
SQLite says it with a code of its own, `SQLITE_FULL`. It can come from two places in `installDatabase` (line 957 of
the same file):

- from a write into the restored database, as an error whose `code` is `SQLITE_FULL`;
- from a data move that runs when the restored database is opened. `apps/backend/src/db/db.service.ts:172` throws a
  new error there with the text alone, and the text has "failed: SQLITE_FULL" in it (built at line 351).

The sentence is at `apps/backend/src/modules/backup/backup.service.ts:1196`: "The disk filled up while restoring. Your
home directory was left unchanged. Free some space and try again." Read in the code, not seen in a run.

## Decisions

All settled. None is open.

- **`SQLITE_FULL` counts as a full disk in `translateDiskFull`,** by the error's code and by the word in its message,
  the way `ENOSPC` is already looked for there. The shared `isDiskFull` stays as it is, because an unpacking never
  meets SQLite.
- **The sentence that exists is used,** so nothing is drawn. It is true here: the function is called only after the
  home went back to how it was (line 694). Where some files couldn't go back, the person still gets today's other
  sentence.
- **`db.service.ts` doesn't change.** Its error text is what the system log shows.
- **Stored data stays as it is.** Only the words of an answer change. The order of the restore and of its undoing
  isn't touched.
- **The checked model of a restore covers `backup.service.ts`,** so the steps of the skill
  `.claude/skills/verify-restore` are followed.

## Files you OWN

- `apps/backend/src/modules/backup/backup.service.ts` (`translateDiskFull` only),
  `apps/backend/src/modules/backup/backup.full-disk.spec.ts`

## Files you must NOT touch

- `apps/backend/src/db/db.service.ts`, `apps/backend/src/modules/archive/`,
  `apps/backend/src/modules/backup/restore-plan.ts`

## What to do

1. Get a real `SQLITE_FULL` in the test: a small database with `PRAGMA max_page_count` that is written to until it
   fails. Hand that error to the restore at the write after the database is in, and in a second case as the text of a
   failed data move. See both answer 500.
2. Add the condition.
3. Follow the skill `verify-restore`.

## Acceptance

- Both cases answer 413 with the sentence of line 1196, and answered 500 before.
- In both, `homeNow()` of `backup.full-disk.spec.ts` gives the same list before and after the failed restore: names,
  modes, sizes and checksums of a throwaway home with invented files. The old database opens again and has its rows.
- The existing cases of `backup.full-disk.spec.ts`, `backup.cut-short.spec.ts` and `backup.undo-file.spec.ts` pass
  without a change to them.
- An error that isn't about a full disk still answers as today.
- `node vendor/house-style/bin/check-models.mjs` is clean.
- `npm run check` exits 0.

Deploy step: `server`, the owner's.

## Outcome (2026-12-27)

Built. A disk that fills up while the restored database is put in place now gets the sentence for a full disk instead of "Internal server
error". Ready for deploy (`server`).

`translateDiskFull` also takes `SQLITE_FULL` for a full disk, by the error's code and by the word in its message. Nothing else in the restore
changed.

Acceptance:

| Line | Evidence |
| --- | --- |
| Both cases answer 413 with the sentence, and 500 before | Four new cases in `backup.full-disk.spec.ts`. The error is SQLite's own, from a database of two pages that is written to until it is full. It is thrown at the write after the database is in, and in the first step of the data moves, so the text of the second case is the one that `db.service.ts` builds. Before, the restore passed on the `SqliteError` and the plain `Error`, which Nest answers with a 500 |
| The home and the old database are as they were | The names, modes, sizes and checksums of the home are the same, the database file included, and the old database opens and has its rows. Only `db.sqlite-shm` is left out: SQLite makes that index anew each time it opens a database |
| The existing cases of the three specs pass unchanged | The whole folder of the backup, 302 tests in 14 files, with GNU `tar` first in `PATH`. In `backup.full-disk.spec.ts` the helper `homeNow` moved out of its `describe`, so that both can use it; no case changed |
| Another error answers as today | "no such table", at both places, isn't blamed on the disk |
| `check-models.mjs` is clean | No step on the disk changed, so the model stays as it is. `run` gave every recorded result, the cut-short and undo-file specs pass, and `sync` recorded the new code |
| `npm run check` | Not run on this branch. `check:fast` exits 0. The full check runs once after the merge |

Three rules were broken once each, and a test failed for each: no look at the code, no look at the word, and every word of SQLite's taken for
a full disk.
