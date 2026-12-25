# Brief 277: A failed restore keeps the uploaded backup, ready for another try

**Drawing:** design/277-a-failed-restore-keeps-the-uploaded-backup/, approved 2026-12-25. Where a number here and the
drawing differ, the drawing wins.

**Depends on:** none. Not beside another brief that changes the restore.

**Builder:** Opus: which failures may be tried again depends on what the home looks like after them.

**Before you start:** run `brief-board guide`.

Filed 2026-12-24 from this repo's open todos, which the owner had read and asked to be built: stored data stays as it
is, and nothing a person sees changes without an approved drawing. The code was read again before filing. Line numbers
are from that day.

## Context

When a restore fails, the uploaded backup is gone. The person frees some space, tries again and has to upload the
whole file once more. With a large home that can take many minutes.

`applyUpload` takes the upload off its list first (`apps/backend/src/modules/backup/backup.service.ts:504`) and
deletes the file at the end, whatever happened (`:605`). When there is too little space it deletes the file at once
(`:508`). The page forgets the backup too: `setPreview(null)` after any error
(`apps/core/src/modules/settings/BackupSettings.tsx:145`), also after "A backup is already running", where the server
still has the file. Read in the code, not run.

The two halves belong together. A server that keeps a file which the page has forgotten only fills the disk.

## To draw first

Settings, Backup, right after a restore failed, at 1280 and 390, light and dark, today beside the new one.

- **Today:** the red line with the error stands under "Choose a backup file…", and the box with the backup is gone.
- **New:** the same red line in the same place, and under it the box as it was before the click: the date, the list,
  the empty field for RESTORE, "Restore and reload" and "Cancel". No new word and no new button.
- **When the backup itself is the reason,** or the restore couldn't put everything back, the page looks as today: the
  red line and no box.

## Decisions

All settled. None is open.

- **The upload is kept when three things hold:** the home is as it was (`oldTreeNeeded` is false), the undo file is
  gone (`planned` is false), and the failure isn't the backup's own. The backup's own are a `BadRequestException` and
  the `PayloadTooLargeException` for a backup with too many entries (`archive.service.ts`). A full disk, too little
  space at the start and an unexpected error count as worth another try. In every other case the file goes as today.
- **A kept upload gets its full 30 minutes again** and stays under the limit of three (`capUploads`, `:1047`).
- **The page keeps the box when the server still has the file.** The server says so: a failed answer for a kept upload
  carries `retry: true`. The page doesn't guess it from the words. "Already running" is thrown before the upload is
  touched, so it carries the same.
- **A backup that didn't fit when it was uploaded can be tried too.** Today "Restore and reload" is off when the first
  look said "too little space" (`!preview.fits`), and that look is never repeated, so freeing space doesn't help. The
  button may be pressed, and the server measures the space again.
- **The field for RESTORE is emptied,** as today, so nothing restarts by a second press of Enter.
- **Stored data stays as it is.** What a failed restore does with the home doesn't change. Only the uploaded copy in
  the temporary folder lives longer.

## Files you OWN

- `apps/backend/src/modules/backup/backup.service.ts` (`apply`, `applyUpload`),
  `apps/backend/src/modules/backup/backup.brief80.spec.ts` or a new spec beside it
- `apps/core/src/modules/settings/BackupSettings.tsx` and `apps/core/src/modules/settings/BackupSettings.test.tsx`
- `.claude/skills/verify-restore/model.json`, only through its script

## Files you must NOT touch

- `apps/backend/src/modules/backup/restore-plan.ts`, the order of the restore's steps, any sentence

## What to do

1. Failing tests on the server: too little space, then enough, with the same id; an error in the swap that is undone,
   then the same id again; a backup that is refused while it is restored; a failure that leaves old files in the
   rollback folder. In the last two the file is gone.
2. The server, then the page with its tests.
3. Step 3 of the `verify-restore` skill: no change on the home's disk was added.

## Acceptance

- The built page is captured beside the pictures in `design/277-a-failed-restore-keeps-the-uploaded-backup/`, and the
  outcome names every difference.
- A backup that didn't fit at the upload restores after space was freed, with no second upload.
- In the dev container, with a throwaway home and an invented backup: fill the disk after the preview, restore and see
  the error, free the disk, type RESTORE again in the box that is still there. The restore works and the browser's
  network list shows one upload.
- The page after the failure looks like the approved drawing, at 1280 and 390.
- The listing of the invented home, with sizes and contents, is the same before the restore and after the failed one.
- A restore that worked can't be done twice with one id: the spec "refuses to apply the same id twice" passes
  unchanged.
- `npm run check` exits 0. Deploy step: `server`, the owner's.
