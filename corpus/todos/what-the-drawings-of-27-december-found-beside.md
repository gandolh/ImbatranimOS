---
title: What the drawings of 27 December found beside
created: 2026-12-27
status: promoted
tags: [dialogs, marketplace, files, phone]
---

# What the drawings of 27 December found beside

Sorted on 2026-12-29 against that day's code and promoted to [brief 351](../briefs/blocked/351-a-long-name-keeps-files-toolbar-and-columns.md) (waits for its drawing), [brief 366](../briefs/done/366-a-dialog-in-a-low-window-scrolls.md), [brief 369](../briefs/blocked/369-an-unsaved-question-fits-a-long-name.md) (waits for its drawing), [brief 371](../briefs/blocked/371-an-apps-name-is-readable-on-a-phone.md) (waits for its drawing). Reconnect pressed before signing in again was answered in the outcome of brief 329.

Seen while the proposals of briefs 298, 301, 326, 327 and 329 were drawn in the real desktop. None of it is in those
briefs, and nothing was changed.

- **The kit's ordinary `Dialog` cuts its content in a low window.** In a window 200 px high, Extract's dialog loses its
  first line and can't be scrolled. Brief 301 mends the question dialog only.
- **In Files at 1280 px a very long name pushes Size and Modified out of view.**
- **`UnsavedChangesDialog` has no wrapping for a long name.** Read in the code, not run.
- **An app from a URL has a squeezed row in the Marketplace at 390 px even with nothing wrong:** its name is cut to two
  letters. Brief 326 puts the buttons under the text for a failed row only. Putting them under the text for every row
  of an app from a URL changes what a person sees, so it is drawn first.
- **After an ended sign-in, a press on Reconnect before signing in again** would, by the code, try five times (about 23
  seconds without a button) before it says "Signed out". It could not be walked, because the sign-in screen covers the
  Terminal by then. Answered on 2026-12-28 in the outcome of [brief
  329](../briefs/done/329-a-terminal-reconnects-after-an-ended-sign-in.md): it does, and a sign-in within those seconds
  brings the shell back by itself.
