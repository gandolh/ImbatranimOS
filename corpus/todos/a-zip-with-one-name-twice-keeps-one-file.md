---
title: A zip that holds one name twice keeps one file, and says nothing
created: 2026-12-25
status: promoted
tags: [archive, files]
---

# A zip that holds one name twice keeps one file, and says nothing

Promoted on 2026-12-27 to [brief 294](../briefs/todo/294-the-later-of-two-zip-entries-with-one-name-wins.md).

`extractZip` in `apps/backend/src/modules/archive/archive.service.ts` puts a zip's entries in a map by their name, so of
two entries with one name the later one is unpacked and the first is gone without a word. With the same stored name it
has always been so. Since [brief 246](../briefs/done/246-a-zip-name-is-the-same-in-the-list-and-on-the-disk.md) it is so too
when one entry has the name in UTF-8 and the other the same name in latin1: before, those two landed as two files.

No such zip was seen. The program that packs has to write one name twice, which some do when they add a newer version of a
file to a zip that is there, and then the later one is the right one. To settle first: what Info-ZIP's `unzip` does with
such a zip, and whether Files should say that it left one out.
