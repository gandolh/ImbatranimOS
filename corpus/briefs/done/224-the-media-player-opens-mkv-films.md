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

## Outcome (2026-12-27)

Built, after a trial that passed its bar. Ready for deploy (`server`). `<video>` still gets every file it plays. The Media Player rewraps
only an `.mkv`, or a film that `<video>` refused. The code is in `apps/add-ons/media-player/src/film/`: `openFilm.ts` converts,
`bufferWindow.ts` says what is held, `fileInRanges.ts` reads the file and `dolby.ts` is the second chunk. `lib/filmWay.ts` picks the way.

**A large film over a slow link starts and seeks slowly.** In the trial a 1080p film of 8.5 Mbit/s with 10 s between key frames, over
50 Mbit/s, started in 3.0 to 3.7 s and took up to 10.7 s for a seek. The owner accepted the player
as it is on 2026-12-27: "sure, merge it now. It's ok if it is not incomplete."

- **An MKV goes the new way without asking `<video>` first.** Chrome opens one with Dolby sound and plays it silent, never shows a frame
  of one with an HEVC picture, and reports no error for either.
- **Two packages,** `mediabunny` and `@mediabunny/ac3`, both pinned at 1.66.8. Gzipped: 106 kB with our own part, 306 kB for Dolby, and a
  worker of 294 kB. The Dolby chunk holds the worker's text a second time, and we use under 2 kB of it. The reasons and the licences are on
  [the decisions page](../../wiki/decisions-sessions-and-weight.md#the-browsers-own-player-first-and-an-mkv-rewrapped-in-the-tab).
  Their licence texts and a notice ship in the desktop's `licenses/`.
- **The policy gained `media-src 'self' blob:`** and nothing else. The Dolby worker is a file of ours, since a `blob:` one is refused.
- **Five faults were mended, each with a test.** The piece being shown was dropped when key frames were far apart, and a film trimmed after
  its last piece never ended; both came from the trial's code. A film refused twice was opened again for ever, a film that failed took the
  window's second with it, and the play button turned to Pause under the error.

Where it differs from the brief:

- `apps/core/vite.config.ts` has no new line: the dev server sends no policy. A refused `blob:` shows only in the built desktop.
- The sound is read no further than a second past the picture, so both come from the same part of the file.
- "Playback was blocked by the browser" no longer covers a message already shown.
- An MKV the new way can't open goes to `<video>`.

Walked in the built desktop in Chromium, with films of an hour, on a machine that was busy at times:

| Acceptance | Evidence |
|---|---|
| The first two films within the bar | At 1280x800, two rounds. First frame, limit 2000 ms: 124 and 177 (AAC), 397 and 427 (Dolby); the MP4 took 96 and 103. Worst of ten seeks, limit 1500 ms: 51 and 60, 228 and 742. Sound against picture after the seeks, less the MP4's own offset, limit 80 ms: 14 and 25, 41 and 46. Memory over the MP4 after four minutes at 4x and ten seeks, one round, limit 200 MiB: 26 and 96. At 390x844 both films play, **not measured there** in the built desktop; the trial's page passed the bar at that size. |
| The third plays or names HEVC | "This browser can't play this file format." and "The container is supported, so it is the codec inside that this browser lacks. H.265/HEVC is the usual one." |
| An MP4, a WebM and an MP3 load none of the new code | At both sizes: no new chunk and no worker. The lists weren't set beside those of the build before. |
| The server's CPU is that of sending a file | A minute of playing: 0.66 s for 25 MiB (AAC) and 0.49 s for 29 MiB (Dolby). The MP4 took 2.76 s, because Chrome reads far ahead of it (272 MiB). 200 MiB sent whole took 1.28 s, so a MiB of an MKV costs 2.6 to 4.1 times that. No process was started. |
| `npm run check` | Not run in this brief's rounds. The player's tests, the policy's spec, the type check, eslint, prettier and the production build pass. |

Also seen: a Dolby film moved to 42:12, played on and reloaded came back to the second it had reached, paused; a film played to its end stops
there; the policy refused nothing, and the Dolby worker came from the desktop's own address.

Not run: the film of real size in the built desktop, the numbers at phone size, knip after the last mends, Android, and Safari on an iPhone.

Left as todos: [silent DTS and TrueHD sound](../../todos/a-film-with-dts-or-truehd-sound-plays-silent.md),
[frames dropped at 4x](../../todos/an-mkv-drops-two-frames-in-five-at-4x.md),
[colours of a film that names no matrix](../../todos/a-film-that-names-no-colour-matrix-has-wrong-colours.md),
[the player at phone width](../../todos/the-media-player-at-phone-width.md),
[licence texts of the web build](../../todos/the-web-build-ships-few-licence-texts.md) and
[the palette's order of apps](../../todos/the-command-palette-doesnt-rank-apps.md).
