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
