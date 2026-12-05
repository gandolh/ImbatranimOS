---
title: Saving an emptied file is refused
created: 2026-12-04
status: promoted
tags: [files, backend]
---

# Saving an emptied file is refused

`PUT /files/content` takes a `WriteContentDto` whose `content` carries `@IsNotEmpty()`
(`apps/backend/src/modules/files/dto/files.dto.ts`), so writing an empty string is answered 400. Brief 127 met it when
New → Empty file… created a blank file, and worked round it by uploading the empty file instead. Notepad and the other
editors save through the same route, so emptying a file in Notepad and saving it is most likely refused too. Not yet
checked by hand.

The likely fix is to drop `@IsNotEmpty()` from `content` only (keep `@IsString()`; `root` and `path` keep theirs) and
add a spec that saves an empty file. Check first that nothing relies on the refusal.

Promoted 2026-12-05 to [brief 150](../briefs/done/150-saving-an-emptied-file-works.md), done the same day.
