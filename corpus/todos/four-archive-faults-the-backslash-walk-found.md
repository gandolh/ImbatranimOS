---
title: Four archive faults the backslash brief's walk found
created: 2026-12-24
status: promoted
tags: [archive, files]
---

# Four archive faults the backslash brief's walk found

Promoted on 2026-12-24 to [brief 243](../briefs/todo/243-one-file-chosen-from-a-tar-comes-out-whatever-its-name.md),
[brief 246](../briefs/todo/246-a-zip-name-is-the-same-in-the-list-and-on-the-disk.md), [brief
247](../briefs/todo/247-a-refused-archive-leaves-no-empty-folder.md) and [brief
252](../briefs/todo/252-files-lists-a-folder-again-when-you-come-back-to-it.md).

Seen by the builder of [brief 235](../briefs/done/235-an-archive-keeps-a-backslash-in-a-name.md) on its walk. The
first three were reproduced, the fourth was seen once. All are older than that brief.

- **A zip name with ș or ț can unpack under another name.** For a name that isn't ASCII and lacks the zip's UTF-8
  flag, the list decodes the bytes as UTF-8 (`decodeEntryName`) and the unpacking as latin1 (`readZipDirectory` in
  `zip-reader.ts`). `ţ.txt` shows right in the list and unpacks as `Å£.txt`. Choosing that file alone answers "That
  archive does not contain an entry named…". Older Windows programs write such zips. One function should name the
  entry for both, as `zipEntryPath` now does for the separators.
- **One file chosen from a tar fails when its name has a backslash or a bracket.** The image's tar is busybox, which
  seems to read the chosen name as a pattern: `a\b.txt` and `n[1].txt` both fail (`stageTarExtraction` in
  `archive.service.ts`). The error a person gets shows the raw command with its paths. To settle: how busybox wants
  such a name written, or unpacking all and keeping the one, and an error that names the file and not the command.
- **A refused archive leaves its new, empty folder behind** (`extract` in `archive.service.ts`). The folder is made
  before the names are checked.
- **Files didn't show a file made in the Terminal** until Refresh was clicked, also in a new window. Seen once, not
  looked into: it may be how Files keeps a folder's list, and it wants a second look before it is a fault.

The first is the one a person meets: a zip from an older Windows program with Romanian names. It and the second are a
brief each. The third can ride with either.
