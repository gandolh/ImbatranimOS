# Brief 278: A Linux app's icon is as large as the others on the desktop and in Start

**Drawing:** design/278-a-linux-apps-icon-fills-its-tile/, approved 2026-12-25. Where a number here and the drawing
differ, the drawing wins.

**Depends on:** none. Not beside 211, which edits the same launcher file.

**Builder:** Sonnet: one mark on an icon, checked on many screens.

**Before you start:** run `brief-board guide`.

Filed 2026-12-24 from this repo's open todos, which the owner had read and asked to be built: stored data stays as it
is, and nothing a person sees changes without an approved drawing. The code was read again before filing. Line numbers
are from that day.

## Context

On the desktop and in Start a Linux app's icon is half the size of the others and sits on a white tile. Under Fluent
or WhiteSur the built-in apps fill the whole place, so the two kinds look unlike each other side by side.

`toAppConfig` (`apps/core/src/modules/linux-windows/launchers.tsx:86-101`) makes a plain image with no `tile`, so
`isPackIcon` (`apps/core/src/shared/lib/packIcon.ts:4`) says no. The desktop then draws it at 20 px in a 40 px white
tile (`apps/core/src/shared/components/desktop/DesktopIcon.tsx:146-150`), and Start at 22 px in 52 and 16 px in 28
(`apps/core/src/shared/components/taskbar/StartMenu.tsx:348-356` and `:45-54`). Seen by the builder of brief 191.

## To draw first

The desktop and Start with Firefox, LibreOffice Writer and an app that has no icon of its own, between built-in apps:
today and after, under each of the three icon sets, in light and in dark, and once at phone width. In the "after" the
Linux app's picture has the size of a built-in one and no white tile, with its selection drawn as an edge around it.

## Decisions

All settled. None is open.

- **It is drawn as an icon theme's picture is drawn today:** full size, no tile, no shadow and nothing clipped, by the
  rule that `PACK_TILE` has for an image marked `data-theme-icon`. A Linux app's icon has a shape of its own, whatever
  set is chosen.
- **A tiny picture is scaled up and looks blurred, and a full square looks heavy.** The owner saw both and accepted
  them: an app's icon keeps its own shape.
- **An app without an icon keeps the tile** with the line drawing in it, as every line icon does. The tile is white in
  the light mode and dark brown in the dark one.
- **Title bars, the taskbar and the switcher don't change:** they draw the icon with no tile already.

## Files you OWN

- `apps/core/src/modules/linux-windows/launchers.tsx` and its tests. The image is marked `data-theme-icon` and the
  icon gets a `tile`, so `apps/core/src/shared/lib/packIcon.ts` needs no change.
- `corpus/wiki/decisions-app-icons.md` (it has room)

## Files you must NOT touch

- `packages/ui/src/appIcons/`, `apps/backend/`

## What to do

1. Build it as drawn.
2. Look at a picture that is square and full to its edges, one with a shadow of its own, and a small PNG that is
   scaled up.

## Acceptance

- The built page is captured beside the pictures in `design/278-a-linux-apps-icon-fills-its-tile/`, and the outcome
  names every difference.
- The built desktop matches the approved drawing in the captures, in light and dark.
- `apps/core/src/shared/components/desktop/DesktopIcon.test.tsx` passes unchanged.
- `npm run check` exits 0.

## Outcome (2026-12-26)

Built as drawn, 1.815.0. A Linux app's icon fills its place on the desktop and in Start, under each of the three sets. Ready for deploy
(`server`).

- **Where things are.** `toAppConfig` in `launchers.tsx` marks the image `data-theme-icon` and gives an icon that has a picture a `tile`.
  `packIcon.ts`, the desktop's icon and Start's list are as they were: they had the rule for a theme's picture already.
- **The value of `tile` is `transparent`.** Only its being there is read (`isPackIcon`). No place draws with it.
- **Test first.** `launchers.test.ts` draws both kinds of app as the desktop does: the picture at 40 px with its mark, and the line icon at
  20 px on the tile for an app without one. Red on the old code (20 px).
- **Each rule broken once, and seen by that test** (3): the mark gone (a tile's shadow and corner around the picture), the `tile` gone
  (half the size), and a `tile` for every app (a line icon at 40 px).
- **Beside the drawing:** the same desktop with the same invented apps, 36 pictures: the desktop, a part of it with four chosen icons, and
  Start, under the three sets, light and dark, at 1280 and at 390 px. Every one is the drawing's to the pixel, so there is no difference
  to name. Against the desktop of before only the Linux apps' icons moved.
- **The three to look at:** the square one is full to its edges and heavier than its neighbours, the one with a shadow keeps its own and
  gets none of ours, and the one of 16 px is scaled up and blurred. The edge of a chosen one is a built-in icon's, under all three sets.
- **Under "Recent" in Start** the row of a file goes on showing its app small on the tile, a built-in app's and a Linux app's alike.

`DesktopIcon.test.tsx` passes unchanged. The full `npm run check` runs once, after the last of the briefs 278 to 281; its result is in
the outcome of 281.
