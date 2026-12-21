---
summary: Brief 178's research (2026-12-21) on the app icon pack as a freedesktop icon theme and community themes in its place. The two specs in one screen, a layout for our pack (three static themes generated from pack.mjs, spec names plus aliases), a survey of ten nixpkgs themes measured at the OS's pin (licence, store size, coverage of the 17 built-ins and 17 Linux app entries), safe lookup and drawing of untrusted SVGs, and how GTK 3, GTK 4 and Qt 6 under the Wayland host pick a theme (GTK 3 tried). Ends in a recommendation and five follow-up todos.
updated: 2026-12-21
---

# The icon pack as a freedesktop icon theme, and community themes (2026-12-21)

The owner asked on 2026-12-20 how Linux community icon themes could work in the OS, with our pack in "the same format
as unix style". Research only, no code change; brief 178 holds the eight questions, the sheet is
[theme-lookup-2026-12-21.png](../../design/icon-pack/sheets/theme-lookup-2026-12-21.png), the sources are at the end.

## 1. The spec in one screen

A theme is a folder named for the theme in a base directory: `$HOME/.icons`, then `$XDG_DATA_DIRS/icons`, then
`/usr/share/pixmaps` for unthemed icons. One theme can span several base directories; the first `index.theme` wins.

| `index.theme` key | Meaning |
|---|---|
| `Name`, `Comment`, `Hidden`, `Example` | Required name and comment; hide from a picker; the icon a picker shows. The internal name is the folder's: ASCII, no comma or space |
| `Inherits` | Parents, searched depth first. `hicolor` comes last whatever the list says |
| `Directories`, `ScaledDirectories` | Every subfolder, each with its own section with `Size`, `Scale` and `Context` (Applications, Places, MimeTypes …; it sorts, it is not a namespace) |
| `Type` | `Fixed` (exactly `Size`), `Scalable` (`MinSize` to `MaxSize`) or `Threshold` (`Size` ± `Threshold`, 2 by default; the default type) |

Lookup: an exact size in the theme, else its closest; a name found in a theme ends the search even at a worse size.
Then the parents, `hicolor` (every app's own icon, at least a 48 px PNG) and the unthemed folders; png, svg, xpm, SVG
optional. The pseudocode's Threshold distance has two slips GTK and Qt don't make: it returns from `MinSize` and
`MaxSize` where `Size ∓ Threshold` is meant, and writes `iconsize*iconsize` for `iconsize*iconscale`. Names are
lowercase ASCII, `-` between levels: base desktop apps take the spec's generic names, others their executable or
reverse-DNS id.

## 2. The names

"In" counts the ten surveyed themes that carry the file name. Papirus and Breeze show what the lookup returns for the
whole list: file name, aliases, then the GNOME or KDE app of the same role.

| App | Spec name | Our file name (in) | Aliases our theme carries | App id of the same role | Papirus | Breeze |
|---|---|---|---|---|---|---|
| Terminal | `utilities-terminal` | `utilities-terminal` (8) | `terminal` | `org.gnome.Terminal` | file name | file name |
| Settings | `preferences-system` (a category) | `preferences-system` (9) | | `org.gnome.Settings` | file name | file name |
| File Manager | `system-file-manager` | `system-file-manager` (8) | `file-manager` | `org.gnome.Nautilus` | file name | file name |
| Calculator | `accessories-calculator` | `accessories-calculator` (8) | `calculator` | `org.gnome.Calculator` | file name | file name |
| Notepad | `accessories-text-editor` | `accessories-text-editor` (8) | `text-editor` | `org.gnome.TextEditor` | file name | file name |
| System Monitor | `utilities-system-monitor` | `utilities-system-monitor` (8) | | `org.gnome.SystemMonitor` | file name | file name |
| Snipping Tool | `accessories-screenshot-tool` | `accessories-screenshot-tool` (2) | `accessories-screenshot`, `applets-screenshooter` | `org.gnome.Screenshot` | alias | file name |
| Browser | none | `web-browser` (6) | `internet-web-browser` | `org.gnome.Epiphany` | file name | alias |
| Calendar | none (`x-office-calendar` is a file type) | `office-calendar` (7) | `calendar` | `org.gnome.Calendar` | file name | file name |
| Clock | none | `accessories-clock` (5) | `clock` | `org.gnome.clocks` | file name | alias |
| Image Viewer | none | `multimedia-photo-viewer` (7) | `image-viewer` | `org.gnome.Loupe` | file name | category |
| Media Player | none | `multimedia-video-player` (6) | `multimedia-audio-player`, `video-player` | `org.gnome.Totem` | file name | category |
| Logs | none | `utilities-log-viewer` (6) | `logviewer` | `org.gnome.Logs` | file name | file name |
| Sticky Notes | none | `accessories-notes` (5) | `sticky-notes` | `org.kde.knotes` | file name | category |
| Paint | none | `imbatranim-paint` (0) | | `org.kde.kolourpaint` | KolourPaint's | KolourPaint's |
| Diff | none | `imbatranim-diff` (0) | | `org.gnome.Meld` | Meld's | category |
| Code Editor | none | `imbatranim-code-editor` (0) | | `org.gnome.Builder` | Builder's | category |

No theme has a role name for Paint, Diff or Code Editor (`code-editor`, `accessories-code-editor`: 0 of 10), so they
get names of our own that no community theme carries. Our theme carries role names only, never another app's id, so a
Linux app keeps its own icon under it. The Linux apps the OS has run name `firefox`, `chromium` (from its file list),
seven `libreoffice-*`, `gimp`, `org.inkscape.Inkscape`, `foot`, `xterm-color_48x48`, `mpv`, `vlc`, `org.gnome.Evince`
and `org.gnome.eog`.

## 3. Our pack as a theme

Generated in scratch from a copy of `pack.mjs`; GTK 3 resolves every name and alias, and `gtk-update-icon-cache` builds
and validates the cache (exit 0):

```
ImbatranimOS-Apricot-Light/index.theme, scalable/apps/utilities-terminal.svg    Apricot-Dark/, Classic/ alike
ImbatranimOS-Apricot-Light/scalable/apps/terminal.svg -> utilities-terminal.svg  one relative link per alias
ImbatranimOS-Classic-Dark/scalable -> ../ImbatranimOS-Classic/scalable           as Papirus-Dark links Papirus

[Icon Theme]
Name=ImbatranimOS Apricot Light
Comment=The ImbatranimOS app icons, Apricot light
Inherits=hicolor
Example=utilities-terminal
Directories=scalable/apps

[scalable/apps]
Size=48
MinSize=8
MaxSize=512
Type=Scalable
Context=Applications
```

Only `scalable/`: DESIGN.md drops per-size hinting, so PNG folders would be the same drawing rasterised. A file has no
CSS around it, so the tile's `border-radius: var(--k-icon-corner)` becomes `rx` (6, or 0 in Classic).

| Way to keep the theme-and-mode colouring | Measured | Verdict |
|---|---|---|
| **A.** One theme per look, colours baked in (Papirus ships Papirus, -Dark, -Light this way) | 17 SVGs, 8,171 B a look; four looks 25.5 KB, 4.9 KB as tar.gz. GTK draws each file as Chromium does | **Chosen.** Every renderer draws it; the OS switches the theme name with the look |
| **B.** One theme, fills as `var(--k-icon-x, #fallback)` | 10.4 KB. librsvg 2.63.4 and Chromium's `<img>` draw the fallback; inlined under a look's tokens it recolours | Rejected: a file renderer only shows the fallback look, so Linux apps never follow the mode. QtSvg not tried |
| **C.** GTK's `-symbolic` icons | 4.6 KB. GTK 3 repaints the whole drawing in one colour | Rejected: the tile and hue go; every app becomes a grey or accent blob (the sheet's row C) |

`pack.mjs` already holds the drawings and the four looks' colours, so a build step emits the theme folders from it. The
kit's components were ported from it by hand in brief 131; a check that both draw the same shapes keeps them in step.
Inside the web desktop the kit's components stay the drawing: they already recolour.

## 4. How the OS would draw from a theme

The backend looks a name up in the spec's order: the theme, its `Inherits` depth first with a cycle guard, `hicolor`,
`share/pixmaps`. Today's `LinuxAppsService.iconFile` reads `hicolor` only, PNG and SVG only, so XTerm (XPM only) has
no icon. Built-ins skip `hicolor`, where an app's `accessories-calculator` would stand in for ours. Theme files are
someone else's, so:

| Rule | Why |
|---|---|
| Icon, theme and `Inherits` names match `^[A-Za-z0-9._+-]+$`, never `.` or `..` | No path walks out of the icon folders |
| Serve a file only when its real path, links followed, is in `/nix/store` or the user's `~/.local/share/icons` | `iconFile` already checks the store; themes are mostly links (Papirus 51,658, Tela 667,042) |
| Cap `index.theme` at a few hundred KB, bound the `Inherits` depth, cache listings and re-read on the folder's mtime | The spec's 5-second rule; a hostile theme can't stall the backend |
| Send the launcher icon route's headers: `nosniff` and `Content-Security-Policy: default-src 'none'; style-src 'unsafe-inline'; sandbox` | Opening the URL runs nothing |
| Draw a community icon as an `<img>` | An SVG image runs no script and loads nothing; the theme brings its own colours |
| Never inline a theme's SVG; inline only our pack, which is code in the kit | Inlining needs a sanitiser (scripts, `on*`, `foreignObject`, outside `href`, `@import`, `url()`, entities) and still clashes ids |

## 5. Community themes at the pin

Built-ins: role names only (14 at most: Paint, Diff, Code Editor have none), then with the category icon last. Linux
apps: the 17 entries above. Files: 21 Places and MIME names. Sizes: NAR / closure / download.

| Theme (attribute, version) | Licence (repo; nixpkgs meta where it differs) | Size | Files, links | Variants | Built-ins | + category | Linux apps | Files |
|---|---|---|---|---|---|---|---|---|
| Papirus (`papirus-icon-theme`, 20260801) | GPL-3.0; logos stay their trademark holders' (README) | 148.6 MB / 1,035.6 MB / 23.0 MB | 51,661, 51,658 | Papirus, -Dark, -Light; `papirus-folders` (MIT) recolours folders | 14 | 17 | 17 | 21 |
| Adwaita (`adwaita-icon-theme`, 51.0) | LGPL-3 or CC-BY-SA-3.0 US (`COPYING`); meta lists CC-BY-SA-3.0 only | 13.2 / 13.3 / 0.5 MB | 809, 30 | one; symbolic icons follow GTK's colours | 0 | 0 | 0 | 20 |
| Breeze (`kdePackages.breeze-icons`, 6.32.0) | Icons LGPL-3.0-or-later (`COPYING-ICONS`) | 56.4 / 507.9 / 7.1 MB | 15,721, 24,210 | breeze, -dark | 11 | 17 | 0 | 20 |
| Yaru (`yaru-theme`, 26.10.3) | Icons CC-BY-SA-4.0, scripts GPL-3.0 (README) | 97.3 / 135.7 / 44.6 MB (with its GTK and shell themes) | 10,070, 9,430 | 10 accents, light and dark | 12 | 17 | 9 | 21 |
| Tela (`tela-icon-theme`, 2026-07-07) | GPL-3.0 | 189.6 / 1,089.8 / 6.1 MB | 21,282, 667,042 | 15 colours × 3 | 14 | 17 | 17 | 21 |
| Numix Circle (`numix-icon-theme-circle`, 26.02.21) | GPL-3.0; README says GPL-3.0+ | 18.8 / 952.5 / 1.9 MB | 4,699, 8,099 | Circle, Circle-Light, on Numix | 14 | 17 | 17 | 21 |
| Fluent (`fluent-icon-theme`, 2025-08-21) | GPL-3.0; meta says or-later | 34.4 / 34.6 / 4.3 MB | 17,925, 22,396 | Fluent, -dark, -light | 14 | 17 | 17 | 21 |
| WhiteSur (`whitesur-icon-theme`, 2026-09-10) | GPL-3.0; meta says or-later | 48.6 / 48.8 / 4.9 MB | 19,046, 25,574 | WhiteSur, -dark, -light | 14 | 17 | 17 | 21 |
| elementary (`pantheon.elementary-icon-theme`, 9.0.0) | GPL-3.0; meta says or-later | 39.4 / 52.7 / 3.0 MB | 2,859, 971 | one | 8 | 17 | 0 | 21 |
| Numix base (`numix-icon-theme`, 25.10.26) | GPL-3.0 | 33.5 / 933.7 / 1.7 MB | 13,484, 17,403 | Numix, -Light | 3 (11 through Breeze) | 17 | 0 | 21 |

Adwaita 51 has no full-colour app icons (GNOME apps install theirs into `hicolor`). With app ids added, built-ins reach
17 in Papirus, Tela, Numix Circle, Fluent, WhiteSur; 14 Yaru; 12 Breeze, Numix; 8 elementary. Yaru's nine Linux apps:
LibreOffice's seven, Evince, Eye of GNOME. WhiteSur's parent `breeze` and Numix's `AdwaitaLegacy` are not in their
closures; the rest link parents into their own `share/icons`. Papirus's `propagated-build-inputs` pull
`breeze-icons-dev` and Qt (`qtbase` 91 MB, Python 144 MB; 291 paths), 526 MB of it new beside Firefox's closure.

## 6. How a theme arrives

| Way | Cost | Fit |
|---|---|---|
| Baked into the image | Papirus +1 GB, Fluent +35 MB, our three themes 25 KB | Ours only. "Lightweight is identity" rules out a community theme in every image |
| A nixpkgs package in the profile, through the Linux apps machinery | Its closure, shared with apps (Papirus: 526 MB on top of Firefox); removed by GC | Recommended: on demand, from the pin; the OS redistributes nothing, the machine fetches from the cache |
| An archive unpacked into `~/.local/share/icons` | The theme alone (Papirus 149 MB unpacked), no closure | Allowed too: the user's own files, same lookup, same checks |

## 7. What a theme reaches

| Place | Today | With a theme |
|---|---|---|
| Built-ins on the desktop, Start, taskbar, title bars | Kit components in the look's tokens | Ours: unchanged. Community: an `<img>` from the backend's lookup |
| Linux apps' launchers | The app's `hicolor` icon, PNG or SVG | Theme chain first: Papirus, Tela, Numix Circle, Fluent and WhiteSur restyle all 17 entries |
| Files' folders and file types | Lucide glyphs | `places` and MIME names: every surveyed theme has 20 or 21 of the 21. Our pack has none |
| Inside GTK 3 windows (Firefox) | GSettings default `Adwaita`, which has no app icons | Tried under the Wayland host: with GSettings schemas present `settings.ini` is ignored; `GSETTINGS_BACKEND=keyfile` with `icon-theme` in `~/.config/glib-2.0/settings/keyfile` worked; without schemas `gtk-3.0/settings.ini` worked. GTK 3 asks the portal only in a sandbox or with `GTK_USE_PORTAL` |
| Inside GTK 4 windows | Defaults | Read: 4.24.1 on Wayland uses the settings portal only when `org.freedesktop.portal.Desktop` is activatable (a D-Bus service file); the image has none, so `gtk-4.0/settings.ini` decides. No GSettings path |
| Inside Qt 6 windows | `XDG_CURRENT_DESKTOP` unset: Qt's generic theme, no icon theme, `hicolor` | Read: `XDG_CURRENT_DESKTOP=KDE` plus `kdeglobals` `[Icons] Theme=` (the KDE theme reads other kdeglobals keys too) |
| Catalog apps (imbatranim-apps) | Lucide names (`list-todo`, `table`, `gamepad-2` …) | Unchanged: few map (`x-office-spreadsheet` for Sheets), and the descriptor is another repo's contract |

## 8. The look, and prior art

A theme replaces the whole set. A built-in under a community theme: the theme and parents by role name, then the
category icon (one style, but Diff and Code Editor share `applications-development`), then our pack. Settings →
Appearance gets an Icons row: "ImbatranimOS" (follows the look and mode) or an installed theme by `Name`.

| Desktop | Where the theme name lives |
|---|---|
| GNOME | GSettings `org.gnome.desktop.interface icon-theme`, default `'Adwaita'`; GTK reads it through GSettings or the portal |
| KDE | `kdeglobals` `[Icons] Theme=`, default `breeze` (kiconthemes); Qt's KDE theme reads the same key |
| Xfce | xfconf channel `xsettings`, `Net/IconThemeName`, which xfsettingsd publishes over XSETTINGS |
| OS.js | `@osjs/gnome-icons`: 382 PNGs named by the Icon Naming Spec in one flat folder; no `index.theme`, sizes or `Inherits` |
| Puter, daedalOS | Nothing on icon themes in their READMEs. No browser desktop found takes a freedesktop theme |

## Recommendation, follow-ups and open questions

| Recommendation | Follow-up todo |
|---|---|
| Ship our pack as three static themes (Apricot-Light, Apricot-Dark, Classic; Classic-Dark links Classic), generated from `pack.mjs` at build, `scalable/apps` only, spec names plus role aliases: 25 KB in the image | [the pack ships as a freedesktop icon theme](../todos/the-pack-ships-as-a-freedesktop-icon-theme.md) |
| Linux apps follow the look: on each look change the OS writes the theme name to the GSettings keyfile (Linux apps get `GSETTINGS_BACKEND=keyfile`), `gtk-3.0` and `gtk-4.0` `settings.ini`, and `kdeglobals` | [Linux apps follow the desktop's icon theme](../todos/linux-apps-follow-the-desktops-icon-theme.md) |
| The backend's lookup follows the spec inside the store and the user's icon folder; the desktop draws theme files as `<img>` | [the backend looks icons up through a theme](../todos/the-backend-looks-icons-up-through-a-theme.md) |
| Community themes are opt-in, from nixpkgs on demand, never in the image. Fluent and WhiteSur cover what Papirus covers at 35 to 49 MB against its 1 GB closure; which to offer is the owner's call | [Settings offers community icon themes](../todos/settings-offers-community-icon-themes.md) |
| Files' places and file types come later, from a community theme or new drawings. Catalog apps keep lucide | [Files draws places and file types from the icon theme](../todos/files-draws-places-and-file-types-from-the-icon-theme.md) |

Open questions for the owner, on the board ticket:

- Under a community theme, do Paint, Diff and Code Editor borrow KolourPaint's, Meld's and Builder's icons, take the
  category icon, or keep our drawing?
- Which themes Settings offers (Papirus, Fluent, WhiteSur …), and whether the fallback is the category icon or our pack.
- Ship or download: on my reading, not a lawyer's, all ten licences allow redistribution with their notices and GPL-3.0
  art can join the AGPL-3.0 OS; Papirus's README says its logos stay their trademark holders'. Recommended: download.

## Sources, and how far each was read

| What | How | Sources |
|---|---|---|
| Specs | Icon Theme 0.13 read in full; Icon Naming 0.8.90: prose and the Applications, Categories, Places and MIME tables in full, the rest scanned | [Icon Theme](https://specifications.freedesktop.org/icon-theme-spec/latest/), [Icon Naming](https://specifications.freedesktop.org/icon-naming-spec/latest/) |
| Themes, apps, sizes, file lists, coverage | nixpkgs `ff8c1669` (nixos-26.11.2320), the OS's pin: `nix eval`, then `nix path-info -S` and `nix store ls -R` against cache.nixos.org in a throwaway container, nothing installed in the dev store. Coverage from a scratch lookup following section 1 | nixpkgs at the pin |
| GTK 3 | Run: 3.24.52 (Firefox's toolkit at the pin) from the dev store mounted read-only, through PyGObject: lookups, `gtk-update-icon-cache`, and the icon theme GtkSettings gets on a session of the OS's Wayland host. Not Firefox itself; no session bus or portal | [gdkscreen-wayland.c](https://github.com/GNOME/gtk/blob/gtk-3-24/gdk/wayland/gdkscreen-wayland.c), [gdk.c](https://github.com/GNOME/gtk/blob/gtk-3-24/gdk/gdk.c) |
| GTK 4 | Read from source, the pin's 4.24.1 | [gdksettings-wayland.c](https://github.com/GNOME/gtk/blob/4.24.1/gdk/wayland/gdksettings-wayland.c), [gdk.c](https://github.com/GNOME/gtk/blob/4.24.1/gdk/gdk.c) |
| Qt 6 | Read from source, the pin's 6.12.1 | [qgenericunixtheme.cpp](https://github.com/qt/qtbase/blob/v6.12.1/src/gui/platform/unix/qgenericunixtheme.cpp), [qkdetheme.cpp](https://github.com/qt/qtbase/blob/v6.12.1/src/gui/platform/unix/qkdetheme.cpp), [qgnometheme.cpp](https://github.com/qt/qtbase/blob/v6.12.1/src/gui/platform/unix/qgnometheme.cpp) |
| GNOME, KDE, Xfce, Nix | Read from source | [org.gnome.desktop.interface](https://github.com/GNOME/gsettings-desktop-schemas/blob/master/schemas/org.gnome.desktop.interface.gschema.xml.in), [kicontheme.cpp](https://github.com/KDE/kiconthemes/blob/master/src/kicontheme.cpp), [xsettings.xml](https://github.com/xfce-mirror/xfce4-settings/blob/master/xfsettingsd/xsettings.xml), [buildenv.cc](https://github.com/NixOS/nix/blob/master/src/libstore/builtins/buildenv.cc) |
| Licences | Each repository's licence file as GitHub detects it, plus its README's licence section; Adwaita's `COPYING` and Breeze's `COPYING-ICONS` read in full; checked against `meta.license` at the pin | [Papirus](https://github.com/PapirusDevelopmentTeam/papirus-icon-theme), [papirus-folders](https://github.com/PapirusDevelopmentTeam/papirus-folders), [Adwaita](https://github.com/GNOME/adwaita-icon-theme/blob/master/COPYING), [Breeze](https://github.com/KDE/breeze-icons/blob/master/COPYING-ICONS), [Yaru](https://github.com/ubuntu/yaru), [Tela](https://github.com/vinceliuice/Tela-icon-theme), [Numix Circle](https://github.com/numixproject/numix-icon-theme-circle), [Fluent](https://github.com/vinceliuice/Fluent-icon-theme), [WhiteSur](https://github.com/vinceliuice/WhiteSur-icon-theme), [elementary](https://github.com/elementary/icons) |
| Prior art | READMEs only; OS.js's package file list from npm | [OS.js GNOME icons](https://github.com/os-js/osjs-gnome-icons), [Puter](https://github.com/HeyPuter/puter), [daedalOS](https://github.com/DustinBrett/daedalOS) |
