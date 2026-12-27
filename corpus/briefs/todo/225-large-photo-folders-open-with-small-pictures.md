# Brief 225: Large photo folders open with small pictures

**Depends on:** nothing. Not beside 200, which changes the files module.

**Builder:** Sonnet: one route, one cache and one line in the viewer.

**Before you start:** run `brief-board guide`.

Filed 2026-12-23 from [the weight and reach research](../../wiki/research-weight-and-reach.md). Calls marked (planner)
are Claude's. Line numbers are from that day.

## Context

The Image Viewer's date grid shows the small preview a camera stores inside its JPEG ([round
27](../../wiki/research-performance-sweep-6.md), 93.6 to 4.1 MiB for 32 photos). A picture without one is downloaded
whole for a tile of about 88 px (`DateGrid.tsx:174`): screenshots, PNG and WebP files, edited photos, and photos that
went through a chat app. Brief 90 named a thumbnail route as the next step.

## Decisions

All settled. None is open.

- **Only for pictures without a preview of their own.** The Exif way costs no request and stays first.
- **Made by `vipsthumbnail`,** from Alpine's `vips-tools`, one short process per picture (planner). The library stays
  out of the backend, so the OS's own memory doesn't grow ([brief 215](../done/215-the-os-itself-stays-small.md)). At most two
  at a time, 10 s and 256 MiB each.
- **256 px on the long side, WebP, turned upright** (planner).
- **Kept in `~/.cache/imbatranim/thumbnails/`,** named by a hash of path, size and modified time, at most 200 MiB, the
  oldest used going first. Linux desktops share a folder of PNG thumbnails, and we don't use it: PNG would be several
  times the bytes on the way to the tab, and few Linux apps here would ever read it.
- **A cache isn't backed up.** The backup leaves `~/.cache/imbatranim` out already (`backup.service.ts:219`).
- **What can't be made** answers 404 and the grid shows the file itself, as today. SVG, GIF and files under 64 KiB
  don't ask.
- **Files doesn't show pictures in its list.** That would be a new look, drawn first.

## Files you OWN

- A new `apps/backend/src/modules/thumbnails/` with its specs, behind the same path checks as `files`
- `apps/add-ons/image-viewer/src/DateGrid.tsx` and `lib/`, with tests
- `infrastructure/Dockerfile` (one package), `docs/architecture.md`, `corpus/log.md`

## Files you must NOT touch

- `exifThumbnail.ts`'s rules, `apps/backend/src/modules/files/` beyond exporting what the new module needs

## What to do

1. Write down what the package adds to the image. If it is over 40 MiB, stop and report.
2. The route with its specs: a path outside the home, a link that leads out, a broken picture, a 100 megapixel one,
   two requests for one picture.
3. The grid, then 200 screenshots of 2 MB in a folder.

## Acceptance

- That folder's date grid at 1280x800: at least 90% fewer bytes, and every tile on screen in half the time or less.
  The second visit makes no process.
- The backend's memory after it is within 5 MiB of before.
- A camera's photos ask for nothing new.
- `npm run check` exits 0. Deploy step: `server`, the owner's.
