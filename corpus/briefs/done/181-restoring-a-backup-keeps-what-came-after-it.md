# Brief 181: Restoring a backup keeps what came after it

**Depends on:** none. Build this one first of the sweep's briefs here.

**Builder:** Opus: it moves the owner's files.

**Before you start:** run `brief-board guide`.

Filed 2026-12-22 by an improvements sweep over the estate's repos. The code was read again before filing. Line numbers
are from that day.

## Context

The restore dialog promises: "Anything you have created since is left alone." It has to be true inside folders too.

`apps/backend/src/modules/backup/backup.service.ts:480-503` (`swapIn`) moves each top-level folder of the home aside,
puts the backup's copy in its place, and line 467 deletes what was moved aside. So everything in such a folder that
the backup doesn't hold is gone:

- **Newer files.** A `Documents/new.txt` made after the backup is deleted, not left alone.
- **The Trash,** which lies under `.local` and is kept out of every backup on purpose.
- **The browser's profile key and the installed apps' builds,** under `.imbatranim`, also kept out of the backup.
  Without the key the restored cookies can't be read, on the very machine they came from.

Two more things on the same path. When the undo of a failed restore fails too, line 467 still deletes the folder
that holds the only copy of the old files. And the paragraph above the button ends with "you stay signed in", though a
restore ends every session, as the notice after it and `docs/backup.md` say.

A missing app build after a restore on a new machine is known and handled. Losing them on the same machine isn't. Read
in the code, not run. `backup.brief154.spec.ts` writes a file "created since", but checks it only for a restore that
fails.

## Decisions

All settled. None is open.

- **What only the old tree has goes back to its place.** After the swap and the database have succeeded, and before
  the old tree is deleted, walk it and move each entry that the restored tree doesn't have.
- **A file both have is the backup's.** That is what restoring means.
- **The database files never move back:** `db.sqlite` and its `-wal`, `-shm` and `-journal`. An old `-wal` beside the
  restored database would damage it. Use the paths `excludePatterns` computes, not fixed names.
- **If a folder's place is now a file,** the old entry goes to the Trash.
- **Each move back is a rename on the same disk.** If one fails, the restore still counts as done, the old tree stays
  in its folder, and the answer and the log name that folder. Nothing is deleted that wasn't moved or replaced.
- **The old tree is deleted only when nothing in it is needed:** after a restore that worked and moved everything back,
  or after an undo in which every step worked. Otherwise it stays, and the answer and the log name it.
- **A backend that starts and finds such a folder** (`.imbatranim-rollback-…`) writes its name to the log and leaves it.
  A leftover `.imbatranim-restore-…` is deleted.
- **The paragraph says that you sign in again afterwards**, with the password from the backup.
- **The dialog says:** "Files the backup contains go back to how they were. Files you have created since stay."

## Files you OWN

- `apps/backend/src/modules/backup/backup.service.ts` and its specs,
  `apps/core/src/modules/settings/BackupSettings.tsx` (the sentence), `docs/backup.md`

## Files you must NOT touch

- `apps/backend/src/modules/files/`, the archive's format and the exclusion list

## What to do

1. Write the spec on a real temporary home: a newer file in a restored folder, a newer folder, a Trash entry, the
   profile key, an app build, a changed file, and a leftover `-wal`.
2. Add the walk between the database step and the delete.
3. Test a failing rename in the middle, and an undo whose second step fails.
4. Correct the paragraph.

## Acceptance

- After a restore the first five are in place, the changed file is the backup's, and no old database file is beside
  the new one.
- After an undo that failed, the old files are still on the disk and the answer says where.
- `backup.brief80.spec` and `backup.brief154.spec` pass unchanged.
- `npm run check` exits 0. **Owner:** deploy step `all`. Don't restore a backup before that.

## Outcome (2026-12-22)

Done in the commit ending in "(brief 181)", 1.681.0. Ready for deploy.

- **The walk** (`putBackNewer`) runs right after the database step and before the apps' data moves, so a newer app file
  is back before the moves look for it. It compares the old tree with the restored one a folder at a time and never
  goes through a link. The old database's four files stay out, with the paths `excludePatterns` uses, and so does an
  old `backup-staging` folder, whose place the backup's own took.
- **The Trash** gets an old folder whose place is now a file, and an old file whose place is now a folder: that file was
  made since, too. The record holds the place it had in the home. `TrashService.trash` would have recorded the
  `.imbatranim-rollback-…` folder, so the restore writes the entry itself, and the spec reads and restores it through
  `TrashService`.
- **The old tree** goes only after a full walk or a full undo. Otherwise the answer has `keptIn`, or the 500 names the
  folder, and Logs has `backup.old-files-kept`. A folder that can't be deleted at the end is logged and no longer turns a
  finished restore into a 500.
- **At start** the leftovers of a restore are handled as decided.
- **In Settings** the paragraph is the decided one. Beyond the brief: the notification after the restore names the
  `keptIn` folder, because nothing else on the screen shows the answer. It has a test.
- **Tests:** `backup.keeps-newer.spec.ts` (7), one more in `backup.data-moves.spec.ts`, `BackupSettings.test.tsx` (2).
  Each rule of the restore was broken once to see a spec fail. `backup.brief80.spec` and `backup.brief154.spec` pass
  unchanged.

**On a throwaway home in the dev container,** a real backend over HTTP with the image's own `tar`: the newer files, the
Trash, the key and a build were in place after a restore. A read-only folder made since couldn't go back, and the
answer, Logs and the next start named the folder that kept it. A read-only folder at the top of the home made the
restore fail, and everything was put back.

**Left for [brief 194](../todo/194-a-backup-of-an-ordinary-home-restores.md):** the names in the archive are checked
against the home, not the staging folder. When a folder of the backup that holds files is a file in the home today, the
restore stops before it moves anything, with a bare "Internal server error" (`ENOTDIR`).

**Checks run:** `npm run check` in the dev container (exit 0; the backend's tests went from 1223 to 1231, its e2e stayed
at 226), `bash corpus/lint.sh` (exit 0). **Checks skipped:** the image build, the controller's step. **Owner step:** from
the vps-deploy checkout, `node cli.ts imbatranim-os all`. Don't restore a backup before that.
