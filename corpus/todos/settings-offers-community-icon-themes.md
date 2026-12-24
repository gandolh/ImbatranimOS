---
title: Settings offers community icon themes
created: 2026-12-21
status: promoted
tags: [icons, settings, linux-apps]
---

# Settings offers community icon themes

Promoted to [brief 191](../briefs/done/191-settings-offers-fluent-and-whitesur-icons.md) on 2026-12-22.

From [brief 178's research](../wiki/research-linux-icon-themes.md), sections 5, 6 and 8. Needs
[the backend looks icons up through a theme](the-backend-looks-icons-up-through-a-theme.md).

Settings → Appearance gets an Icons row: "ImbatranimOS" (follows the look and mode) or an installed theme by its `Name`.
Community themes come from nixpkgs at the pin, installed on demand through the Linux apps machinery, never baked into
the image. Fluent (35 MB closure) and WhiteSur (49 MB) cover as much as Papirus, whose closure is 1 GB. WhiteSur
inherits `breeze`, which its package lacks.

Open before this becomes a brief (on brief 178's board ticket): which themes to offer, the fallback for a built-in a
theme lacks (the category icon or our pack), and what Paint, Diff and Code Editor show under a community theme.
