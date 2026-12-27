---
title: Raw errors that an unpacking can still show
created: 2026-12-26
status: promoted
tags: [backend, files, backup]
---

# Raw errors that an unpacking can still show

Promoted on 2026-12-27 to [brief
296](../briefs/done/296-a-restore-says-that-the-disk-is-full-for-the-database-too.md), [brief
297](../briefs/done/297-files-lists-the-start-of-a-tar-with-very-many-files.md) and [brief
298](../briefs/blocked/298-extract-says-that-a-folder-is-read-only.md) (waits for its drawing).

Left by [brief 272](../briefs/done/272-a-failed-unpacking-says-why-and-not-its-command.md), which gave a failed `tar` and a full
disk the app's own sentences. Read in the code, not seen in a run, but for the first, which a test expects.

- **A read-only folder in the place where Extract writes.** When the archive has a file for a folder that its owner can't
  write into, Files shows Node's own error with the whole path: "Could not extract x.tar.gz: EACCES: permission denied, rename
  '/…". `startExtractJob` in `apps/backend/src/modules/archive/archive.service.ts` passes the message on as it is, and
  `archive.read-only-folders.spec.ts` expects `EACCES`. The app has no sentence for this case, so it needs one, and the owner's
  look at it. Nothing in that folder changes.
- **A disk that fills up while the restored database is put in.** SQLite says it with a code of its own, `SQLITE_FULL`, which
  `translateDiskFull` in `apps/backend/src/modules/backup/backup.service.ts` doesn't know. The restore is undone, and the
  person reads "Internal server error". The sentence for a full disk is true there too.
- **An archive with too many names to list, opened in Files.** `listTar` takes the whole list into 32 MB. Past that, at about
  400,000 files with short names, Files says that the file is damaged. Extract says "Archive has too many entries" for it.
