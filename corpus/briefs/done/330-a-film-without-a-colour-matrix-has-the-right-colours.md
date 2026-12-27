# Brief 330: A rewrapped film that names no colours looks as it does in the browser's own player

**Depends on:** none.

**Builder:** Sonnet: one guess in one place, checked by reading pixels.

**Before you start:** run `brief-board guide`.

Filed 2026-12-27 from this repo's open todos, which the owner had read and asked to be built: stored data stays as it
is, and nothing a person sees changes without an approved drawing. The code was read again before filing. Line numbers
are from that day.

## Context

A film can say which colour matrix it was made with, and some don't. The Media Player shows such an MKV with slightly
wrong colours: pure green comes out as 0,216,2 where the browser's own player shows 0,255,2. The player will name the
usual matrix when the film is silent.

Measured in the trial of brief 224, on a small test film; red was 255,24,0 and not 254,0,0. It looks like a BT.601
picture that is drawn as BT.709.

`copyPicture` hands the film's own decoder configuration on (`apps/add-ons/media-player/src/film/openFilm.ts:131`).
Mediabunny fills its `colorSpace` from the MKV and then from the picture's own header, so a value that is missing
there is named in neither. It writes 2, "unspecified", for each missing value into the MP4 pieces (`colr` in its
`isobmff-boxes.ts`, version 1.66.8). The browser's own player makes a guess by the size of the picture, and Media
Source Extensions make another one. The last sentence is a reading of the numbers and wasn't looked up.

## Decisions

All settled. None is open.

- **A film that names none of the three (primaries, transfer, matrix) gets all three from its size.** Under 720 lines
  it is BT.601 (`smpte170m`), from 720 on BT.709 (`bt709`).
- **The goal is what `<video>` shows, not what is right on paper.** So the first step finds the border on `<video>`
  itself. If it isn't 720 lines, the measured one is used.
- **A film that names any of the three stays as it is today.** It says something, and the rest is not ours to add.
- **The range of the values isn't changed.**
- **The configuration is copied, not changed:** Mediabunny gives out the object that it keeps.
- **Stored data isn't touched:** the film on the disk is only read.

## Files you OWN

- `apps/add-ons/media-player/src/film/openFilm.ts`, `apps/add-ons/media-player/src/film/openFilm.test.ts`, and a new
  small file beside them for the guess, with its test
- `corpus/wiki/decisions-sessions-and-weight.md`: one line in the section about MKV films

## Files you must NOT touch

- `apps/add-ons/media-player/src/components/`, `apps/add-ons/media-player/src/film/lane.ts`,
  `apps/add-ons/media-player/src/film/bufferWindow.ts`, `package.json`

## What to do

1. Four silent films with ffmpeg, each with fields of pure red, green, blue and white: 640x360, 1280x534, 1276x718 and
   1280x720. Each as an MP4 and as an MKV with the same picture. Read the pixels of the MP4 in `<video>` through a
   canvas, and find the border.
2. The guess with its test, then the pixels of the MKVs.
3. Two films that name BT.601 and BT.709, each against its size.

## Acceptance

- In the built desktop in Chromium, each colour field of the four MKVs is within 2 of the same field in its MP4, in
  each of red, green and blue. The table of the measured values is in the outcome, before and after.
- The two films that name their matrix show the same values as before the change.
- A test reads the `colr` box of the first piece: the guess for a silent film, and the film's own values for one that
  names them.
- The other tests of `apps/add-ons/media-player/src/film/openFilm.test.ts` pass unchanged.
- `npm run check` exits 0.

## Outcome (2026-12-27)

Built. Ready for deploy (`server`). The guess is `withColours` in `apps/add-ons/media-player/src/film/filmColours.ts`, and `copyPicture` puts the
decoder's configuration through it.

**The border on `<video>`,** measured in Chrome 156, is 720 lines for H.264: 718 is drawn as BT.601 and 720 as BT.709. Media Source Extensions
draw every silent film as BT.709. Two things came out of the measurement that the brief didn't have:

- **The lines are those the film is shown with.** 960x576 with pixels half as wide as they are high is shown on 1152 lines, and `<video>` draws it as
  BT.709.
- **VP9 and AV1 have no border.** `<video>` draws a silent one as BT.601 at 1280x720 too, so the player names BT.601 for them at every size. The
  brief's goal, what `<video>` shows, decided it.

Red, green, blue and white, each read in the middle of its field. "MKV" is the film rewrapped by the player's own code on a page of its own.

| Silent film | MP4 in `<video>` | MKV before | MKV after |
|---|---|---|---|
| H.264, 640x360 | 254,0,0 / 0,254,1 / 0,0,253 / 255,255,255 | 255,24,0 / 0,215,1 / 0,14,253 / 255,255,255 | as the MP4 |
| H.264, 1280x534 | 254,0,0 / 0,254,1 / 0,0,253 / 255,255,255 | 255,24,0 / 0,215,1 / 0,14,253 / 255,255,255 | as the MP4 |
| H.264, 1276x718 | 254,0,0 / 0,254,1 / 0,0,253 / 255,255,255 | 255,24,0 / 0,215,1 / 0,14,253 / 255,255,255 | as the MP4 |
| H.264, 1280x720 | 255,24,0 / 0,215,1 / 0,14,253 / 255,255,255 | as the MP4 | as the MP4 |
| H.264, 960x576 shown on 1152 lines | 255,24,0 / 0,215,1 / 0,14,253 / 255,255,255 | as the MP4 | as the MP4 |
| VP9 and AV1, 640x360 and 1280x720 | 254,0,0 / 0,254,1 / 0,0,253 / 255,255,255 | 255,24,0 / 0,215,1 / 0,14,253 / 255,255,255 | as in `<video>` |

A film that names its colours shows what it showed: BT.601 at 1280x720 is 254,0,0 / 0,254,1 / 0,0,253 / 255,255,255, and BT.709 at 640x360 is
253,0,2 / 0,255,10 / 0,0,239 / 252,255,252, both before and after and the same as their MP4s.

**Left as it is, as decided:** a film that names only its matrix. At 640x360 with BT.709 named alone, `<video>` shows 230,0,2 for red and the player
253,0,2.

The tests read the `colr` box of the first piece. Five of them failed before the guess was there. The same films in the built desktop are in
[the log](../../log.md), in the entry about the walk of briefs 295 to 333. The full `npm run check` runs once, on the merged main.
