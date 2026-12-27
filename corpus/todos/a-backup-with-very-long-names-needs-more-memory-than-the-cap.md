---
title: A backup with very long names needs more memory than the proposed cap
created: 2026-12-26
status: promoted
tags: [backend, backup, infrastructure]
---

# A backup with very long names needs more memory than the proposed cap

Promoted on 2026-12-27 to [brief 293](../briefs/todo/293-a-long-listing-of-a-backup-takes-less-memory.md).

Found on 2026-12-26 by a read-only review of briefs 272 to 276 and 284. Not tried.

Since brief 273 a listing of `tar` may be 128 MB. Its builder measured the server's process over HTTP in the dev
container ([the outcome of brief 273](../briefs/done/273-a-backup-with-long-file-names-can-be-read.md)): 824 MB for
the preview of a backup with 200,000 names of 560 letters, and 1,338 MB when each name has one character of four
bytes. At rest the process has 129 MB.

`infrastructure/README.md` proposes a cap of 1 GB for the container with no swap beyond it. With that cap the system
would stop the server in the middle of such a preview. Whether the cap is set where the system runs was not checked.

Such a backup is rare: a home has to hold close to 200,000 files whose paths are about 560 letters long. Names of
200 letters took 416 MB.

## Ways to settle it

- Measure where the memory goes for the two rows above, then keep less of the listing at one time.
- Or lower the limit of a listing to what stays well under the cap, with a sentence that says the backup has too
  many long names.
