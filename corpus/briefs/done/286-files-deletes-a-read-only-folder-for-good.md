# Brief 286: Files deletes a read-only folder for good

**Depends on:** 284. Not beside another brief that changes `closed-folder.ts` or the Trash.

**Builder:** Opus: a delete for good can't be taken back.

**Before you start:** run `brief-board guide`.

Filed 2026-12-26 from a note of brief 284's builder and a read-only review of that brief. Stored data stays as it is,
and nothing a person sees changes but that these actions work. Line numbers are from that day.

## Context

Since brief 284 a folder that its owner can't write into can go to the Trash, come back from it and be deleted there.
Two places in `apps/backend/src/modules/files/files.service.ts` still delete with a plain `fs.rm`, which stops at
such a folder. Both were read in the code, and neither was tried.

1. **A delete for good.** `DELETE /api/files` without `trash=1` (`files.controller.ts:223-237`) calls `delete`
   (`files.service.ts:1173-1187`), which uses `fs.rm(abs, { recursive: true })` for a folder. That is the delete of
   every root that has no Trash, and of an app that deletes in a folder it was given.
2. **The clean-up of a folder copy that failed half way.** `copyFolderTo` (`files.service.ts:1129-1144`) deletes the
   half copy with `fs.rm`. If the copy has made a read-only folder by then, the half copy stays, and the answer is the
   error of the clean-up and not the one of the copy.

`removeUnpacked` in `apps/backend/src/modules/files/closed-folder.ts` does what both need: it deletes, and only when
the system refuses it opens the folders that their owner can't use, deletes again, and gives the modes back if that
fails too.

## Decisions

All settled. None is open.

- **Both places delete with `removeUnpacked`.** A link is unlinked as today and never followed.
- **The check of who may delete stays first and as it is** (`check(who, "delete", ...)`). An app deletes no more than
  before: only a folder it may delete, with what is in it.
- **A copy that fails keeps its own error as the answer.** If the half copy still can't be deleted, that goes to the
  server's log.
- **A delete that is refused in part leaves the modes of what stays as they were,** as in the Trash.
- **`draw: no`:** nothing on the screen is new.

## Files you OWN

- `apps/backend/src/modules/files/files.service.ts` (the two places) and a new spec beside its specs for read-only
  folders
- `corpus/wiki/status.md`, `docs/` where it speaks of deleting

## Files you must NOT touch

- `apps/backend/src/modules/files/closed-folder.ts`, `trash.service.ts`, `files.controller.ts`, the words of any
  error
- `apps/frontend/`, `apps/core/`

## What to do

1. Show both over HTTP on a throwaway home: a delete for good of a folder at 0555 with a file in it, and a copy of a
   folder with a read-only folder inside that is made to fail half way. Save the answers, and say which action in
   Files reaches the delete for good.
2. Failing tests, as an ordinary user: the delete for good with a folder at 0555, one at 0000, a read-only folder
   inside a writable one, a link to a read-only folder outside, and a folder of another user inside, where the delete
   is refused and the modes of what stays are as before. Then the copy that fails half way. Each test gives the write
   bit back in its own clean-up.
3. The code, then break each new rule once and see a test fail.
4. The walk of step 1 again.

## Acceptance

- Over HTTP in the dev container, on a throwaway home: the delete for good of a folder at 0555 with a file in it
  answers as for any folder, and the folder is gone.
- A copy that fails half way leaves no half copy, also when the copy held a read-only folder, and answers with the
  copy's own error.
- A link to a read-only folder outside is deleted as a link, and the folder outside is as it was.
- The specs of the Trash, the archive and the backup pass unchanged.
- `npm run check` exits 0.

## Owner steps

- `node cli.ts imbatranim-os server` from vps-deploy.

## Owner decisions

- None. A rare fault, repaired so that stored data stays and nothing on the screen changes (the owner's rule of
  2026-12-24 for such faults).

## Outcome (2026-12-26)

Built as written, 1.814.0. A folder that its owner can't write into is deleted for good like any other, and a copy that fails half way takes
its half copy away with it. Ready for deploy (`server`).

- **Where things are.** `delete` and `copyFolderTo` in `files.service.ts` use `removeUnpacked` from `closed-folder.ts`, which is as it
  was. A half copy that can't be deleted goes to the server's log, and the answer is the copy's own error.
- **What reaches the delete for good** (read in the code): Shift+Delete in Files, and any delete in Files outside the home, where there
  is no Trash. Delete alone goes to the Trash. An app that deletes in a folder it was given comes here too.
- **What reaches the half copy:** a folder pasted beside itself in Files or on the desktop, which gets a name with a number.
- **Tests first.** `files.read-only-folders.spec.ts`, 7 cases, 6 of them red on the old code: a folder at 0555, one at 0000, a
  read-only folder in a writable one, a link to a read-only folder outside, by itself and in such a folder, and two for the half copy.
  The seventh holds the modes of what stays when a delete is refused.
- **Each rule broken once, and seen by a test** (8): the delete that stops at a closed folder, that leaves the folders open, or that
  follows a link; and for the half copy, a clean-up that stops at such a folder, none at all, its error as the answer, its error told
  nobody, and the copy's error lost.
- **Over HTTP in the dev container,** a real backend on a throwaway home on 64 MB of shared memory:

  | What | Before | After |
  | --- | --- | --- |
  | An ordinary folder, for good | 204 | 204 |
  | A folder at 0555 with a file in it | 500, still there | 204, gone |
  | A folder with a read-only one inside | 500, still there | 204, gone |
  | A folder at 0555 in the notes' own root | 500, still there | 204, gone |
  | A link to a read-only folder | 204, the folder as it was | the same |
  | A folder at 2775 with one of another user in a folder at 0555 | 500, every mode as before | the same |
  | A copy of 40 MB with 24 MB free, with read-only folders in it | 500, a half copy stayed | 503, "The disk is full. Free some space and try again.", no half copy |

- **A delete that is refused takes more with it now,** as in the Trash: what lies beside the other user's folder, in a folder that was
  closed, went in the trial and stayed before.
- **The specs of the Trash, the archive and the backup** pass unchanged by this. No guide in `docs/` names a permanent delete, so none changed.

**The full `npm run check`** ran after the last change of code of [277](277-a-failed-restore-keeps-the-uploaded-backup.md) and this
brief, and exits 0, with 2,658 backend tests and 257 end-to-end ones among them. A first run stumbled over an old build that lay in the
test folder, not in the repo, and was stopped. 4 of the 22 test tasks of the second one came from its cache, none of the backend's. The
touched specs ran after each brief.
