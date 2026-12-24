# Brief 275: A read-only folder at the top of the home restores too

**Depends on:** 274. Not beside another brief that changes the restore or its cut-short test.

**Builder:** Opus: new steps in the swap and in the undo after a stop, with the model changed first.

**Before you start:** run `brief-board guide`.

Filed 2026-12-24 from this repo's open todos, which the owner had read and asked to be built: stored data stays as it
is, and nothing a person sees changes without an approved drawing. The code was read again before filing. Line numbers
are from that day.

## Context

A read-only folder right in the home stops a restore in the middle of the swap. Everything is put back, so nothing is
lost, but such a home can't be restored.

Linux refuses to move a read-only folder into another folder, for a user who isn't root. `swapIn` moves each folder at
the top of the home into the rollback folder (`apps/backend/src/modules/backup/backup.service.ts:658-676`) and stops
there. Seen by the builder of brief 181 in a trial, and shown again by a small script with Node.

The undo has the same trouble the other way. It runs in the same process (`runUndo`, `:734`) or at the next start
(`undoRestore`, `apps/backend/src/modules/backup/restore-plan.ts:151-170`), and the start only knows what the undo
file says.

## Decisions

All settled. None is open.

- **The old folder is made writable, then moved, and stays writable in the rollback folder.** The new one is writable
  already until the restore's last step gives the modes.
- **The undo file says which mode the old folder had:** an optional `mode` in its entry, written before the first
  change. `readPlan` takes a file without it as it does today, so an undo file from an older version is still undone.
- **An undo gives the modes back as its last step before the undo file goes,** for every entry that has a `mode` and
  is in its place. It does so whether it moved the entry itself or found it there. So a start that stopped in the
  middle of it does it again, and a stop between the first `chmod` and the first move is undone too.
- **The restore that undoes itself does the same,** also when one of its steps failed.
- **The model comes first.** A `chmod` is a change on the disk, so it is an action of its own with a stop possible
  after it. The model gets one more rule: an open desktop after an undone restore has every old entry with its old
  mode.
- **The cut-short test counts `chmod` as a change,** so it stops a real process after each one.
- **Stored data stays as it is.** An undone restore leaves the home as it was, the modes included. Only a home with
  such a folder gets a new step.

## Files you OWN

- `apps/backend/src/modules/backup/backup.service.ts` (`swapIn` and the steps it leaves for `runUndo`)
- `apps/backend/src/modules/backup/restore-plan.ts` (`RestorePlan`, `planRestore`, `undoRestore`, `readPlan`)
- `apps/backend/test/fixtures/stopped-restore.ts` (`CHANGES`),
  `apps/backend/src/modules/backup/backup.cut-short.spec.ts` (one more home),
  `apps/backend/src/modules/backup/backup.undo-file.spec.ts`
- `.claude/skills/verify-restore/`

## Files you must NOT touch

- `apps/backend/src/db/db.service.ts`, `apps/backend/src/modules/archive/`, the words of the notices

## What to do

1. The model: the new actions, the new rule, and a config that takes "the undo gives the modes back also where it
   moved nothing" away and breaks it. Run it before any code.
2. Failing tests: a home with a folder `Locked` at 0555 and a file in it, in the backup and in the home. A restore;
   one that fails after the swap; one that is stopped after each change; and a start with an undo file without `mode`.
3. The code, then the skill's three steps.
4. Read "A restore that could not be undone" in `docs/backup.md`. Its commands run as root, which may move such a
   folder. Say in the outcome whether they still fit.

## Acceptance

- Every config of the model gives the result that its file names, the new one included.
- `backup.cut-short.spec.ts` ends a real process after every change for the new home, and the home and its modes are
  as before each time. Its two homes of today give the same results as before.
- Over HTTP in the dev container, a throwaway home with `Locked` at 0555 restores, and `find` with names, modes, sizes
  and checksums gives the same list as when the backup was taken, apart from the database and the logs.
- An undo file as today's version writes it, saved before the change, is undone by the new version.
- `npm run check` exits 0. Deploy step: `server`, the owner's.
