---
title: The backend looks icons up through a theme
created: 2026-12-21
status: promoted
tags: [icons, backend, security, linux-apps]
---

# The backend looks icons up through a theme

Promoted to [brief 189](../briefs/done/189-the-backend-finds-an-icon-in-a-theme.md) on 2026-12-22, built the same day.

From [brief 178's research](../wiki/research-linux-icon-themes.md), section 4.

`LinuxAppsService.iconFile` reads only the profile's `hicolor` folders, then `share/pixmaps`. The work: follow the
Icon Theme Specification instead, the active theme, its `Inherits` depth first, `hicolor`, the unthemed folders, with
the two pseudocode fixes the page names. Built-ins skip `hicolor`. The rules for untrusted theme files are the page's
section 4 table: names checked, real paths inside the store or `~/.local/share/icons`, bounded reads and `Inherits`
depth, cached listings, the launcher icon route's headers, and community icons drawn only as `<img>`.

XPM stays unserved (a browser can't draw it), so XTerm keeps no icon unless a theme carries `xterm` or the backend
converts XPM; that is a separate call.
