---
title: The Trash keeps a read-only folder for good
created: 2026-12-26
status: promoted
tags: [backend, files]
---

# The Trash keeps a read-only folder for good

Promoted on 2026-12-26 to [brief
284](../briefs/done/284-the-trash-deletes-and-gives-back-a-read-only-folder.md).

Found while building [brief 274](../briefs/done/274-a-home-with-a-read-only-folder-restores.md), over HTTP with a real backend on a
throwaway home. In the Trash lay a folder at mode 0555 with one file in it.

- **Empty Trash** answered 500, "Internal server error". The log has `EACCES: permission denied, unlink`. `empty` in
  `apps/backend/src/modules/files/trash.service.ts` deletes with `fs.rm`, which stops at a folder that its owner can't write into.
  It ends there, so what comes after that folder in the list stays too. `remove`, for one item, deletes the same way.
- **Restore** from the Trash answered 500 as well, with `EACCES: permission denied, rename`: Linux moves no read-only folder into
  another folder, for a user who isn't root.

Such a folder gets there in two ways. A restore puts it there when the backup has a file in its place, which works since brief
274. And a folder that a person deletes in Files may have a read-only one inside it, as a project with Go's module cache has.
The second way was there before; it is read in the code, not tried.

Nothing is lost: the files stay in the Trash. A person can make the folder writable in the Terminal.

What is there to use: `removeUnpacked` and `openFolder` in `apps/backend/src/modules/archive/archive.service.ts` open such folders
and try again, and `takeOut` in `apps/backend/src/modules/backup/backup.service.ts` moves one and gives it its mode back.
