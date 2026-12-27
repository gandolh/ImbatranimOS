---
title: What the window-places brief left
created: 2026-12-24
status: promoted
tags: [windows, linux-apps]
---

# What the window-places brief left

Promoted on 2026-12-27 to [brief 314](../briefs/todo/314-linux-apps-without-a-name-dont-share-a-place.md), [brief
315](../briefs/done/315-a-snapped-window-that-is-maximised-keeps-its-own-size.md) and [brief
316](../briefs/done/316-a-damaged-window-record-costs-one-window.md).

Promoted on 2026-12-24 to [brief 264](../briefs/done/264-a-maximised-window-that-is-snapped-keeps-its-own-size.md) and
[brief 265](../briefs/done/265-logging-off-remembers-where-the-windows-were.md). What is still open is marked below.

From [brief 213](../briefs/done/213-windows-remember-their-size-and-place.md), built 2026-12-24. An app's window opens
where it was last closed. All read in the code by its builder, none seen by a person.

1. **Snapping a maximised window records the whole desktop as its floating size.** `snapWindow` in
   `apps/core/src/shared/store/windowStore.ts` keeps the size the window has at that moment. Un-snapping then gives a
   window as large as the desktop, and since brief 213 so does the place the app remembers. It was there before; the
   place now carries it to the next window.
2. **Logging off remembers no place.** `endSession` in `sessionActions.ts` empties the window list without
   `closeWindow`, so a window that was open at a log-off leaves the place from its last close.
3. **Linux apps that give no id share one place.** They all have the id `linux:app` (`created` in
   `apps/core/src/modules/linux-windows/connection.ts`).

Found while briefs 264 and 265 were built (2026-12-26). Both are still open.

4. **A snapped window that is maximised loses its own size.** `maximizeWindow` in `apps/core/src/shared/store/windowStore.ts`
   keeps the place the window has at that moment, which is the half it was snapped to. Restoring it gives a floating window of
   half the screen, and a close leaves that place for the app's next window. Brief 264 mended the other direction only.
5. **A damaged saved layout stops the windows from coming back.** `loadLayout` in the same file takes whatever JSON it finds.
   A record without an `appId` makes `restoreLayout` throw, and then no window opens. Nobody has seen it happen.
