---
title: What the row of a failed install lacks
created: 2026-12-27
status: promoted
tags: [marketplace, settings, ui]
---

# What the row of a failed install lacks

Promoted on 2026-12-27 to [brief 325](../briefs/done/325-install-works-on-the-failed-row-of-an-app-from-a-url.md) and
[brief 326](../briefs/blocked/326-a-failed-installs-row-can-be-ended-and-read.md) (waits for its drawing).

Found by the builder and the walk of [brief 290](../briefs/done/290-an-install-that-a-restart-cut-off-says-so.md). Since that
brief a failed install stays in the Marketplace's list over a restart, until the app is installed or uninstalled. Each
point was there before, but a restart used to take the line away.

- **A failed update can stand there with no button for it.** The row of an installed app has Update only while the
  catalog names another commit, and Clear is only on an app that isn't installed (`MarketplaceSettings.tsx`, the row's
  buttons). Seen in the walk: an update that a restart cut off, then a catalog that names the installed commit again, as after
  a roll back. The row says "Install failed: The server restarted before this was installed. Install it again." beside
  Open, Log and Uninstall. The app works. Only an uninstall, or a newer commit, takes the line away. A way out is a new
  control on the screen, or Clear on such a row too: the owner's call, drawn first.
- **Install on the failed row of an app from a URL answers "Not Found".** `install` refuses an app from a URL that has no
  row of its own. A new check of the URL installs it, and Clear takes it away, but the row tells the person to install
  it again. Either the row has no Install, which is a change on the screen, or the service builds the commit again that was
  trusted: `marketplace_installs` keeps the source and the trust.
- **The reason is cut off.** On a 390 px screen the row reads "Install failed: The server restart…", and "Install failed: The…"
  beside four buttons. Even in the window's first size four buttons cut the last word. The rest is in a tooltip, which a
  phone doesn't show. The log has the reason of a build that failed, and not that of a
  restart.

Done when each failed row has a button that ends it, no button answers "Not Found", and the whole reason can be read on
a phone.
