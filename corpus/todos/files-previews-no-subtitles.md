---
title: Files shows a card for a subtitle file, not its text
created: 2026-12-25
status: promoted
tags: [files]
---

# Files shows a card for a subtitle file, not its text

Promoted on 2026-12-27 to [brief 295](../briefs/done/295-files-previews-the-text-of-a-subtitle-file.md).

[Brief 250](../briefs/done/250-files-preview-and-subtitles-read-old-text-files.md) expected the preview of an `.srt` to show
its text. It shows the card with the name, the size and the date, because the list of text files in
`apps/add-ons/file-manager/src/lib/fileKind.ts` has no `srt` and no `vtt`.

**To settle, by the owner:** whether the preview shows them as text. It changes what a person sees, so it needs a yes.
Then it is two words in that list, and an old file is read right already.
