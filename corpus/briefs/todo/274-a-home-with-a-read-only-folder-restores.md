# Brief 274: A home with a read-only folder restores from its own backup

**Depends on:** 248. Not beside another brief that changes the restore.

**Builder:** Opus: the last steps of a restore, where the person's only copy moves.

**Before you start:** run `brief-board guide`.

Filed 2026-12-24 from this repo's open todos, which the owner had read and asked to be built: stored data stays as it
is, and nothing a person sees changes without an approved drawing. The code was read again before filing. Line numbers
are from that day.

## Context

A home that has a read-only folder with files in it can't be restored from its own backup. The preview takes the
backup, and the restore answers "Internal server error". Go's module cache makes such folders, so it is an ordinary
home.

Seen by the builder of brief 194 over HTTP in the dev container, with a file in `Mod/cache` and that folder at mode 0555.
It stops in `tar`, before anything in the home moves. 248 teaches `stageTarExtraction` to unpack such a folder and to
hand the modes to its caller. A restore still has to ask for that and to deal with the folders.

Two later steps of a restore have the same trouble with folders of the old home. Both shown by a small script with
Node on invented folders:

- **Putting newer files back.** `putBackNewer` renames entries out of the old tree
  (`apps/backend/src/modules/backup/backup.service.ts:691-727`). A file can't leave a read-only folder, and a
  read-only folder can't go into another one.
- **Deleting the old tree.** `fs.rm` stops at a read-only folder that holds a file. `discard` only logs that
  (`:640-646`), so a whole copy of the old home would stay on the disk after a restore that worked.

A read-only folder right at the top of the home is a further step, in 275.

## Decisions

All settled. None is open.

- **The restore asks for the modes and gives them as its last step,** after `putBackNewer`, because newer files go
  into those folders too. A stop before that leaves the folders with everything in them and writable. No file is lost
  by it, and the restore is done by then.
- **A failure to give a mode is logged and doesn't fail the restore.** The files are back.
- **`putBackNewer` opens a folder only when a move was refused,** then moves, and gives the moved folder its old mode
  in its new place. This holds for what goes to the Trash as well.
- **`discard` makes folders writable when the delete was refused, and tries again.** It is only called with the
  staging and the rollback folder, which the restore made itself, and it follows no link. When some old files couldn't
  go back, the rollback folder stays whole, as today.
- **The undo file, the swap and the undo don't change.**
- **Stored data stays as it is.** After a restore every old file that the backup doesn't hold is in its place with its
  mode. No file goes that wouldn't go today.

## Files you OWN

- `apps/backend/src/modules/backup/backup.service.ts` (`applyUpload`, `putBackNewer`, `discard`)
- `apps/backend/src/modules/backup/backup.keeps-newer.spec.ts` or a new spec beside it
- `docs/backup.md`: one sentence in "What a restore does with your files" that read-only folders are read-only again
- `.claude/skills/verify-restore/model.json`, only through its script

## Files you must NOT touch

- `apps/backend/src/modules/backup/restore-plan.ts`, `apps/backend/src/db/db.service.ts`
- `apps/backend/src/modules/files/trash.service.ts`, `apps/core/`

## What to do

1. Failing tests with both programs, on an invented home with a file in `Mod/cache` and that folder at 0555: a restore
   of its own backup; the same after a new file and a new read-only folder were put into `Mod/cache`; the same when
   the backup has a file where the home has a read-only folder now.
2. The three changes.
3. Step 3 of the `verify-restore` skill. What runs after the undo file is gone isn't in the model.

## Acceptance

- Over HTTP, against a real backend in the dev container with a throwaway home, the backup of the todo's home restores
  with 200, and `Mod/cache` is 0555 with its file.
- `find` with names, modes, sizes and checksums over the invented home gives the same list before the backup and after
  the restore, apart from the database and the logs.
- Files made after the backup are there, with their modes. No `.imbatranim-restore-` or `.imbatranim-rollback-` folder
  is left.
- `apps/backend/src/modules/backup/backup.cut-short.spec.ts` and
  `apps/backend/src/modules/backup/backup.undo-file.spec.ts` pass unchanged.
- `npm run check` exits 0. Deploy step: `server`, the owner's.
