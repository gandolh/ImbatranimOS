---
title: Compressing very many files can report a failure after the archive is written
created: 2026-12-27
status: promoted
tags: [backend, files, archive]
---

# Compressing very many files can report a failure after the archive is written

Sorted on 2026-12-29 against that day's code and promoted to [brief 361](../briefs/done/361-an-archive-that-cant-be-unpacked-says-so.md).

Left by [brief 297](../briefs/done/297-files-lists-the-start-of-a-tar-with-very-many-files.md), which made the listing
of a very long tar read line by line. Read in the code, not seen in a run.

`compressTarGz` in `apps/backend/src/modules/archive/archive.service.ts` still reads the output of `tar -tzf` whole,
into 32 MB (`TAR_MAX_BUFFER`). With about 400,000 files that output is longer, so the step after the writing would fail
and the person would be told that compressing failed, while the archive lies there complete.

A mend reads the lines with `eachLineOfTar` from `tar-listing.ts`, as the listing does now. A test compresses a folder
whose names add up to more than the limit (set low through `ARCHIVE_TAR_MAX_BUFFER`) and expects the archive and no
error.
