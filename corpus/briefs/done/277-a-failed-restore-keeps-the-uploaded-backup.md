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

## Outcome (2026-12-26)

Built as written, 1.813.0. After a failed restore the box with the backup stays in Settings when the server still has the file, and
"Restore and reload" tries it once more without another upload. Ready for deploy (`server`).

- **Where things are.** `applyUpload` in `backup.service.ts` keeps the upload when the home is as it was and the backup isn't the
  reason (`isTheBackupsOwn`), and `keepUpload` puts it back on the list. `hasUpload` says whether an id can be restored. The route
  adds `retry: true` to the error's answer when it can, and the state that a page asks for after a cut request has it too. In
  `BackupSettings.tsx`, `mayRetry` reads both.
- **What may be tried again,** each with a test: too little space at the start, also when the first look said so; a disk that filled
  up; a move that the disk refused, the last step or the undo file failing, all undone; free space that can't be read; and a backup or
  another restore that is running. What may not: a refused backup, too many entries, a backup that holds more than it says, old files
  that couldn't go back, and an undo file that stays.
- **Settled anew after brief 275:** a folder that is back without its old mode, because the disk refused that, counts as "as it was".
  Its files are in their place, the log names it, and a second try can't make it worse.
- **One case the Decisions don't name.** A step that fails when the backup is already in place leaves both `oldTreeNeeded` and
  `planned` at false. The upload goes then: a restore that worked can't be done twice.
- **The upload is off the list while its file is read,** as before, so no upload beside it can push it out. The home and the free space
  are asked for before that.
- **A second request for the restore that is running** gets a 409 without `retry`, because nobody knows yet whether its upload will stay.
- **An error without a sentence** still answers "Internal server error". The server's log and the Logs app have the error itself, as
  before.
- **One older assertion changed.** `backup.followed-restore.spec.ts` expected the state of a failed restore without `retry`, also for
  an unexpected error. That one has it now. Its helper that cuts a request takes the newest connection and not the first.
- **Tests first.** `backup.kept-upload.spec.ts` (17 cases), 6 new cases in `backup.followed-restore.spec.ts` and 6 for the page.
  On the old code 15 were red on the server, the changed assertion among them, and 4 on the page. The others hold what must stay so,
  most of all when the file goes.
- **Each rule broken once, and seen by a test** (27). On the server: the file deleted at too little space, kept whatever the home
  looks like or whoever is the reason, either class of refusal left out, the reason asked after a full disk got its sentence, the undo
  file or old files that don't count, a home with the backup in it that counts as before, an undone one that doesn't, no new half
  hour, more than three uploads, the upload on the list while it is read, taken off before the disk is asked, `retry` never or always
  in the state and in the answer, a raw error sent out, and one missing in either log. On the page: a box that always closes or never,
  for both kinds of answer, a button that is off when the backup didn't fit, and a word that stays.
- **On a real full disk,** in the dev container, a throwaway home of 36 rows on its 64 MB of shared memory, in a browser:

  | | First try | Second try, after the disk was freed | Requests |
  | --- | --- | --- | --- |
  | The disk fills up while `tar` unpacks | "The disk filled up while restoring. …", the box stays with an empty field | "Restore complete", then the sign-in | one upload, 413, 200 |
  | Too little space at the upload already | "This backup needs … bytes but only … are free. …", the box stays | the same | one upload, 413, 200 |
  | The first, behind a proxy that cuts after 4 s | the same sentence, the box stays | the same | one upload, 504, 504, and the questions |
  | A backup with a broken database | "That backup's database is damaged …", no box, no file on the server | | one upload, 400 |

  After each failed try the list of names, modes, sizes and checksums was the one from before it. After the second try only the letter
  that the backup has was different. The server had one uploaded file after the failure and none after the restore.
- **Beside the drawing,** with its made-up backup: at 1280 in light no pixel differs, in "failed" and in "refused". In dark and at 390
  some rows of text and lines are one pixel higher or lower, as the page was scrolled. Nothing else differs.
- **The model of the restore** gives its recorded results. No change on the home's disk was added; `model.json` has the new contents of
  `backup.service.ts`.
- **What a person may still trip over.** When the backup didn't fit at the upload, the sentence in the box names the space of that
  moment, also after some was freed. No sentence was to change here.

The full `npm run check` runs once for this brief and [286](286-files-deletes-a-read-only-folder-for-good.md), after the last of them;
that outcome has its result.
