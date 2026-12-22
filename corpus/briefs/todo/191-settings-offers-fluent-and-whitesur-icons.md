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

## Decisions

All settled. None is open.

- **Fluent and WhiteSur, next to our own** (owner, 2026-12-22). Papirus was turned down for its 1 GB on disk.
- **When a theme has no icon for a built-in app, the app shows our own drawing** (owner, 2026-12-22), never the
  category's or a similar app's. Paint, Diff and Code Editor always do.
- **The themes come from nixpkgs at the pin, on demand, never in the image** (planner), through the same job that
  installs a Linux app (`linux-apps.service.ts:444`, `install`). The packages are `fluent-icon-theme` and
  `whitesur-icon-theme`.
- **A theme follows light and dark** (planner). Both ship a `-light` and a `-dark` variant. Look at both on our
  surfaces before choosing which goes with which mode.
- **The icon changes in one place, the app registry** (planner). About twelve places draw `app.icon`, and none of them
  learns about themes.
- **Catalog apps keep their own icons.** Linux apps take the theme's icon when it has one, else their own.
- **A theme removed in Linux apps** puts the choice back to our own.

## Files you OWN

- `apps/core/src/modules/settings/AppearanceSettings.tsx` and its test
- `apps/core/src/shared/store/appearanceStore.ts` and its tests
- `apps/core/src/manifest.ts`, `apps/core/src/modules/linux-windows/launchers.tsx`,
  `apps/core/src/shared/lib/packIcon.ts`
- `corpus/wiki/decisions-themes.md`, `corpus/wiki/glossary-themes.md`, `corpus/todos/`

## Files you must NOT touch

- `packages/ui/src/appIcons/`, `apps/backend/`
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
5. Ask for the names in section 2 of the research: the file name, then the aliases. Leave out the column with other
   apps' ids.

## Acceptance

- Tests cover: an icon the theme lacks, an unknown saved choice, a failed download, and a theme that was removed.
- Captures of the desktop, Start, the taskbar and Settings in each choice, light and dark, on a desktop and a phone
  screen. No icon is cut, blurred or on a double tile.
- Switching the mode switches the variant with no reload.
- With our own set chosen, no icon request leaves the browser for a built-in app.
- `npm run check` exits 0.
- **Owner:** look at the three sets on the desktop, and say if one of them looks wrong.
