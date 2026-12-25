---
title: What Linux apps' icons left open
created: 2026-12-24
status: open
tags: [icons, linux-apps, gtk, qt]
---

# What Linux apps' icons left open

Promoted on 2026-12-24 to [brief 270](../briefs/todo/270-an-apps-setting-survives-a-change-of-the-look.md), [brief
271](../briefs/todo/271-an-open-gtk-4-app-follows-a-new-icon-set.md) and [brief
283](../briefs/done/283-qt-apps-take-the-desktops-icons.md) (closed: the owner said no). What is still open is marked
below.

Left by [brief 192](../briefs/done/192-linux-apps-use-the-desktops-icons.md), which names the desktop's icon theme for
GTK 3 and GTK 4 apps. The calls are in
[the decisions page](../wiki/decisions-linux-apps-icons.md). None of these is planned.

- **Qt apps keep Qt's own icons.** A KDE session gives Qt the theme and changes its colours too. Two ways that were
  not tried: a `kdeglobals` that also holds the look's colours, so the palette is ours, and
  `QT_QPA_PLATFORMTHEME=gtk3`, whose plugin comes with nixpkgs' Qt and would bring GTK's file dialog and fonts with
  the icons. Either needs the same before-and-after captures first.
- **A GTK 3 app that paints itself dark** (its own setting, or `GTK_THEME`) gets the light variant's dark icons on a
  dark ground. GTK 3 has one name for all its apps.
- **A running GTK 4 app** takes a new theme at its next start. GTK 4 would follow at once through the Settings portal,
  which it asks only when the portal's service file is installed.
- **Two writers of the keyfile.** GLib rewrites the whole file when an app saves a setting, and the backend rewrites
  it when the look changes. Each reads, then renames. A setting saved in the instant between the backend's read and
  its rename would be lost. Nobody changes the look and an app's setting in the same millisecond, so nothing guards it.
- **A plain GTK 4 app** (no libadwaita) was not tried. Whether its windows go dark with the desktop decides whether the
  dark variant is right for it.
- **Section 7 of [the research](../wiki/research-linux-icon-themes.md)** says Qt needs `XDG_CURRENT_DESKTOP=KDE` and
  `kdeglobals`. It also needs `KDE_SESSION_VERSION`. The page is a dated record and was left as it is.
- **The dev container's image** is older than our own Linux icon themes: it has no `/usr/local/share/icons`. The walk
  generated them into a folder of its own. A rebuilt dev image has them.
- **A GTK app's text was serif**, in the dev container and in the built image alike: the fonts file had no answer for
  the names GTK asks for. Built the same day as
  [brief 242](../briefs/done/242-linux-apps-stop-drawing-their-text-in-the-maths-font.md).
