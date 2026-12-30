# Brief 339: A note takes its first picture after a reload without a dialog

**Depends on:** none

**Builder:** Opus: it decides who may write into a folder.

**Before you start:** run `brief-board guide`.

Filed 2026-12-29 from the open todos of this project, after each was read again in the code. Line numbers are from
that day.

## Context

Notepad puts a pasted picture into the folder `assets/` beside the note. After a reload that works only when the
folder is there already. For a note without one, the first picture opens the save dialog. It will go into `assets/`
without a dialog, as it does before the reload.

From the todo `what-the-briefs-of-2026-12-28-left`. When the desktop opens a note, its window is given `assets/` also
when that folder isn't there yet (`apps/backend/src/modules/files/grants.controller.ts:166-172`), and the first upload
makes it. `POST /api/files/grants/again`, which a window calls after a reload, gives it back only when it is there
(`:187-190`). So the upload answers 403, and Notepad opens "Save the image"
(`apps/add-ons/notepad/src/components/NoteEditor.tsx:528`). Read in the code, and named as left in brief 335's
outcome.

## Decisions

All settled. None is open.

- **The same condition in both calls:** nothing is there, or a real folder is there. A link or a file in its place
  gives nothing, as today.
- **It is covered by the owner's yes of 2026-12-27 to brief 335:** the window gets back what it had, with leave to add
  pictures. The old window did hold this grant, for a folder that wasn't there yet.
- **Every other check stays:** the newest `assets` grant of that window and app, directly in the folder that the same
  call gives back, the note's folder still there, neither folder another app's, and the user's own call.
- **A folder that was removed since counts as not there yet,** so the next picture makes it again, as after opening
  the note from Files. The row "is gone" of the end-to-end table says the opposite today and becomes a test of the new
  rule.
- **The grant makes no folder.** It appears with the first picture.
- **Stored data stays as it is.** No migration. One row is added for the new window, as today for a note that has the
  folder.

## Files you OWN

- `apps/backend/src/modules/files/grants.controller.ts` (`again` and the comment at the top of the file),
  `apps/backend/test/file-grants.e2e-spec.ts`
- `corpus/wiki/decisions-sessions-and-weight.md`: the line that says such a note gets no folder back

## Files you must NOT touch

- `apps/add-ons/notepad/`, `apps/core/src/system/fileGrants.ts`, `apps/backend/src/modules/app-identity/`,
  `apps/backend/src/db/`

## What to do

1. The end-to-end tests, seen to fail: a note without `assets/`, the call, then an upload into it that makes the
   folder, and the same with an `assets/` that was removed after the note was opened.
2. The other four rows of that table (a link, a file, another app's `assets/`, another app's folder around it) stay as
   they are.
3. The condition, shared by the two calls, and the comment.

## Acceptance

- After the call the upload answers 201 and the file lies in `assets/`. A second window that comes back from the first
  one can add too.
- An upload beside the note, and one below `assets/` in a folder of its own, still answer 403.
- With a link or a file in the place of `assets/` nothing is given and nothing is written.
- In the dev container: a new note, a reload, then a pasted picture. No dialog opens, the picture shows, and it lies
  in `assets/`, at 1280x800 and at 390x844.
- `npm run check` exits 0. Deploy step: `server`, the owner's.

## Outcome (2026-12-30)

Built as decided. `canBeFolder` in `grants.controller.ts` is the one condition of both calls: nothing is there, or a real
folder is. A link to nothing counts as a link and gives nothing. Deploy step: `server`, the owner's.

- **Tests first.** The two for a note without `assets/` (never there, and removed after the note was opened) failed on the
  old code. They also hold that the call makes no folder, that an upload beside the note or in a folder below `assets/` is
  a 403, and that a window which comes back from the second one can add too.
- **The row "is gone" left the table of refusals** and is one of those two tests. The other four rows are as they were.
  Two are new: a link to nothing, and a folder that is gone from a folder which is another app's by now. Three more new
  tests: a link put in the place of `assets/` after the call is never written through, a closed window gives nothing, and
  the last one below.
- **The setup of an older test changed, by the controller's ruling.** The brief doesn't name it. "Has the folder that its
  window had before, to read, and no other" opened Image Viewer with leave to add, which the desktop gives only to an app
  that declares it, and that is Notepad alone. With the new rule that window got the leave back, and the test failed. The
  helper `opened` now sends `withAssets` for Notepad only, and no assertion of that test changed. "A folder that is gone
  gives nothing" had used the same leave, so it runs for Notepad too.
- **The rule goes by the grant, not by the app's name.** A test holds both ways: another app that was given leave gets it
  back, and a Notepad window that was given only the folder doesn't.
- **Twelve breaks of the controller, one at a time,** were each seen by a test: an app's own call, a followed link, a file
  or a link taken for nothing, each of the two owner checks, no owner check, `assets/` without a grant or from another
  folder, `assets/` in a folder that is gone, the whole folder given, a folder made by the call, and the old rule.
- **The walk** was native, not in the dev container, which can't be built here (Docker Hub is refused): the built desktop
  and backend as an ordinary user, in Chrome at 1280x800 and at 390x844 (touch, emulated). A new note was saved into an
  empty folder, the page was loaded again, and a picture was pasted from the clipboard. On the old server "Save the image"
  opened at both sizes. On the new one no dialog opened, the picture showed in the preview, and it lay in `assets/`. The
  same after `assets/` was deleted on the disk and the page loaded again, and for one more picture after that.

Checks: `check:fast`, `format:check`, `check:conventions`, `bash corpus/lint.sh`, and Jest on `file-grants.e2e-spec.ts` (52
tests) and `file-grants.spec.ts`. The full gate was the controller's.

Not checked here: the dev container, the built image and a real phone. Owner step: after the deploy, open a note that has no
`assets/` beside it, load the page again and paste a picture.
