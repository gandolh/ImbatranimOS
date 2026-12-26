---
title: A read-only folder makes a restore fail
created: 2026-12-22
status: promoted
tags: [backup, backend]
---

# A read-only folder makes a restore fail

Promoted on 2026-12-24 to [brief 248](../briefs/done/248-an-archive-with-a-read-only-folder-unpacks.md), [brief
274](../briefs/done/274-a-home-with-a-read-only-folder-restores.md) and [brief
275](../briefs/done/275-a-read-only-folder-at-the-top-of-the-home-restores.md).

Found while building [brief 194](../briefs/done/194-a-backup-of-an-ordinary-home-restores.md). A home with a read-only
folder that holds a file can't be restored from its own backup on the image. Go's module cache is made of such folders.

Run on 2026-12-22 over HTTP, with a real backend on a throwaway home in the dev container and the image's own busybox
`tar`. The home had `Mod/cache/f.txt`, with `Mod/cache` at mode 0555. The preview took the backup (201). The restore
answered 500, `{"statusCode":500,"message":"Internal server error"}`. It fails while the backup is unpacked, before
anything in the home moves.

Two causes, each seen on its own in the same container:

- **Unpacking.** busybox `tar` gives a folder its mode when it makes it, and then can't write into it:
  `can't open './go/mod/f': Permission denied`, exit 1. GNU `tar` sets a folder's mode at the end and unpacks the same
  archive.
- **The swap.** Linux refuses to move a read-only folder into another one, for a user who isn't root. So a read-only
  folder at the top of the home stops the restore in `swapIn`, also when it unpacked. Brief 181's trial saw that one,
  and everything was put back.

The modes are in the listing (`tar -tv`), so the preview could at least say that this backup won't restore. That would
only be the smaller half: such a home is an ordinary one, and its backup should restore with the folders read-only again.
