---
title: Two leftovers of the save dialog's question
created: 2026-12-27
status: promoted
tags: [files, imbatranim-apps]
---

# Two leftovers of the save dialog's question

Promoted on 2026-12-27 to [brief 301](../briefs/done/301-a-question-with-a-long-name-fits-the-screen.md) (built
2026-12-28) and [brief 302](../briefs/done/302-the-save-dialog-says-when-a-typed-folder-isnt-there.md) (built
2026-12-28). Nothing of it is left.

[Brief 288](../briefs/done/288-saving-over-a-file-in-another-folder-asks-first.md) made the save dialog ask before it
replaces a file in another folder. Its builder saw two things beside the brief and left them.

- **The kit's confirm box has no greatest width.** `packages/ui/src/components/ConfirmDialog.tsx` gives the box a least
  width of 320 px and nothing above. A long name in the folder shown makes the question wider than a 390 px screen, with
  both buttons off it. The typed path wraps since brief 288. The name in the title line and in the question doesn't.
  A change to the box is a change to every question of the desktop, so it is drawn first.
- **A typed folder that isn't there becomes a file.** Typing `New folder/` as the name, with no such folder, saves a
  file named `New folder`. Seen by the builder in the walk, not looked at again. The dialog could say that the folder
  isn't there, or make it: which one is the owner's call.

Done when a question with a 200-letter name fits a 390 px screen with both buttons on it, and a typed folder that
isn't there no longer ends as a file.
