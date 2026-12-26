---
name: verify-restore
description: Model-checks a restore of a backup and the start after a stop, so that every old file is in one place at any moment and an undone restore leaves the home as it was. Use before and after a change to restore-plan.ts, to BackupService's applyUpload, swapIn, installDatabase, runUndo, onApplicationBootstrap or claimNotice, or to DbService's onModuleInit, replaceWith or putBack.
---

# Verify a restore

One small TLA+ model of a restore and of the start after it, checked by TLC in every order the steps can happen. The
process may stop after any change on the disk, three times, and the disk may refuse a change, twice, or three times where
a config says so.

A restore moves each entry of the home into `.imbatranim-rollback-…` and the backup's entry from
`.imbatranim-restore-…` into its place, then the database. Before the first move it writes `.imbatranim-undo.json` into
the rollback folder. That file goes as the last step. A start that finds it undoes the restore before the database opens.
Before the undo file goes then, the undo leaves the empty `.imbatranim-undo-notice` in the home, until somebody was told.

Linux moves no read-only folder into another one. So a restore opens such an old folder first, and the undo file has the mode
it had. An undo gives the modes back after its last move, whether it moved the folder or found it in its place.

| Rule in `Restore.tla` | The harm when it breaks |
|---|---|
| `OldOnce`: until the restore is done, every old file is in exactly one place, the home or the rollback folder | The person's only copy is gone |
| `OpenMeansWhole`: an open desktop has every old file in its place and nothing of the backup, unless the restore was done or said that some files could not go back | The person works in a home that is half old and half backup |
| `MineStays`: no start moves what the person made or changed since the desktop opened again | Work done after a failed restore is gone from its place |
| `NewWorkKept`: nothing that the person or a closed start made in a free place is in a folder that a start deletes | New work is deleted with the backup's files |
| `ModesBack`: an open desktop after an undone restore has every old folder with its old mode, unless the folder could not go back or the log says that the disk refused its mode | A folder that the person had closed is open, and nobody knows |
| `NoticeWaits`: as long as nobody was told that a restore was undone, every open desktop has the word | The person thinks the backup is in |

## What it says

Every rule holds for the code as it is, with the database inside an entry that the backup brings (`Restore.today.cfg`)
and beside them (`Restore.today-database-beside.cfg`). With three refusals (`Restore.three-refusals.cfg`) the undo file can
stay although the desktop opens, so the next start does move newer work. It goes into the rollback folder, under a name
that begins with `newer-`. All rules but `MineStays` hold there too. Seven configs each take one rule of the code away:

| Config | Without this | Breaks |
|---|---|---|
| `Restore.no-undo-file.cfg` | the undo file before the first move | `OpenMeansWhole` |
| `Restore.database-not-kept.cfg` | the old database staying until the undo file goes | `OldOnce` |
| `Restore.copy-goes-first.cfg` | the staged copy staying as long as the undo file is there | `MineStays` |
| `Restore.undo-file-stays.cfg` | the undo file going when the restore undid itself, also after a step that failed | `MineStays` |
| `Restore.newer-in-staging.cfg` | newer work going beside the old files, and not to the staged copy | `NewWorkKept` |
| `Restore.notice-in-memory.cfg` | the notice's file, so that only the start that did the undo has the word | `NoticeWaits` |
| `Restore.modes-of-moved-alone.cfg` | the modes going back also where the undo moved nothing | `ModesBack` |

What it leaves out: what the person does while a restore runs, an entry that comes or goes between the undo file and its
move, the rows in the database's log (`replaceWith` writes them into the file before it moves that), the order in which
a power cut loses changes that were not synced (the code syncs the restored files before the undo file is written, then
the undo file and the folders, and the end of the backup's sessions before the undo file goes), and four refusals in one
restore. `NewWorkKept` is about a free place. A change inside an entry of the backup, before that entry is out of the
home again, goes away with it: the disk doesn't tell the two apart. In an open desktop that takes three refusals.
Two more cases are outside the rule: an entry of the backup, or its staged copy, that somebody deletes and makes anew
before the undo, and rows written to the backup's database while the undo file is still there.
`ModesBack` is about the old folders' modes alone. A mode that the person gives such a folder while an undo file that could
not go is still there, goes back to the old one at the next start. A newer folder that somebody closes while no desktop is
open stops the undo, and the desktop stays closed.
`NoticeWaits` is about a disk that took the notice's file. A full one may not, and the undo goes on without it.

## Run it

The vendored house style has no `check-models.mjs` before 1.11.0. Until then the script comes from the personal-skills
plugin's `house-style/bin/`, run from this repo's root:

```sh
node <the plugin>/house-style/bin/check-models.mjs run verify-restore
npm test -w apps/backend -- backup.cut-short backup.undo-file
```

The first needs Java 11 or later and takes seconds. The second runs in the dev container. `backup.cut-short.spec.ts` ends
a real process after each change on the disk, in the restore and in the undo, and compares the home and the database with
a copy from just before. `backup.undo-file.spec.ts` has the cases where the disk refuses a change.

## When you change the code

1. Change the model in the same way. The comment over each action names its function, and one action is one change on the
   disk. A new change on the disk is a new action, with a stop possible after it.
2. Run both commands. Read a broken rule's path with `/statechart`, then find each of its steps in the code. If a step
   can't happen there, the model is wrong. If every step can, it is a bug, and a test shows it.
3. `check-models.mjs sync verify-restore` records the files' contents in `model.json`, once every run gives its recorded
   result. Run it only after steps 1 and 2.

A change to what a backup leaves out, to the checks of an archive or to `putBackNewer`, which runs after the undo file is
gone, needs only step 3.
