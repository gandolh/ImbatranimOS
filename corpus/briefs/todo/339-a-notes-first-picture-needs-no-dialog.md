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
