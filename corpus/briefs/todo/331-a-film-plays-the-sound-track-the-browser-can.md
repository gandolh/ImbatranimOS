# Brief 331: A film whose first sound track can't be played plays the next one that can

**Depends on:** none. Not beside 330, which changes the same file.

**Builder:** Sonnet: one choice between tracks, with tests.

**Before you start:** run `brief-board guide`.

Filed 2026-12-27 from this repo's open todos, which the owner had read and asked to be built: stored data stays as it
is, and nothing a person sees changes without an approved drawing. The code was read again before filing. Line numbers
are from that day.

## Context

A film whose main sound is DTS or Dolby TrueHD plays without any sound. Many such films carry a second track with the
same sound in Dolby Digital, which the Media Player can play. It will take that one.

`openFilm` asks for the film's primary sound track and for a way to play it
(`apps/add-ons/media-player/src/film/openFilm.ts:351-352`). `planSound` (line 366 of the same file) answers null when
neither the browser nor the Dolby decoder knows the sound, and the film plays without it. No other track is looked at.
Mediabunny knows DTS and TrueHD by name (`dts`, `truehd`) and has no decoder for them. Read in the code, not run.

## Decisions

All settled. None is open.

- **The main track stays the first choice.** Brief 224 settled "the first sound track and no menu", and that holds for
  every film whose main track plays. This brief replaces silence only.
- **The next choice is a track in the same language,** in the order of the file. Two tracks that name no language
  count as the same. A film never changes its language by itself.
- **A track that is marked as a commentary, or as made for people who can't hear or see well, isn't taken.** Nobody
  asked for it.
- **No such track: the film is silent as today.** 332 says so on the screen.
- **No decoder for DTS or TrueHD.** The two would be one more large part to load and to license, for films that mostly
  carry a track that plays.
- **The second track is played in the ways there are:** copied when the browser takes it, else encoded again.
- **Stored data isn't touched.**

## Files you OWN

- `apps/add-ons/media-player/src/film/openFilm.ts`, `apps/add-ons/media-player/src/film/openFilm.test.ts`,
  `apps/add-ons/media-player/src/film/testFilm.ts` (a film with more than one sound track)
- `corpus/wiki/decisions-sessions-and-weight.md`: one line in the section about MKV films

## Files you must NOT touch

- `apps/add-ons/media-player/src/components/`, `apps/add-ons/media-player/src/MediaPlayer.tsx`,
  `apps/add-ons/media-player/src/film/dolby.ts`, `package.json`

## What to do

1. A test film with a main track that can't be played and a second one that can. See it play without sound.
2. The choice, with tests for another language, a commentary, two tracks that could be taken, and a main track that
   plays.

## Acceptance

- With ffmpeg, an MKV of a minute with a DTS main track and an AC-3 track in the same language, each with a tone of
  its own. In the built desktop in Chromium the AC-3 track's tone is heard: the outcome gives its frequency, measured
  with an `AnalyserNode`. The same film with the AC-3 track in another language is silent.
- A film with AAC and a second track plays the first, as before.
- The other tests of `apps/add-ons/media-player/src/film/openFilm.test.ts` pass unchanged.
- `npm run check` exits 0.
