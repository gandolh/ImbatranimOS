---
title: A zip with a file and a folder for one path can answer 500
created: 2026-12-27
status: promoted
tags: [backend, files, archive]
---

# A zip with a file and a folder for one path can answer 500

Promoted to [brief 361](../briefs/todo/361-an-archive-that-cant-be-unpacked-says-so.md) on 2026-12-29.

Seen on 2026-12-27 by the builder of [brief 294](../briefs/done/294-the-later-of-two-zip-entries-with-one-name-wins.md),
over HTTP, and it was so before that brief.

A zip that names one path as a file and as a folder is refused, which is right. When the two entries are close
together, the answer is 400 "Corrupt or unreadable zip archive". With many entries between them (60 in the test), the
file is written before the folder's turn comes, and the answer is 500 "Internal server error". Files then shows the raw
`EEXIST: file already exists, mkdir '<home>/.archive-tmp-…/a'`. Nothing of the zip is left behind in either case.

A mend refuses in `extractZip` as soon as both kinds meet for one path, before anything is written, so every such zip
gets the 400 and its sentence. It is the same kind of fault as the raw error of
[brief 298](../briefs/done/298-extract-says-that-a-folder-is-read-only.md).
