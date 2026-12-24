---
title: Four loose ends of a restore
created: 2026-12-22
status: promoted
tags: [backup, backend]
---

# Four loose ends of a restore

Promoted on 2026-12-24 to [brief 272](../briefs/todo/272-a-failed-unpacking-says-why-and-not-its-command.md), [brief
273](../briefs/todo/273-a-backup-with-long-file-names-can-be-read.md), [brief
276](../briefs/todo/276-a-restore-goes-on-when-its-request-is-cut.md) and [brief
277](../briefs/blocked/277-a-failed-restore-keeps-the-uploaded-backup.md) (waits for its drawing).

Seen while building [brief 194](../briefs/done/194-a-backup-of-an-ordinary-home-restores.md), outside its decisions. All
four are in `apps/backend/src/modules/backup/`. They were read in the code or worked out, not seen in a run.

- **A failed restore loses the upload.** `apply` takes the upload off its list first and deletes the file at the end,
  whatever happened. The next try says "That upload has expired. Choose the backup file again", and a big backup has to
  be uploaded again.
- **The listing's buffer can run out before its 200,000 entries.** `TAR_MAX_BUFFER` is 32 MB. One line of `tar -tv`
  takes about 63 characters and the name, so names of more than about 105 characters on average pass the buffer first.
  The person then reads "That file could not be read as a .tar.gz archive", which is wrong.
- **A disk that fills up while `tar` unpacks gets a bare 500.** `translateDiskFull` looks for `ENOSPC`. `tar` is another
  program, and its message says "No space left on device".
- **`POST restore/apply` answers only when the restore is done.** Since brief 194, `tar` alone may take ten minutes. A
  proxy in front with a shorter limit would drop the request, and Settings would show a failure while the restore goes
  on. Extract in File Manager has a job that the page asks about, which would fit here.
