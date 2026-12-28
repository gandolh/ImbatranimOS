---
title: A note's assets folder doesn't come back after a reload
created: 2026-12-27
status: promoted
tags: [notepad, files, app-identity]
---

# A note's assets folder doesn't come back after a reload

Left by [brief 322](../briefs/done/322-the-folder-comes-back-with-the-window.md). After a reload and in the next tab,
Notepad has the folder of its note again, to read. The `assets/` folder beside the note is a grant of its own (`assets`,
from `attachesUnderAssets`), and the brief gives back no other kind than `listing`. Read in the code, not seen.

- **Pictures that Notepad attached itself stay empty.** They are in `assets/`, and a `listing` covers the files directly
  in the note's folder and nothing below it. A picture beside the note shows.
- **Attaching a new picture is refused,** as it was before, until the note is opened from Files again.

The owner said yes on 2026-12-27 to "the pictures of a note show again". Whether that means the attached ones too, and
whether the window may add files again without a new open, is the owner's to say: it is leave to write, not only to read.
The way would be the same: the newest `assets` row of the window's old id, by `POST /api/files/grants/again`.

The owner said yes on 2026-12-27: it comes back too. Promoted to [brief
335](../briefs/done/335-a-notes-attached-pictures-come-back-after-a-reload.md).

Closed on 2026-12-28: the brief is built, and a new picture can be attached after a reload. The first point above was wrong:
the attached pictures showed all along, since their address goes out as the user's own call.
