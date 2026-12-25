---
title: Other places that read an old text file as UTF-8
created: 2026-12-24
status: promoted
tags: [files, encoding]
---

# Other places that read an old text file as UTF-8

Promoted on 2026-12-24 to [brief 244](../briefs/done/244-one-hunk-of-an-old-text-file-is-staged-as-it-is.md), [brief
245](../briefs/done/245-compare-with-head-shows-the-committed-file-as-it-is.md), [brief
249](../briefs/todo/249-renaming-a-launcher-never-damages-its-file.md), [brief
250](../briefs/done/250-files-preview-and-subtitles-read-old-text-files.md) and [brief
251](../briefs/done/251-a-calendar-file-in-an-old-encoding-is-imported-right.md).

[Brief 229](../briefs/done/229-old-text-files-can-be-edited.md) made old text files editable in Notepad, the Code
Editor and Diff, with one table in the kit (`packages/ui/src/lib/textEncoding.ts`). Its builder then looked for every
other place that reads or writes a file's text. None of these was changed, and none was run.

**One can damage a file.** Renaming a launcher on the desktop reads its file as text and writes it back
(`renameOnDesktop` in `apps/core/src/shared/components/desktop/desktopActions.ts`; `desktopFolder.ts` reads and writes
the same way). A launcher file that isn't UTF-8 would lose the bytes the server couldn't read. Launchers are written by
the desktop itself, so such a file would have to come from outside.

**Three only show it wrong.**

- Files' preview (`apps/add-ons/file-manager/src/api/filesApi.ts`) and the Media Player's subtitles
  (`apps/add-ons/media-player/src/components/TrackStage.tsx`) read `/files/content`, so a windows-1250 file shows
  replacement signs there. Old Romanian `.srt` files are the likely case.
- In Diff, the left side from Git's last commit is decoded by the backend, so an old file compared with it shows
  replacement signs on the left.
- The Calendar reads `.ics` as UTF-8 only.

**To settle.** Whether the four readers take the kit's `decodeFileText`, and whether the rename refuses a launcher
that isn't UTF-8.

## Also left by briefs 233 and 229

- The repair for a picture chosen while a new note is first saved can't be reached by hand today: a new note is
  `untitled.txt`, which has no image button and ignores a pasted image until its first save. Its test uses a new `.md`
  note.
- A file with mixed line breaks gets the majority break on a save, old files as UTF-8 files already did.
- `apps/docs/docs/wiki/status.md` carries a copy of the status page.
- Not walked in the desktop: Diff for brief 233, the Code Editor and Diff for a character the old encoding lacks, and
  a `.png` renamed `.txt` outside Notepad. Tests cover them.
