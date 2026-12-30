---
title: A maximised window gets the default size after a reload
created: 2026-12-27
status: promoted
tags: [windows, reload]
---

# A maximised window gets the default size after a reload

Promoted to [brief 356](../briefs/done/356-a-reload-keeps-a-maximised-windows-own-size.md) on 2026-12-29.

Seen on 2026-12-27 in a walk of the production build, after
[brief 315](../briefs/done/315-a-snapped-window-that-is-maximised-keeps-its-own-size.md).

**Steps.** Notepad at 260,98 and 760x560. Snap it left, maximise it, reload the page, press Restore.

**Expected** 760x560 at 260,98. **Seen** 960x567 at 160,94, the default size and place. A window that was only
maximised goes to the same default. A window snapped before the reload and then dragged off keeps the half's size.

**Why.** The saved layout holds a window's current frame and not the one it had before it was maximised or snapped.
Brief 315 names this limit for snapped windows. Without a reload, restore gives the own size back to the pixel.

**A mend** saves the earlier frame beside the current one and reads it back. Not walked yet: snap, reload, then
maximise and restore.
