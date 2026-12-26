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

## Outcome (2026-12-26)

Built as written, 1.807.0. A home with a read-only folder at its top comes back from its own backup, and a restore that fails or is
stopped leaves that folder as it was. Ready for deploy (`server`).

- **Where things are.** `planRestore` notes the `mode` of an old folder that its owner can't write into, and of nothing else.
  `swapIn` opens such a folder with `openFolder` right before its move. `giveOldModes` in `restore-plan.ts` closes the old folders
  that are in their place. A start's undo calls it for all of them, and the restore's own undo for one after another, so that a
  mode the disk refuses doesn't keep the others from theirs. That case is in the server's log, and the restore's answer stays the
  first error.
- **The order in a start's undo** is: the moves, the modes, the notice's file, the undo file goes. The modes come before the
  notice, because a mode that fails keeps the desktop closed, and "Your files are as they were before it" isn't true yet then.
  The first version had it the other way round, and a test showed that.
- **A folder that shuts out its owner** (0000) gets its mode by its path and not through an open folder, as `giveMode` does it. A
  start that finds it closed already couldn't open it, and the desktop would stay closed for good.
- **A folder that goes to the Trash,** because the backup has a file in its place, gets its mode there too.
- **The model came first.** `Restore.tla` has three new actions, one for the opening and one for the closing in each undo, and the
  rule `ModesBack`. It also knows now that Linux moves no closed folder. `Restore.modes-of-moved-alone.cfg` breaks `ModesBack`: a
  folder is opened, its move is refused, and nobody closes it. All ten configs give their recorded results. One exception stands
  in the rule: a mode that the disk refuses while the restore undoes itself.
- **Tests first.** `backup.cut-short.spec.ts` has a third home and counts `chmod`. Both of its tests ended a real process after
  every change there, and were red on the old code. The two homes of before give the same results, and a check says that they
  have no `chmod` between the undo file and its end. `backup.undo-file.spec.ts` has 18 new cases, 14 of them red before. The four
  others hold what must stay so.
- **Each rule broken once, and seen by a test** (17): the folder not opened, no modes in either undo, modes only when every step
  worked, a refused mode that ends the undo or keeps the others from theirs, modes only where a start moved something, the
  notice before the modes, the mode given to the backup's folder in the old one's place, a link followed, the mode not written
  out, a closed folder read, the step for every folder, the fourth digit lost, an open folder in the Trash, any mode taken from
  the file, and a file without a mode refused.
- **Undo files of the version before,** 21 of them, written by that version's code in processes stopped after each change, with and
  without such a folder in the home: the new version undid all 21, and the lists with modes and checksums were the same.
- **Over HTTP in the dev container,** a real backend on a throwaway home with `Locked` at 0555 and 41 files in it. Before: 500,
  "Internal server error", and everything was put back. After, with busybox and with GNU `tar`: 200, and the list of names, modes,
  sizes and checksums is that of the backup. With a new file in the folder since: 200, and the file is there.
- **The commands in "A restore that could not be undone"** (`docs/backup.md`) still fit. They run as root, which moves such a
  folder, open or not. A folder that the restore had opened comes back open that way. Its old mode is in the undo file, which the
  last command deletes. The files in it are the same.

The full `npm run check` runs once for this brief, 276 and 284, after the last of them; that outcome has its result.

**Correction (2026-12-26, 1.810.0).** `giveOldModes` gives no `chmod` to a folder that has its mode, because the system refuses one
to everyone but the owner. So a start undoes a stopped restore also when another user's folder is at the top of the home, with a name
that the backup has too. A folder that can't be read isn't written out, and the undo goes on. A mode that differs and can't be given
keeps the desktop closed. With a real folder of another user at 0755, 0700 and 0555, and an ordinary user's process stopped after each
change, all 45 stops that left an undo file are undone, and the lists are as before. `model.json` has the new contents of
`restore-plan.ts`; the ten configs give their recorded results.
