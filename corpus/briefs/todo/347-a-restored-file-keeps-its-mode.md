# Brief 347: A restored file has the mode it had

**Depends on:** none. Not beside 343, which changes the same service, and 346, which changes the same spec file.

**Builder:** Sonnet: one option for one of two callers, with tests for both tar programs.

**Before you start:** run `brief-board guide`.

Filed 2026-12-29 from the open todos of this project, after each was read again in the code. Line numbers are from
that day.

## Context

A restore takes the group's right to write away from files and folders: a file with mode 664 came back as 644. A
restore will give each file and folder the mode that the backup holds for it.

From the todo `what-the-briefs-of-2026-12-28-left`. Seen in the walk of the built image. A restore unpacks with the
same code as Extract in Files (`apps/backend/src/modules/archive/archive.service.ts:793`), and that `tar` runs without
`-p` (`:848-854`). So the server's umask, 022, cuts every mode. For Extract that is right, and a spec holds it
(`apps/backend/src/modules/archive/archive.read-only-folders.spec.ts:202`). For a restore it isn't.

A folder that its owner can't write into has its mode set by our own code after `tar`, and that code cuts it by the
umask too (`archive.service.ts:901`).

## Decisions

All settled. None is open.

- **`-p` for a restore only,** by a new option `keepModes` of `stageTarExtraction` that `applyUpload` sets
  (`apps/backend/src/modules/backup/backup.service.ts:628`). `-p` is what `tar` has for this, and both GNU's and
  busybox's take it.
- **Extract keeps the umask,** as `tar` in a shell does for a person.
- **With `keepModes` a read-only folder gets its listed mode whole,** so 575 comes back as 575 and not as 555.
- **Setuid, setgid and sticky are left to `-p`.** A home that had them gets them back. `docs/backup.md` already says
  to restore only a backup that you made or one from somebody you trust.
- **Files that an earlier restore changed stay as they are.** Nothing knows what they had.
- **Files that are newer than the backup and go back into a restored folder** keep their own modes, as today.
- **`verify-restore` watches `backup.service.ts`.** The restore gets no new step on the disk, so only the skill's step
  3 is due.

## Files you OWN

- `apps/backend/src/modules/archive/archive.service.ts` (`stageTarExtraction` and `makeClosedFolders`)
- `apps/backend/src/modules/backup/backup.service.ts` (the one option in `applyUpload`)
- `apps/backend/src/modules/backup/backup.read-only-folders.spec.ts`
- `docs/backup.md`: one line under "What a restore does with your files"
- `.claude/skills/verify-restore/model.json`

## Files you must NOT touch

- `apps/backend/src/modules/archive/archive.read-only-folders.spec.ts`,
  `apps/backend/src/modules/files/closed-folder.ts`, `apps/backend/src/modules/backup/restore-plan.ts`

## What to do

1. A test in `apps/backend/src/modules/backup/backup.read-only-folders.spec.ts`, which runs with both `tar` programs
   and umask 022: files of 664, 600, 640 and 755, folders of 775 and 700, and a read-only one of 575 with a file of
   464 in it. Back up, change them, restore, and compare the whole list of modes. See it fail with GNU's `tar`.
2. The option, in both places that cut a mode.
3. The line in `docs/backup.md`: a file and a folder come back with the mode they had.
4. Follow `verify-restore`: run its model, then its step 3.

## Acceptance

- Every mode of step 1 is the same before and after, with GNU's `tar` and with busybox's.
- The tests of Extract pass unchanged, "takes off what the umask takes off" among them.
- In the built image: a file of 664 and a folder of 775 in the home, a backup, a restore, and `ls -l` in the Terminal
  shows both as they were.
- `npm run check` exits 0. Deploy step: `server`, the owner's.
