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
