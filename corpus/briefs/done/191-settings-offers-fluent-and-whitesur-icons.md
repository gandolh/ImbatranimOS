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

## Outcome (2026-12-24)

Done in the commit ending in "(brief 191)", 1.736.0. Ready for deploy.

- **The row.** Settings → Appearance has a fifth row, Icons: a radio group of three cards in the shape of the
  Wallpaper row's, ImbatranimOS ("Built in"), Fluent and WhiteSur. A card shows three sample icons (Terminal, File
  Manager, Browser). A theme that isn't installed shows a download mark and "Downloads 4.3 MB" or "Downloads 4.9 MB".
  A click starts the Linux apps install job: the card says "Downloading…", a line under the row says "Downloading
  Fluent. The icons change when it is here." with the job's last log line, and the theme is applied when the job
  ends. A failure leaves the choice and says "Fluent was not downloaded: " with nix's last `error:` line, the way the
  command ended, or the backend's own sentence (the 409 while another job runs). An installed theme says "Downloaded"
  and is applied at once.
- **The choice** is `icons` in the appearance blob, beside the theme and the mode: `imbatranimos`, `fluent` or
  `whitesur`. Anything else reads as our own.
- **The icon** changes in the app registry: `manifest.ts` wraps each built-in app's icon with `themedIcon`
  (`linux-windows/themeIcon.tsx`). Under a theme it is an `<img>` from `theme-icon`, asked by the names of section 2,
  the file name and then the aliases. Our drawing stays in the same box while the image loads and when the theme has
  none. Paint, Diff and Code Editor ask for nothing. While the mode's other variant loads, the first one's picture
  stays up.
- **No tile of ours.** The desktop and Start still draw a built-in app's icon at the tile's full size. The tile's
  frame (`PACK_TILE` in `packIcon.ts`) drops its clip, its shadow and Classic's ring when it holds a theme's image
  (`:has(img[data-theme-icon])`), so no place that draws an icon knows of themes. The taskbar and the title bars
  drew the icon bare already.
- **Linux apps** ask their launcher list and icons with `theme`, so they take the theme's icon when it has one.
- **A removed theme** puts the choice back to our own in two places: when the launchers are read (sign-in, after a
  job, when the choice or the mode changes), and in Settings when any job's answer arrives. The second was needed:
  `nix profile remove` took 88 ms in the dev container, and the Linux apps pane acts only on a job it saw running.
- **The install job** gives `fluent-icon-theme` `--priority 8` and `whitesur-icon-theme` `--priority 9`. An app gets
  none.

**With the real themes in the dev container** (a backend of our own, on its own home, Nix state and runtime folder),
through the row itself: Fluent then WhiteSur, and after both were removed in Linux apps, WhiteSur then Fluent. `nix
profile list` showed both each time, Fluent at priority 8 and WhiteSur at 9. With our own set chosen the browser
asked for no icon on the desktop, in Start and with a window open. Under a theme it asked 14 addresses for a variant.
A click on Dark asked the 14 of the other variant with no reload, and each of the 14 files has the same bytes in both
variants. The captures (three sets, light and dark, 1280 x 800 and a 390 x 844 touch screen) stayed out of git.

**Found while looking at the captures, and repaired:** on a phone the chosen badge covered the third sample icon, so
on a card narrower than 168 px the samples sit under the badge.

**Checks changed on purpose:** the row-order and Tab-order tests of Appearance now name Icons, and the test of the
blob the old migration writes now expects `icons`.

**For the next briefs:** `themeIconUrl(folder, names)` and `iconThemeFolder(state)` are what a file-type icon needs
(brief 193), and the frame rule keys on `img[data-theme-icon]`. What the row left open is in
[the todo](../../todos/what-the-icons-row-left-open.md).

**Checks run:** `npm run check` in the dev container, in a folder of our own with a fresh `npm ci` (exit 0; the
backend's tests went from 2187 to 2188, its e2e stayed at 254), each rule broken once to see its test fail (12
breaks, 12 caught), `npm run check:fast` on the host (exit 0), `bash corpus/lint.sh` (exit 0). **Checks skipped:**
the image build and its health check, the controller's step. **Owner steps:** from the vps-deploy checkout,
`node cli.ts imbatranim-os all`; then look at the three sets on the desktop and say if one of them looks wrong.

**Added 2026-12-24, after the hand-back:** the owner looked at the three sets on the two contact sheets and all three
stay ([decisions-app-icons.md](../../wiki/decisions-app-icons.md)). The last Acceptance line is met.
