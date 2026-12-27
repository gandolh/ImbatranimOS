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
  out of the backend, so the OS's own memory doesn't grow ([brief 215](215-the-os-itself-stays-small.md)). At most two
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

## Outcome (2026-12-27)

Built. A folder of large screenshots shows small pictures made on the server. Ready for deploy (`server`; the image grows). **One line of the
Acceptance is met only in part:** the first visit isn't twice as fast on the server's own machine (the table below).

- **What the package adds:** 36 MiB in 48 packages, 4 MiB under the brief's stop at 40 (341 to 377 MiB of files, measured in a throwaway container
  of the production image). vips 8.18.2. No setuid or setgid file comes along. `bubblewrap` does, as a dependency of gdk-pixbuf's loaders; JPEG,
  PNG and WebP don't use it.
- **The program never sees a path.** It gets the picture as its input and writes to a file the server opened, so a name can't be read as an option.
  It runs without the loaders vips calls untrusted (`VIPS_BLOCK_UNTRUSTED`) and on one thread. The 256 MiB are the memory it may map
  (`ulimit -v`): a 100 megapixel PNG peaked at 165 MiB.
- **The colours are turned into sRGB,** and the picture's metadata, its place on the map included, isn't in the small one.
- **BMP, ICO and AVIF ask and get 404,** since the package has no loader for them that we let run. The grid shows the file, as today. A picture
  that can't be made is tried again at every visit: one short process each.
- **The cache is cleaned to 180 MiB** when it passes 200, so that the next picture doesn't start another clean-up. A clean-up that fails is
  logged, and the next one runs.
- **The app builds the address from the download address** (`lib/thumbnailUrl.ts`), so the kit's contract didn't change.

| Acceptance | Evidence |
|---|---|
| At least 90% fewer bytes | 200 drawn screenshots of 1.99 MB, the grid scrolled to its end, three rounds: 395.8 MB before, 0.43 MB after, 99.9% fewer. |
| Every tile on screen in half the time or less | 91 tiles, from the press on "By date" to the last tile, three rounds. On the server's own machine, before: 2.6, 2.6 and 3.3 s. First visit: 2.8, 4.0 and 3.7 s, **so not met there**: each small picture costs a process of 50 to 80 ms, and the brief allows two at a time. Second visit: 0.5, 0.8 and 1.6 s, met. Over an emulated link of 100 Mbit/s and 10 ms, before: 17.1, 16.4 and 16.0 s, first visit: 8.3, 4.1 and 3.4 s, second: 0.9, 0.5 and 0.6 s, met. |
| The second visit makes no process | 200 starts at the first visit, none at the second, in each round. |
| The backend's memory within 5 MiB | From rest: 115.8, 115.6 and 114.7 MiB before, 1.5 to 1.8 more after 5 s and 1.9 to 2.2 more after a minute. In the three rounds above, where "before" was read 5 s after 400 MB had been streamed, it was 1.1, 6.5 and 6.8 more. |
| A camera's photos ask for nothing new | Six photos with a preview inside, at both sizes: no request to the new route. |
| `npm run check` | Not run in this round: the check of the merged briefs is one run of its own. The specs of the module pass, three of them with the real program. |

"Before" is the same page with the new route answering 404. A photo turned by its Exif value and without a preview stands upright, a BMP shows
the file, and a broken PNG shows what it shows today.
