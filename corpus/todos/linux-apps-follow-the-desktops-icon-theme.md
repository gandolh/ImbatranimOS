---
title: Linux apps follow the desktop's icon theme
created: 2026-12-21
status: promoted
tags: [icons, linux-apps, wayland]
---

# Linux apps follow the desktop's icon theme

Promoted to [brief 192](../briefs/todo/192-linux-apps-use-the-desktops-icons.md) on 2026-12-22.

From [brief 178's research](../wiki/research-linux-icon-themes.md), section 7. Needs the themes from
[the pack ships as a freedesktop icon theme](the-pack-ships-as-a-freedesktop-icon-theme.md).

Today a GTK 3 app (Firefox) under the Wayland host reads its icon theme from GSettings, gets the default `Adwaita`, and
ignores `~/.config/gtk-3.0/settings.ini`, because the dconf module and the schemas come with the app. The research
tried it with GTK 3.24.52: `GSETTINGS_BACKEND=keyfile` plus `icon-theme` under `[org/gnome/desktop/interface]` in
`~/.config/glib-2.0/settings/keyfile` worked. GTK 4.24.1 reads `gtk-4.0/settings.ini` (the image has no activatable
portal service, so GTK 4 doesn't ask the OS's settings portal). Qt 6 needs `XDG_CURRENT_DESKTOP=KDE` and `kdeglobals`
`[Icons] Theme=`; check what else the KDE platform theme then changes before choosing it.

The work: the backend writes the theme name to those files when the look or mode changes, and the Linux app
environment gets `GSETTINGS_BACKEND=keyfile` (which moves every GSettings key those apps use into the keyfile, not
only `icon-theme`). Check with real apps, one of each toolkit, under the host. Another way to
weigh: serve `org.gnome.desktop.interface icon-theme` from the settings portal and add the portal's D-Bus service file.
