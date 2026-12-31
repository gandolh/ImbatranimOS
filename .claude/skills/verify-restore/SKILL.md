---
name: verify-restore
description: Model-checks a restore of a backup and the start after a stop, so that every old file is in one place at any moment, an undone restore leaves the home as it was, one that is done gets finished, and somebody hears of files that could not go back. Use before and after a change to restore-plan.ts, to BackupService's apply, applyUpload, swapIn, installDatabase, runUndo, putBackNewer, finishRestore, onModuleInit, onApplicationBootstrap or claimNotice, or to DbService's onModuleInit, replaceWith or putBack.
---

# Verify a restore

One small TLA+ model of a restore and of the start after it, checked by TLC in every order the steps can happen. The
process may stop after any change on the disk, three times, and the disk may refuse a change, twice, or three times where
a config says so.

A restore moves each entry of the home into `.imbatranim-rollback-…` and the backup's entry from
`.imbatranim-restore-…` into its place, then the database. Before the first move it writes `.imbatranim-undo.json` into
the rollback folder. A start that finds it undoes the restore before the database opens. The last step gives that file its
other name, `.imbatranim-undo-done.json`: from then on the restore is done, and no start undoes it. Before its first move,
the undo leaves the empty `.imbatranim-undo-notice` in the home, until somebody was told.

A restore that failed undoes itself, and its undo file goes. When the disk refuses that and the desktop goes on, the restore
leaves the empty `.imbatranim-undo-open` beside the undo file: from then on, the person works. An undo with that mark puts
whatever lies in the place of an old entry into the rollback folder, under a name that begins with `newer-`, the backup's
database with its log too. Without the mark, the undo asks the disk. A backup's entry goes to the staging folder, which the
start deletes, only when it has the file number, the size and the time that the undo file holds for it, and nothing below it
changed after that file was written. The folder that holds the database and `.imbatranim` are told by their number alone,
because the restore and the server write there themselves, and `.imbatranim` goes there only when the old one is in the
rollback folder. An undo with the mark that has nothing to move leaves no notice, because the failed restore told how it
ended.

A restore that is done still puts back what only the old files have, gives the backup's read-only folders their modes,
writes its line in the system log and deletes the old files, then the done file and the empty folder. A start that finds
the done file does all of it again, before the data moves. Each step looks at the disk, so that start may be cut off too.
When the disk refuses to delete the done file, the restore leaves the mark beside it. A start that finds both moves
nothing and deletes the two, because what is missing in the home may be what the person deleted. A start that can't read
the done file leaves the mark as well.

Files that could not go back stay in the rollback folder, and the person is told: by the restore's answer, or by the next
desktop when the answer never came or a start finished the restore. Until then the empty `.imbatranim-undo-kept` lies in that
folder, or `.imbatranim-undo-kept-failed` when the restore failed, from before the done file or the undo file goes. A start
that puts everything back takes it away. A restore that is done takes away the notice of an earlier undo that nobody has
read, and an earlier failure gets the name of the first file, so that no desktop says that the last restore failed or was
undone. The words wait in a row, one for each folder, and `claimNotice` gives one at a time. The file of a word goes once the answer
with it has left, for the restore's own answer and for a desktop's. An answer that was lost counts as none, and the word
waits on.

Linux moves no read-only folder into another one. So a restore opens such an old folder first, and the undo file has the mode
it had. An undo gives the modes back after its last move, whether it moved the folder or found it in its place.

| Rule in `Restore.tla` | The harm when it breaks |
|---|---|
| `OldOnce`: until the restore is done, every old file is in exactly one place, the home or the rollback folder | The person's only copy is gone |
| `OpenMeansWhole`: an open desktop has every old file in its place and nothing of the backup, unless the restore was done or said that some files could not go back | The person works in a home that is half old and half backup |
| `MineStays`: no start moves what the person made or changed since the desktop opened again, or brings back what they deleted | Work done after a restore is gone from its place |
| `NewWorkKept`: nothing that the person or a closed start made, or changed in what the backup brought, is in a folder that a start deletes, and no old database goes over it | New work is deleted with the backup's files |
| `ModesBack`: an open desktop after an undone restore has every old folder with its old mode, unless the folder could not go back or the log says that the disk refused its mode | A folder that the person had closed is open, and nobody knows |
| `DoneMeansFinished`: an open desktop after a restore that is done has back what only the old files had, and the backup's folders are closed, unless something could not go back or the log says that the disk refused a mode | Newer files lie in a hidden folder, and only the log says so |
| `NoticeWaits`: as long as nobody was told that a restore was undone, every open desktop has the word | The person thinks the backup is in |
| `NoticeTrue`: a desktop has the word only when a restore was cut short or a start moved something back, and no restore was done since, unless the disk refused to delete the notice then | The person hears of an interruption that never was, or that the old files are there when the backup's are |
| `KeptWaits`: as long as nobody was told that some files could not go back, every open desktop has the word with their folder | The person's newer files lie in a hidden folder, and only the log says so |
| `KeptTrue`: a desktop has that word only when some could not go back | The person looks for files that are in their place |

## What it says

Every rule holds for the code as it is, with the database inside an entry that the backup brings (`Restore.today.cfg`)
and beside them (`Restore.today-database-beside.cfg`). With three refusals (`Restore.three-refusals.cfg` and
`Restore.three-refusals-database-beside.cfg`) an entry of the backup can stay in its place although the desktop opens, and
the undo file too, so the next start does move newer work. It goes into the rollback folder. There somebody may also delete
the staged copy by hand, and the disk may refuse the mark, so that the notice comes as after a stop. All rules but
`MineStays`, `NoticeTrue` and `KeptTrue` hold in both. After a restore that is done, the same three refusals are a file that
can't go back, the done file and its mark: then the next start can bring back an old file that the person deleted. Or the
disk refuses to move a file back, and at the next start, which can, to delete the word about it and the old files: then the
word still comes, and the folder it names is there. Seventeen configs each take one rule of the code away, and an eighteenth takes away
the two about newer work together:

| Config | Without this | Breaks |
|---|---|---|
| `Restore.no-undo-file.cfg` | the undo file before the first move | `OpenMeansWhole` |
| `Restore.database-not-kept.cfg` | the old database staying until the undo file goes | `OldOnce` |
| `Restore.copy-goes-first.cfg` | the staged copy staying as long as the undo file is there | `MineStays` |
| `Restore.undo-file-stays.cfg` | the undo file going when the restore undid itself, also after a step that failed | `MineStays` |
| `Restore.newer-in-staging.cfg` | newer work going beside the old files, and not to the staged copy | `NewWorkKept` |
| `Restore.notice-in-memory.cfg` | the notice's file, so that only the start that did the undo has the word | `NoticeWaits` |
| `Restore.notice-after-moves.cfg` | the notice being there before the first move | `NoticeWaits` |
| `Restore.notice-for-nothing.cfg` | an undo with the mark saying nothing when it moves nothing | `NoticeTrue` |
| `Restore.modes-of-moved-alone.cfg` | the modes going back also where the undo moved nothing | `ModesBack` |
| `Restore.no-mark.cfg` | the mark that the desktop went on | `NewWorkKept` |
| `Restore.disk-not-asked.cfg` | the question to the disk when there is no mark | `NewWorkKept` |
| `Restore.newer-work-not-looked-for.cfg` | the mark and that question | `NewWorkKept` |
| `Restore.no-done-file.cfg` | the undo file's other name, so that it goes as the last step | `DoneMeansFinished` |
| `Restore.done-file-without-mark.cfg` | the mark beside a done file that could not go | `MineStays` |
| `Restore.kept-word-in-memory.cfg` | the file that says that nobody was told yet what could not go back | `KeptWaits` |
| `Restore.earlier-notice-stays.cfg` | a restore that is done taking away the notice of an earlier undo | `NoticeTrue` |
| `Restore.one-word-alone.cfg` | a place for each of two words that wait | `NoticeWaits` |
| `Restore.word-before-answer.cfg` | the file of a word staying until the answer with it has left | `NoticeWaits`, and `KeptWaits` when that is the only rule |

The last four are how the code was until 2026-12-31. The model let the first three of them pass, because it took `kept` for
"was told", also after a stop, and began without an earlier notice. It let the fourth pass, because the answer and the
file's end were one step.

What it leaves out: what the person does while a restore runs, an entry that comes or goes between the undo file and its
move, the rows in the database's log (`replaceWith` writes them into the file before it moves that), the order in which
a power cut loses changes that were not synced (the code syncs the restored files before the undo file is written, then
the undo file and the folders, and the last writes to the backup's database before the undo file goes), and four refusals
in one restore. The fourth can be the mark's, and then `NewWorkKept` has two gaps: what changed in `.imbatranim`, and the
rows written to the backup's database. Both are there for a change from outside the container too, which leaves no mark.
That the database and its log lie in one folder after a stop between the two is a test's, not the model's. So are two
restores that both left an undo file, where the newest is undone first, and the folders of two restores that both wait to be
told. And so is an undo file that says nothing about the backup's entries, of an older version or of no restore at all: such
an entry can't be told from the person's, so it goes beside the old files, and the rollback folder stays. No model shows
that unpacking an archive can't write such a file, or that the Trash puts none back: `archive.work-names.spec.ts` and
`trash.service.spec.ts` do. An answer has left when the system took all of it. Whether it came through the network, nobody
knows: `backup.followed-restore.spec.ts` has the connection that is gone before.
About a restore that is done it leaves out: the log's line, which comes once; the record that the Trash writes before its
file moves, which a start deletes when it is alone; a done file that is damaged or can't be read; and a start whose database
stays closed, which finishes nothing. They are tests' alone. One gap stays: a read-only folder deep in the old files, or one
that goes to the Trash, is open while it moves (`takeOut`), and a stop in that moment leaves it open. And when somebody
writes a file from outside the container, after the stop and at the name of a newer one, theirs stays and the newer one is
deleted with the old files.
`ModesBack` is about the old folders' modes alone. A mode that the person gives such a folder while an undo file that could
not go is still there, goes back to the old one at the next start. A newer folder that somebody closes while no desktop is
open stops the undo, and the desktop stays closed.
`NoticeWaits` is about a disk that took the notice's file. A full one may not, and the undo goes on without it. The line in
the system log, which the next start writes when the first one stopped before it, and something else of the notice's name are
tests' alone.

## Run it

```sh
node vendor/house-style/bin/check-models.mjs run verify-restore
npm test -w apps/backend -- backup.cut-short backup.undo-file backup.followed-restore
```

The first needs Java 11 or later and takes seconds. The second runs in the dev container. `backup.cut-short.spec.ts` ends
a real process after each change on the disk, in the restore, in the undo and in the start that finishes a restore. It
compares the home and the database with a copy from just before, or, once the restore is done, with one that nobody
stopped. `backup.undo-file.spec.ts` has the cases where the disk refuses a change, and those where somebody worked on
before the undo or beside the done file. `backup.followed-restore.spec.ts` has two restores that both have something to tell.

## When you change the code

1. Change the model in the same way. The comment over each action names its function, and one action is one change on the
   disk. A new change on the disk is a new action, with a stop possible after it.
2. Run both commands. Read a broken rule's path with `/statechart`, then find each of its steps in the code. If a step
   can't happen there, the model is wrong. If every step can, it is a bug, and a test shows it.
3. `check-models.mjs sync verify-restore` records the files' contents in `model.json`, once every run gives its recorded
   result. Run it only after steps 1 and 2.

A change to what a backup leaves out or to the checks of an archive needs only step 3. One to `putBackNewer` starts with the
model like any other: a start runs it too, and it must not bring back what the person deleted.
