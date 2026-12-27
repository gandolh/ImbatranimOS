---
title: A reload brings back the window of an uninstalled app
created: 2026-12-27
status: promoted
tags: [marketplace, window-manager]
---

# A reload brings back the window of an uninstalled app

Promoted on 2026-12-27 to [brief 323](../briefs/done/323-a-window-whose-app-was-uninstalled-closes.md).

Seen in the walk of [brief 290](../briefs/done/290-an-install-that-a-restart-cut-off-says-so.md). The cause wasn't looked
for.

- **What a person sees:** an app from the Marketplace has a window open. Another tab uninstalls the app. After a reload
  of the first tab the window is back, with its title and the text "Unknown app: slow-clock" where the app was.
- **Where to look:** the kept window layout is read before the list of installed apps is known, so a window can't be
  dropped at that moment for an app that is only late. Since [brief 217](../briefs/done/217-the-next-tab-continues-your-desktop.md)
  a new tab on another device takes the same layout from the server.

Done when a window whose app is gone closes once the list of installed apps is known, in the tab that reloads and in a
new tab that takes the desktop, with a test. A window whose app is only slow to load stays.
