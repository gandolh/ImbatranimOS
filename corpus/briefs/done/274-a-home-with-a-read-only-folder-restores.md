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

## Outcome (2026-12-26)

Built as written, 1.805.0. A home with read-only folders comes back from its own backup, and those folders are read-only again.
Ready for deploy (`server`).

- **Where things are.** `applyUpload` asks `stageTarExtraction` for open folders and gives their modes after `putBackNewer`, the
  deepest first. `takeOut` in `backup.service.ts` moves one thing out of the old tree, for its place in the home and for the
  Trash. Only on `EACCES` does it open the folder around it, and the thing itself if that is a folder, and both get their old
  modes after the move, also when the second try fails. `discard` uses `removeUnpacked`. `giveMode`, `openFolder` and
  `removeUnpacked` are exported from `archive.service.ts`; `openFolder` returns the mode that the folder had.
- **A fault of [brief 248](248-an-archive-with-a-read-only-folder-unpacks.md), found and repaired here.** `removeUnpacked` left
  its folder behind now and then. `fs.rm` reports the first folder that it can't write into while it still deletes other parts of
  the tree, so the walk that opens the folders met one that was just gone, and stopped. In 600 tries on a small tree with nothing
  else to do, it stopped in 599. It passes over what is gone now: 600 of 600 deleted. Extract uses the same function.
- **Tests first.** `backup.read-only-folders.spec.ts`, 9 cases with GNU `tar` and with busybox, all 18 red on the old code: the
  home's own backup; a new file, a new link and a new read-only folder since; a read-only folder where the backup has a file, and
  the other way round; an old file that can't go back, where the kept folder stays whole with its modes; a mode that can't be
  given; a link to a read-only folder outside the home, which stays as it is; a restore that is undone; an unpacked copy left by
  a stop, cleared away at the next start; and a folder at mode 0000 with a read-only one in it. Lists have names, modes, sizes and
  checksums.
- **Each rule broken once, and seen by a test** (17): folders not opened for `tar`, modes given before the newer files, no modes,
  the outer folder first, a mode that fails the restore, in `takeOut` either folder not opened or not closed again, the mode given
  at the old place, a newer file or a thing for the Trash moved the old way, the delete that stops, a link followed in either
  place, the old mode lost, and the walk that stops at what is gone. A link in the old tree got its break through at first; the
  folder outside has a second one in it now.
- **Over HTTP in the dev container,** a real backend on a throwaway home of 1,633 rows with `Mod/cache` and a made-up
  module cache like Go's, 1,500 files. Before, with the image's busybox: 500, "Internal server error". After, with busybox and with
  GNU `tar`: 200, the list of
  names, modes, sizes, checksums and links is the same as before the backup, and `Mod/cache` is 555 with its file. With a new file
  and new read-only folders in it since: 200, all of them there with their modes, the folder in the place of a file is in the
  Trash, and no working folder is left.
- **The model of the restore** holds as recorded in all nine runs. What this brief adds comes after the undo file is gone.
- **`backup.cut-short.spec.ts` and `backup.undo-file.spec.ts`** pass unchanged.
- **What it shows in the Trash.** A read-only folder there can't be deleted or taken out: both answer 500. That was so for a
  folder with a read-only one inside it. Now a restore can put one there, by this brief's decision that it keeps its mode, and
  `trash.service.ts` was not to be touched: [a todo](../../todos/the-trash-keeps-a-read-only-folder-for-good.md).
- A read-only folder at the top of the home still stops a restore, and everything is put back:
  [brief 275](../todo/275-a-read-only-folder-at-the-top-of-the-home-restores.md).

**The full `npm run check`** ran after the last change of [272](272-a-failed-unpacking-says-why-and-not-its-command.md),
[273](273-a-backup-with-long-file-names-can-be-read.md) and this brief, and exits 0, with 2,568 backend tests and 257 end-to-end
ones among it. A first run failed in lint, format and conventions on an old build that lay in the test folder, not in the repo. The
second took the tests that hadn't changed from its cache. The new spec then passed 14 times in a row.
