---
summary: Each built-in app has its own icon, a tile in its hue from the kit's icon pack (2026-12-20, brief 131). The same drawings also ship as Linux icon themes in the image, one per look (2026-12-22, brief 190). Settings offers two more sets, Fluent and WhiteSur, downloaded on demand (2026-12-22, brief 191); the owner looked at the three built sets on 2026-12-24 and all stay.
updated: 2026-12-26
---

# Decisions: app icons

Split from [decisions-themes.md](decisions-themes.md) on 2026-12-22. The icon sets followed on 2026-12-24.

## Each built-in app has its own icon
_2026-12-20_ — The 17 built-in apps draw icons from one pack in the kit
(`packages/ui/src/appIcons/`), drawn to `design/icon-pack/DESIGN.md`: a tile
in the app's hue, one paper or screen figure, and marks on it. The hues are
Apricot's five accents and a graphite, as `--k-icon-*` tokens per theme and
mode, never the picked accent; Classic fills them with its own colours. This
overrides the 2026-11-13 redesign's ruling 2 (the OS keeps today's glyphs).
The owner approved the look on 2026-12-20 with the tiles at mid tones, which
revisits their 2026-12-02 answer of a pastel tile. Rejected: pastel tiles;
batch 1's four as drawn ("too different from each other"). **Why**: a pastel
tile can't reach 3:1 on a light surface, and the icon guides agree on one
construction for a set ([research-app-icons.md](research-app-icons.md)).
Built by [brief 131](../briefs/done/131-an-icon-pack-for-the-built-in-apps.md).

## The app icons also ship as Linux icon themes
_2026-12-22_ — The image holds four freedesktop icon themes generated from `design/icon-pack/tools/pack.mjs` at build,
one per look (Classic Dark links Classic), with each look's colours written into the files. They carry role names only,
never another app's id, and Paint, Diff and Code Editor keep `imbatranim-*` names so no other theme answers for them.
The desktop keeps drawing the kit's components, and a test keeps the two sets of drawings the same. Rejected: one theme
with CSS variables (a file renderer shows only the fallback look), GTK's symbolic icons (the tile and hue go).
**Why**: a file has no CSS around it. The measurements are in
[research-linux-icon-themes.md](research-linux-icon-themes.md), section 3. Built by
[brief 190](../briefs/done/190-our-icons-ship-as-a-linux-icon-theme.md).

## Icons: our own set, or Fluent or WhiteSur on demand (2026-12-22)

Settled with the owner on 2026-12-22 (brief 191, from [research-linux-icon-themes.md](research-linux-icon-themes.md)).
Settings → Appearance has a fifth row, Icons: ImbatranimOS (the default), Fluent and WhiteSur. A theme is a nixpkgs
package at the pin, downloaded on the first click by the job that installs a Linux app (4.3 and 4.9 MB), never baked
into the image. An app the theme has no icon for shows our own drawing; Paint, Diff and Code Editor always do. The theme
follows the mode (`-light`, `-dark`), a Linux app takes the theme's icon when it has one, catalog apps keep theirs, and
a theme removed in Linux apps puts the choice back to our own. The install job gives Fluent `--priority 8` and WhiteSur
`9`: both carry `hicolor/index.theme`, nix takes two such packages only at different priorities, and an app's 5 still
wins. [Folders and file types](decisions-linux-apps-icons.md) follow too. Rejected: Papirus (1 GB on disk), a
theme in every image, and a category's or a similar app's icon as the fallback (Diff and Code Editor would share one).
**Why:** two whole sets for 5 MB each, and nothing in the image or on the wire for a machine that keeps our own.

**A Linux app's icon is as large as a built-in one** (2026-12-26, brief 278, approved with
[its drawing](../../design/278-a-linux-apps-icon-fills-its-tile/README.md)). On the desktop and in Start it fills the
place under every set, with no tile, no shadow and nothing clipped, and a selected one gets the edge around it. An app
without an icon keeps the line icon on the tile. The owner saw a 16 px picture scaled up and a square that fills the
whole place, and accepted both. **Why:** an app's icon has a shape of its own, as a theme's has, and at half the size on
a white tile the two kinds looked unlike each other side by side. The list of apps in Settings draws each icon with the
tile of Start's list, `RowTile`, so the two lists can't drift apart (brief 279).

**The owner looked at the three built sets on 2026-12-24** (two contact sheets: the desktop, Start, the taskbar and
Settings, light and dark, on a desktop and a phone screen) and all three stay as built. WhiteSur's drawings follow
macOS closely (the Finder face, the Safari compass, the Photos flower): it stays in the row, and out of every picture
this repository publishes (planner, offered with the question and not objected to).
