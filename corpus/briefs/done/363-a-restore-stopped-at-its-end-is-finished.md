# Brief 363: A restore stopped at its last step is finished at the next start

**Depends on:** none

**Builder:** Opus: a modelled flow, and a start that moves a person's files.

**Before you start:** run `brief-board guide`.

Filed 2026-12-29 from the open todos of this project, after each was read again in the code. Line numbers are from
that day.

## Context

A restore ends with two steps: it puts back the files that are newer than the backup, and it closes the read-only
folders again. When the machine stops just before them, no later start does them. The newer files then stay in a
hidden folder in the home, and only the system log says so.

There is no todo card here. A builder noted it on 2026-12-28. Read in the code, not seen in a run.

- `applyUpload` deletes the undo file (`apps/backend/src/modules/backup/backup.service.ts:665`). From there on the
  restore counts as done. After that come `putBackNewer` (line 683), the modes of the backup's read-only folders
  (`closeFolder`, line 686) and the line in the system log (line 689).
- A start that finds no undo file has nothing to go by. It leaves the rollback folder and logs "An earlier restore
  left files behind." (line 256).
- What stays behind is what a backup doesn't hold: files made since, the Trash, the Browser's key and the installed
  apps' builds. The apps then say "Its build is missing", and the read-only folders stay open.

## Decisions

All settled. None is open.

- **The undo file isn't deleted at that point, it is renamed** to `.imbatranim-undo-done.json`, in the same folder.
  That is one change on the disk, as today's delete is, so there is still one moment at which the restore becomes
  done. When the rename fails, the restore undoes itself as it does today.
- **The undo file has everything from the start:** beside the entries, the modes of the backup's folders
  (`folderModes`) and the backup's date for the log line. Both fields are optional when read, so an undo file of an
  older version works as today.
- **The done file is checked like the undo file.** A path in it is relative, has no `..` and lies in the home. A done
  file that can't be read ends nothing: the desktop opens, the folder stays, and the log names it as today.
- **The restore deletes the done file** after the modes and the log line, before it answers and before it deletes the
  rollback folder.
- **A start that finds a done file does the same steps in the same order:** newer files, modes, log line, done file,
  rollback folder. Each step looks at the disk, so a start that is cut off itself is finished by the next one.
- **It runs in `onModuleInit` of `BackupService`.** The global modules come first there, so the undo and the database
  are through. The data moves run later, in `onApplicationBootstrap`. They must not come first: a move writes an app's
  file when there is none, and the person's newer one would then have no place and be deleted with the old files.
- **Only with an open database and no undo file left in the home.** Otherwise the old files may still be needed, and a
  later start does it.
- **`putBackNewer` passes over the done file and the mark.** Its walk takes everything at the top of the rollback
  folder, so both names join `replaced` (line 850).
- **When the disk refuses to delete the done file,** the restore leaves the mark that exists for this
  (`markOpenDesktop`, `apps/backend/src/modules/backup/restore-plan.ts:141`). A start that finds the mark beside a
  done file only deletes the two. The person has worked since, and a file they deleted must not come back.
- **What a person hears:** nothing when all went back. When some files couldn't, the next desktop says today's
  sentence, "Restore complete" with "Some newer files could not go back." and the folder (`tellNextDesktop`, line
  294). No new words.
- **One gap stays and goes into the skill's list:** a stop in the moment in which `takeOut` has a read-only folder
  deep in the old files open leaves that folder open.
- **Stored data stays as it is.** Only the restore's own work file gets two more fields.

## Files you OWN

- `.claude/skills/verify-restore/`: the model, its configs, `SKILL.md` and `model.json`
- `apps/backend/src/modules/backup/restore-plan.ts`, `apps/backend/src/modules/backup/backup.service.ts`
- `apps/backend/src/modules/backup/backup.cut-short.spec.ts`,
  `apps/backend/src/modules/backup/backup.undo-file.spec.ts`,
  `apps/backend/src/modules/backup/backup.keeps-newer.spec.ts`,
  `apps/backend/src/modules/backup/backup.read-only-folders.spec.ts`
- `apps/backend/test/fixtures/stopped-restore.ts`: the new hook, in Nest's order

## Files you must NOT touch

- `apps/backend/src/db/db.service.ts`, `apps/backend/src/modules/archive/`, `apps/backend/src/modules/files/`,
  `apps/backend/src/modules/app-data/`, `apps/core/`

## What to do

1. Read the skill `verify-restore` and start with the model. After `Forget` the restore has actions for the newer
   files, for the modes and for the done file that goes, each with a stop possible after it and a refusal. A start has
   the same ones.
2. Add one rule: an open desktop after a restore that is done has back what only the old files had, and the backup's
   folders are closed, unless it was told that something couldn't go back or the log says that the disk refused a
   mode. Add two configs that each take one thing away: without the done file the new rule breaks, and without the
   mark beside a done file that stayed `MineStays` breaks. All today's results stay. Run the model before you write
   code.
3. Write the tests and see them fail:
   - `backup.cut-short.spec.ts` stops today three changes after the last step (line 159). Let it stop after every
     change up to the end. After each stop the next start gives the home of a restore that nobody stopped: names,
     contents and modes. The Trash's date is left out of that comparison.
   - The same for a start that finishes and is cut off itself, after each of its changes.
   - An app's data file that is newer than a backup from before the data moves is still there after such a start. This
     test runs the real data moves.
   - The done file can't be deleted: the mark is there, and the next start moves nothing that was made or deleted
     since.
   - One newer file can't go back at such a start: today's sentence comes once, and the folder stays.
   - A damaged done file, one with `..` in a path, and an undo file without the new fields.
4. The code, then the constant `LAST_STEP` of the spec, which names the delete today.
5. In `SKILL.md`: the new rule, the two configs, the gap, and the last paragraph. It says that a change to
   `putBackNewer` needs no change of the model, and that is no longer so.
6. `check-models.mjs sync verify-restore`, last.

## Acceptance

- `node vendor/house-style/bin/check-models.mjs run verify-restore` gives every recorded result, the two new configs
  included.
- The tests of step 3 pass, and the stops before the last step give the same results as today.
- After a restore that nobody stopped the home has no name that begins with `.imbatranim-undo`, `.imbatranim-restore-`
  or `.imbatranim-rollback-`.
- `npm run check` exits 0. Deploy step: `server`, the owner's.

## Outcome (2026-12-30)

Built as decided, with one step put before another. The undo file gets its other name as the last step, and a start that
finds it brings the newer files back, closes the backup's folders, writes the line in the log and clears up. Deploy step:
`server`, the owner's.

- **The old files go before the done file, not after it.** In the brief's order a stop between the two leaves the old files
  in their hidden folder, and no start can tell any more whether they are needed. The tests of step 3 failed at exactly that
  stop when the order was tried. So the files go first, then the done file, then the empty folder. When the done file can't
  go, nothing is left beside it, unless a file could not go back.
- **The mark also comes when a start can't read the done file.** The desktop opens then and the person works. A later start
  that can read it again would otherwise bring back what they deleted. So a damaged done file goes at the start after that,
  and the folder with the old files stays and is named in the log, as today.
- **When the folder can't be written out after the renaming,** the file gets its first name back and the restore undoes
  itself. When the disk refuses that too, the restore stays done, because a start goes by the name.
- **The Trash writes a file's record before the file moves.** A stop between the two left a record without a file, and the
  next start took a second name for the same file. That start now deletes such a record first, if the restore wrote it.
- **The log's line comes once:** a start looks for one since the undo file was written.
- **The model** has nine new steps for the end of a restore and the start that finishes one, one for the name that goes
  back and one for a person who deletes something, the rule `DoneMeansFinished` and two configs. All 16 results of before
  stay, and the new configs break the rules that the brief names. Every new step is reached in a run.
- **Tests.** `backup.cut-short.spec.ts` ends a real process after each change, up to the last one, in the restore and in
  the start that finishes it, on three homes. Its fixture now sees a mode that is given through a file handle, too. On the
  old code all six new tests there failed. Twelve rules, the place of the data moves among them, were then taken away one
  after the other, and a test saw each. `backup.kept-upload.spec.ts` isn't in the brief's list: it refused the delete that is a renaming now.
  `backup.keeps-newer.spec.ts` and `backup.read-only-folders.spec.ts` pass unchanged.
- **Walked** natively at 1280x800, with the built desktop and backend as an ordinary user: the server ended itself with
  SIGKILL right after the last step of a real restore. After the next start the files made since and the Trash were back, a
  read-only folder was closed again, nothing hidden was left and nothing was said. With a file that the
  user may not move, the desktop said "Restore complete. Some newer files could not go back." and the folder.
- **What stays:** the gap that the brief names, for a folder on its way to the Trash too. And a file that somebody writes
  from outside the container after the stop, at the name of a newer one, stays, and the newer one goes with the old files.
  Both are in the skill.

Checks: all specs of `src/modules/backup` (293 passed; the one failure is the known one with this machine's `tar`, in
`backup.links.spec.ts`), `missing-database.e2e-spec.ts`, the 18 model runs, `check:fast`, Prettier on the changed files,
`check:conventions` and `corpus/lint.sh`. The full gate was the controller's.

Not checked here: the dev container and the built image, and a real power cut, which can lose what was not written out yet.
