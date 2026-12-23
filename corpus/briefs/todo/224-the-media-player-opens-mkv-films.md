# Brief 224: The Media Player opens MKV films

**Depends on:** nothing.

**Builder:** Opus: streaming a film into the browser's own player while someone seeks in it.

**Before you start:** run `brief-board guide`.

Filed 2026-12-23 from [the weight and reach research](../../wiki/research-weight-and-reach.md). Calls marked (planner)
are Claude's. Line numbers are from that day.

## Context

The Media Player gives a file's address to `<video>` (`TrackStage.tsx:376`). Browsers rarely open an MKV, and don't
decode the Dolby sound many films carry, so a downloaded film shows "This browser can't play this file format". Often
the picture inside is ordinary H.264. Only the wrapping is in the way.

[Mediabunny](https://mediabunny.dev/guide/supported-formats-and-codecs) (MPL-2.0) reads MKV, MOV, TS and more in the
tab, from a file it fetches in ranges, which our server answers already. Its
[conversion](https://mediabunny.dev/guide/converting-media-files) can copy the picture unchanged into MP4, starting at
any second. `@mediabunny/ac3` decodes Dolby sound.

## Decisions

All settled. None is open.

- **The browser's own player first.** The new way starts only when `<video>` refuses the file, or for an `.mkv`, so
  nothing that plays today changes.
- **Rewrapped in the tab, never on the server.** The picture is copied, not encoded. The sound is copied too, or
  decoded and encoded again when the browser can't play it. The result goes to the same `<video>` through Media Source
  Extensions, so the controls, full screen and subtitles stay.
- **At most 60 s ahead and 30 s behind** in memory (planner). A seek outside that starts the conversion again there.
- **The first sound track and no menu.** Choosing a track, and subtitles inside the MKV, would be new things on the
  screen: a later brief, drawn first.
- **What still can't play says why:** HEVC on a device that can't decode it names HEVC, as today's hint does.
- **Loaded only when needed,** in a chunk of its own. The Dolby part is a second one.
- **The policy gains `media-src 'self' blob:`** in `apps/backend/src/security-headers.ts`, since Media Source needs a
  blob address. Nothing else is loosened.
- **An iPhone keeps today's message** if its Safari can't do this. The phone that counts is Android.

## Files you OWN

- `apps/add-ons/media-player/` with its tests
- `security-headers.ts` and its spec, and the same line in `apps/core/vite.config.ts`
- `corpus/log.md`

## Files you must NOT touch

- `apps/backend/src/modules/files/`, the player's look

## What to do

1. **A trial first,** on a page of its own: an MKV with H.264 and AAC, one with H.264 and Dolby, one with HEVC, each
   an hour long, made with ffmpeg from a test picture. The bar: playing within 2 s, a seek within 1.5 s, no more than
   200 MiB on top of an MP4 of the same film, and picture and sound together within 80 ms after ten seeks. If it
   fails, write down why and stop.
2. Build it in, with tests for the choice of way and for the window of buffered time.

## Acceptance

- The three films in Chromium on a desktop and at phone size: the first two play and seek within the bar, the third
  plays or names HEVC.
- An MP4, a WebM and an MP3 load the same files as before, and none of the new code.
- The server's CPU while a film plays is that of sending a file.
- `npm run check` exits 0. Deploy step: `server`, the owner's.
