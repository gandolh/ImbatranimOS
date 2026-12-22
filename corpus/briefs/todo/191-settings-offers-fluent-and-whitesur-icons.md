# Brief 191: Settings offers Fluent and WhiteSur icons

**Depends on:** 189.

**Builder:** Opus: a new choice in Appearance that reaches every place an app icon is drawn.

**Before you start:** run `brief-board guide`.

Filed 2026-12-22, after the owner answered its open questions the same day. Calls marked (planner) are Claude's. Line
numbers are from that day.

## Context

Settings, Appearance gets a fifth row, Icons, with three choices: ImbatranimOS, Fluent and WhiteSur. Our own set stays
the default.

The two others are free icon themes for Linux. They download when they are chosen, 4.3 and 4.9 MB, and take 35 and 49
MB on disk. Sections 5, 6 and 8 of [the research](../../wiki/research-linux-icon-themes.md) compare ten themes.

Brief 189 built the lookup and its two routes, and its outcome note found two things this brief has to know:

- `nix profile add` refuses the second theme. Both packages carry `hicolor/index.theme`, and nix takes two packages with
  the same file only when their priorities differ.
- In both themes the light and the dark variant draw all 14 app icons from the same files.

## Decisions

All settled. None is open.

- **Fluent and WhiteSur, next to our own** (owner, 2026-12-22). Papirus was turned down for its 1 GB on disk.
- **When a theme has no icon for a built-in app, the app shows our own drawing** (owner, 2026-12-22), never the
  category's or a similar app's. Paint, Diff and Code Editor always do.
- **The themes come from nixpkgs at the pin, on demand, never in the image** (planner), through the same job that
  installs a Linux app (`install` in `linux-apps.service.ts`). The packages are `fluent-icon-theme` and
  `whitesur-icon-theme`.
- **Each theme package gets its own fixed priority in the install job:** `--priority 8` for Fluent and `9` for WhiteSur.
  A normal app has 5, and the lower number wins, so an app's own icon beats both. Then both themes can be installed
  together, in either order.
- **A theme follows light and dark** (planner): the `-light` variant in light mode, `-dark` in dark. For app icons this
  changes nothing today, because both draw the same files. Folder icons may differ, and brief 193 looks at that.
- **The icon changes in one place, the app registry** (planner). About twelve places draw `app.icon`, and none of them
  learns about themes.
- **Catalog apps keep their own icons.** Linux apps take the theme's icon when it has one, else their own.
- **A theme removed in Linux apps** puts the choice back to our own.

## Files you OWN

- `apps/core/src/modules/settings/AppearanceSettings.tsx` and its test
- `apps/core/src/shared/store/appearanceStore.ts` and its tests
- `apps/core/src/manifest.ts`, `apps/core/src/modules/linux-windows/launchers.tsx`,
  `apps/core/src/shared/lib/packIcon.ts`
- `install` in `apps/backend/src/modules/linux-apps/linux-apps.service.ts`, only the priority, and its spec
- `corpus/wiki/decisions-themes.md`, `corpus/wiki/glossary-themes.md`, `corpus/todos/`

## Files you must NOT touch

- `packages/ui/src/appIcons/`, the rest of `apps/backend/`
- `apps/add-ons/file-manager/`. Folders and file types are brief 193.

## What to do

1. Store the choice beside the theme and the mode. A saved choice this version doesn't know becomes our own.
2. Add the row as a radio group like the other four, each choice with a small sample of icons. A choice that isn't
   installed says its download size before it is clicked, shows the job's progress, and is applied when the job ends.
   A failed download leaves the old choice and says why.
3. Draw a themed icon as an `<img>`, never inline. While it loads and when it fails, show ours, without the row
   jumping.
4. An icon drawn from a theme brings no tile of ours. Check the desktop, Start and the taskbar, where the pack's icons
   fill a tile (`packIcon.ts`).
5. Give the two theme packages their priorities in the install job. Then install both in the dev container, once in each
   order.
6. Ask for the names in section 2 of the research: the file name, then the aliases. Leave out the column with other
   apps' ids.

## Acceptance

- A spec holds the arguments of the install job for both themes and for a normal app, which gets no priority. In the dev
  container both themes are installed together, in either order.
- Tests cover: an icon the theme lacks, an unknown saved choice, a failed download, and a theme that was removed.
- Captures of the desktop, Start, the taskbar and Settings in each choice, light and dark, on a desktop and a phone
  screen. No icon is cut, blurred or on a double tile.
- Switching the mode asks for the other variant with no reload. The app icons look the same.
- With our own set chosen, no icon request leaves the browser for a built-in app.
- `npm run check` exits 0.
- **Owner:** look at the three sets on the desktop, and say if one of them looks wrong.
