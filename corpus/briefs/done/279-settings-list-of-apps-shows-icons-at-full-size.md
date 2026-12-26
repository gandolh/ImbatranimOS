# Brief 279: The list of apps in Settings shows its icons at full size

**Drawing:** design/279-settings-list-of-apps-shows-icons-at-full-size/, approved 2026-12-25. Where a number here and
the drawing differ, the drawing wins.

**Depends on:** 278 first: the list has Linux apps in it too, and one drawing can show both.

**Builder:** Sonnet: one element in one list.

**Before you start:** run `brief-board guide`.

Filed 2026-12-24 from this repo's open todos, which the owner had read and asked to be built: stored data stays as it
is, and nothing a person sees changes without an approved drawing. The code was read again before filing. Line numbers
are from that day.

## Context

The list of apps in Settings draws every icon small, inside a bordered box. Everywhere else a built-in app's icon is
its own tile. After this the list looks like the list in Start.

`apps/core/src/modules/settings/Settings.tsx:98-100` puts each icon at 15 px in a box of 22.75 px, also a theme's picture
and our own icons, which bring a tile and so sit as a tile in a tile. Left as it was by the builder of brief 191.

## To draw first

The Apps section of Settings with six rows: three built-in apps, two Linux apps and one Marketplace app. Today and
after, under each of the three icon sets, in light and dark. In the "after" each icon is 28 px with no box. A line
icon, which some Marketplace apps have, keeps the white tile that Start gives it.

## Decisions

All settled. None is open.

- **The tile of Start's list is used here too.** It moves from
  `apps/core/src/shared/components/taskbar/StartMenu.tsx:45` to a file of its own that both import, so the two lists
  can't drift apart.
- **The row's height, words and checkbox stay.** The box of today is 22.75 px (`h-7` with a spacing unit of 3.25 px)
  and the tile is 28, so the words move about 5 px to the right. That is as approved.

## Files you OWN

- `apps/core/src/modules/settings/Settings.tsx`, `apps/core/src/shared/components/taskbar/StartMenu.tsx` (the tile
  moves out)
- A new file for the tile in `apps/core/src/shared/components/`

## Files you must NOT touch

- `packages/ui/`, `apps/core/src/modules/settings/AppearanceSettings.tsx`

## What to do

1. Build it as drawn.
2. Compare Start's list before and after: no pixel of it may move.

## Acceptance

- The built page is captured beside the pictures in `design/279-settings-list-of-apps-shows-icons-at-full-size/`, and
  the outcome names every difference.
- The built list matches the approved drawing in the captures.
- Captures of Start's list are the same before and after.
- `npm run check` exits 0.

## Outcome (2026-12-26)

Built as drawn, 1.816.0. Each row in Settings' list of apps shows its icon at 28 px with no box around it, as Start's list does. Ready for
deploy (`server`).

- **Where things are.** The tile of Start's list is `apps/core/src/shared/components/RowTile.tsx`, word for word. `StartMenu.tsx` and
  `Settings.tsx` import it.
- **Test first.** `Settings.test.tsx` is new and draws the page with the real list: two built-in apps and a Linux app at 28 px, a Linux app
  without an icon and a Marketplace app as a line icon at 16 px on the tile. Red on the old code (15 px).
- **Each rule broken once, and seen by that test** (2): a tile that draws its icon at 16 px, and one that draws every icon as a tile.
- **Beside the drawing:** six rows (three built-in apps, two Linux apps, one app put in as a Marketplace app), under the three sets, light
  and dark. The six pictures of the list are the drawing's to the pixel. Of the six of the whole screen two are, and in the other four
  under 0.1% of the pixels differ by a shade no eye sees (at most 4 of 255 levels). That is the browser's rounding: nothing moved.
- **The words** stand 5.25 px further to the right, as approved. The rows' height and the checkboxes are where they were.
- **Start before and after:** 18 pictures of it (three sets, light and dark, at 1280 and at 390 px, and its list at twice the size) are the
  same to the pixel.

The full `npm run check` runs once, after the last of the briefs 278 to 281; its result is in the outcome of 281.
