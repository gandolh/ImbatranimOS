# Brief 364: A late undo starts with the newest restore, and keeps an older file put there since

**Depends on:** 363. It changes the same file and the same skill.

**Builder:** Opus: it decides which of a person's files an undo keeps.

**Before you start:** run `brief-board guide`.

Filed 2026-12-29 from the open todos of this project, after each was read again in the code. Line numbers are from
that day.

## Context

When a start undoes a restore that was cut off, three rare things can go wrong. Two unfinished restores are undone in
the order of their folders' names, a second undo can be missing from the system log, and a file that somebody put into
the home with an old date can be deleted with the backup's files. Each gets its small repair.

There is no todo card here. Builders noted them on 2026-12-28. Read in the code, not seen in a run. All of it is in
`apps/backend/src/modules/backup/restore-plan.ts`.

- **The order.** `undoCutShortRestores` takes the folders as the disk lists them (line 244). Two are there when a
  failed restore couldn't delete its undo file and a later one was cut off. Undoing the older one first puts its files
  where the newer one's belong.
- **The log line.** `leaveNotice` makes the notice's file with "wx" (line 210), which fails when an earlier undo left
  one that nobody has read. The file keeps the older time. A start that then stops before its log line leaves it out
  for good, because `isUndoLogged` (`apps/backend/src/modules/backup/backup.service.ts:262`) finds the first undo's
  line and takes it for this one.
- **The old date.** `hasChanged` (line 291) asks for an entry right in the home only whether its content changed after
  the undo file was written. A file copied there with its times, as `cp -p` does, has an older one. It goes to the
  staging folder, which the start deletes.

## Decisions

All settled. None is open.

- **The newest undo file first,** by the time the file was written. A folder whose time can't be read ends the undo as
  any other failed step does today.
- **The notice's file gets the present time when it is there already.** Only a plain file does. Something else of that
  name stays as it is, as today, and a disk that refuses changes nothing about the undo.
- **The undo file holds, for each entry of the backup, its file number, size and time as it lay in the staging
  folder.** An entry in the home that differs in any of the three counts as changed. A move keeps all three.
- **They are written as text,** because the numbers can be larger than JSON's are exact.
- **The folder that holds the database is compared by its number alone.** The restore writes the database into it,
  which changes its time and maybe its size. `.imbatranim` isn't asked at all, as today.
- **Below an entry the rule stays:** the time of the last change says it, and `cp -p` can't set that one.
- **An undo file without the three works as today.** So one from an older version is still undone.
- **A disk that gives a file another number after a restart** makes an untouched entry count as changed. It then lies
  under `newer-` in the rollback folder and isn't deleted. That is the safe side.
- **The comment on `restoreUndone`** (`apps/backend/src/db/db.service.ts:31`) says what it is: this start undid at
  least one restore that the person has to be told about.
- **Stored data stays as it is.** Only the restore's own work file gets one more field for each entry.

## Files you OWN

- `apps/backend/src/modules/backup/restore-plan.ts`, `apps/backend/src/modules/backup/backup.undo-file.spec.ts`
- `apps/backend/src/db/db.service.ts`: the one comment
- `.claude/skills/verify-restore/SKILL.md`, `.claude/skills/verify-restore/model.json`

## Files you must NOT touch

- `apps/backend/src/modules/backup/backup.service.ts`, `apps/backend/src/modules/archive/`, `apps/core/`

## What to do

1. Read the skill `verify-restore` and start with the model. Its `Changed` already says that every change of an entry
   counts, so the code comes closer to it and no action changes. It has one restore and no log line, so the order and
   the line are for tests alone. If you find that an action has to change, change it first and run it.
2. Write the tests in `backup.undo-file.spec.ts` and see them fail:
   - two folders with undo files, whose names sort the other way round than their times: the home is as it was before
     the older restore
   - two undos, nobody asks for the notice, and the second start stops before its line: the next start writes it, and
     there are two lines
   - with something else at the notice's name, it is untouched
   - with the desktop off, an old file goes over an entry with `cp -p`, and another one takes an entry's place with
     `mv`: after the undo both lie under `newer-`
   - the same with an undo file without the new field: as today
   - an entry that only moved goes to the staging folder as before, also a folder, a link and the folder with the
     database
3. The three repairs and the comment.
4. In `SKILL.md`, the paragraph about four refusals names an entry put right in the home with an old time as a gap.
   Take that out and leave the two that stay.
5. Run the model, then `check-models.mjs sync verify-restore`.

## Acceptance

- The tests of step 2 pass. `backup.cut-short.spec.ts` and the older tests of `backup.undo-file.spec.ts` pass
  unchanged.
- `node vendor/house-style/bin/check-models.mjs run verify-restore` gives every recorded result.
- `npm run check` exits 0. Deploy step: `server`, the owner's.

## Outcome (2026-12-30)

Built as decided. Nothing is open. Deploy step: `server`, the owner's.

- **The newest restore is undone first.** The start reads the times of all undo files before it moves anything, so with
  one that can't be read nothing moves at all. Before, two restores whose folders' names sorted that way lost the owner's
  old folder: the older undo put it back, and the newer one took it for the backup's and sent it to the staging folder.
  Seen on the old code: after the start the old letter was nowhere in the home.
- **The notice's file gets the present time** when an earlier undo left it. Something else of that name keeps even its
  times, and a disk that refuses the new time ends nothing.
- **The undo file holds `staged` for each entry:** `number`, `size` and `time` in nanoseconds, all as text. They take the
  place of the question about the content's time. So an untouched file of the backup with a date in the future now goes
  with the backup's files, where it used to be kept under `newer-`. An undo file in which `staged` is damaged keeps the
  desktop closed, like every other damage.
- **An undo file of an older version** is undone as before, and so it still loses a file put there with an old date. That
  can only be a restore from before this version was installed. It is in the skill.
- **The model has no change.** All 18 results were the same before and after, and the skill's list of gaps is one shorter.
  It said that only the last two gaps are there for a change from outside the container. That holds for a change in
  `.imbatranim` too, so it says "both" for the two that stay.
- **Tests.** Those about the order and about what counts as changed run real restores, held right before their last step.
  So the file numbers are the disk's own. 15 of the 20 new tests in `backup.undo-file.spec.ts` failed on the old code. The
  other five guard what already held. Then 17 rules were taken out of the new code, one after the other, and a test saw
  each; the five failed there too. Four of the 20 are rows in the table of damaged undo files. The older tests are as they
  were.
- **`copyOf` in `backup.cut-short.spec.ts`** writes the copy's file numbers into the undo file, because `cp -a` gives every
  file a new one. What the spec checks is unchanged, and the tests that stop a restore itself use no copy.
- `docs/backup.md` also says now that a restore stopped after its last move is finished and not undone (brief 363).

Checks: all specs of `src/modules/backup` (313 passed; the one failure is the known one with this machine's `tar`, in
`backup.links.spec.ts`), `missing-database.e2e-spec.ts`, the 18 model runs, `check:fast`, Prettier on the changed files,
`check:conventions` and `corpus/lint.sh`. The full gate was the controller's.

Not checked here: the dev container and the built image, and a file system that gives files other numbers after a restart.
There an untouched entry should end under `newer-`.
