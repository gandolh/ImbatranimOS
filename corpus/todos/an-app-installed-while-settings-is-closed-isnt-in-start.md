---
title: An app installed while Settings is closed isn't in Start
created: 2026-12-27
status: promoted
tags: [marketplace, installs]
---

# An app installed while Settings is closed isn't in Start

Sorted on 2026-12-29 against that day's code and promoted to [brief 362](../briefs/todo/362-an-app-is-in-start-after-its-install.md), [brief 368](../briefs/blocked/368-the-desktop-says-when-an-install-is-over.md) (waits for its drawing).

Seen on 2026-12-27 in a walk of the production build.

**Steps.** In Settings, Marketplace, press Install on a catalog app. Close Settings and wait until the install is over.

**Expected** the app in Start and a word that it is installed. **Seen** no app in Start or on the desktop and no
notification. It appeared when the Marketplace pane was opened again.

**Why, by the code.** Only the Marketplace pane and the page's start read the list of installed apps, so nothing asks
again when an install ends while the pane is closed.

Uninstalling has the same shape seen from another tab: the tab that didn't uninstall learns of it at its next reload
([brief 323](../briefs/done/323-a-window-whose-app-was-uninstalled-closes.md) closes the window then).
