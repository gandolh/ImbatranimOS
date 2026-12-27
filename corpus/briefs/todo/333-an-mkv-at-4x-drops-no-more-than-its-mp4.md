# Brief 333: An MKV at four times the speed plays about as smoothly as its MP4

**Depends on:** 331, which changes the same file.

**Builder:** Opus: the cause isn't known, and the answer may be that it can't be mended here.

**Before you start:** run `brief-board guide`.

Filed 2026-12-27 from this repo's open todos, which the owner had read and asked to be built: stored data stays as it
is, and nothing a person sees changes without an approved drawing. The code was read again before filing. Line numbers
are from that day.

## Context

At four times the speed an MKV drops about two frames in five in the Media Player, and the MP4 of the same film drops
three in a hundred. At normal speed both are smooth. This brief finds the cause and mends it if it is ours.

The walk of brief 224 counted 9,635 and 10,567 dropped of 23,988 in four minutes, at 640x360 and 25 frames a second.
The MP4 dropped 3 % in the same run and 2 to 19 % in the trial, on a machine that was busy at times. Nobody looked for
the cause.

What runs only for an MKV, read in `apps/add-ons/media-player/src/film/openFilm.ts` and not measured:

- The film is held up to 60 seconds ahead (`apps/add-ons/media-player/src/film/bufferWindow.ts:2`), which is 15
  seconds of watching at 4x. Each `timeupdate` runs `tick` (line 296 of `openFilm.ts`), which may remove what is
  behind and wakes the reading.
- Each piece is about one second of film, so at 4x four pieces a second are written for the picture and four for the
  sound.
- Sound that isn't copied is decoded and encoded again, at four times the pace.
- The reading, the copying and the writing are on the page's main thread.

## Decisions

All settled. None is open.

- **The cause first.** Nothing is changed before a measurement names it.
- **Four ways of playing the same film are compared,** because they separate the possible causes: the MP4 in
  `<video>`, the MKV in the player, the whole film as MP4 pieces that are appended before the play starts, and the MKV
  with nothing removed behind the playhead.
- **If the third one drops as many, the cause is the browser's** way with Media Source Extensions at 4x. Then nothing
  is changed, the numbers go into the wiki, and the brief is done.
- **If it doesn't, the smallest change to our part is made** that brings the MKV near its MP4.
- **What may not get worse:** the bar of brief 224. The film starts within 2 seconds, a seek takes at most 1.5
  seconds, and the film takes no more than 200 MiB over its MP4. Normal speed stays as smooth as it is.
- **The speeds that the player offers stay.** Taking 4x away would be a change that a person sees.
- **Stored data isn't touched.**

## Files you OWN

- `apps/add-ons/media-player/src/film/` with its tests
- a new script for the measurement in `scripts/bench/`, and its row in `corpus/wiki/how-we-measure.md`
- `corpus/wiki/decisions-sessions-and-weight.md`: what was found, in the section about MKV films

## Files you must NOT touch

- `apps/add-ons/media-player/src/components/`, `apps/add-ons/media-player/src/lib/transport.ts`, `apps/backend/`,
  `package.json`

## What to do

1. The film of brief 224 again (H.264 and AAC, 640x360, 25 frames a second), and one at 1920x1080. A script plays each
   way for two minutes at 4x and reads `getVideoPlaybackQuality()`. Three rounds, the ways in turn, on a quiet
   machine.
2. Name the cause with one more measurement that turns only that cause off.
3. Mend it or write down why not.
4. The bar of brief 224 again, if something was changed.

## Acceptance

- The outcome has a table of dropped and shown frames for the four ways, both films and three rounds, from the
  browser's own counter.
- Either the MKV drops at most 5 in a hundred more than its MP4 at 4x, in each of the three rounds, or the measurement
  that shows the cause outside our code is in the wiki.
- At normal speed the MKV drops no more than before.
- The existing tests of `apps/add-ons/media-player/src/film/` pass unchanged, except one that names a number which was
  changed on purpose.
- `npm run check` exits 0.
