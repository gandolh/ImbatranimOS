# Brief 332: A film whose sound can't be played says so

**Blocked by:** the owner's yes to its drawing on the design board

**Depends on:** 331, after which only films without any playable sound are silent.

**Builder:** Sonnet: one notice in a place that the player has already.

**Before you start:** run `brief-board guide`.

Filed 2026-12-27 from this repo's open todos, which the owner had read and asked to be built: stored data stays as it
is, and nothing a person sees changes without an approved drawing. The code was read again before filing. Line numbers
are from that day.

## Context

A film with DTS or Dolby TrueHD sound and no other track plays its picture without a word about the missing sound. The
volume control works, so a person looks for the fault in their own machine. The player will say what is missing.

`planSound` (`apps/add-ons/media-player/src/film/openFilm.ts:366`) knows it: it returns null for a sound track that it
has no way for, and `openFilm` answers "playing" all the same. A film without any sound track is silent too, and there
is nothing to say about that one. Read in the code, not run.

The player has one notice that stands over a film, "Resumed at 42:12" with "Start over"
(`apps/add-ons/media-player/src/components/TrackStage.tsx:454`).

## To draw first

- **A notice in the look of "Resumed at",** at the top of the film: "This film's sound is DTS, which this browser
  can't play." For the other one: "This film's sound is Dolby TrueHD, which this browser can't play." For any other
  kind: "This browser can't play this film's sound."
- **It has a small close button,** and it goes by itself after the film has played for 10 seconds.
- **With "Resumed at" there as well,** it stands under it.
- At 1280x800 with a wide window, and at 390x844, where the sentence takes two lines. Light and dark.

## Decisions

All settled. None is open.

- **Only for a film whose sound exists and can't be played.** A film without a sound track gets no notice.
- **On the film and not in the bell.** It is about what is on the screen now, and a bell entry would stay.
- **The volume control stays as it is.** It belongs to the player and not to one film.
- **It comes again when the film is opened again,** and nothing is stored about it.
- **Only for a film that the player rewraps.** What `<video>` plays by itself reports no missing sound, so there is
  nothing to go by.

## Files you OWN

- `apps/add-ons/media-player/src/film/openFilm.ts` (what it says about the sound), with its test
- `apps/add-ons/media-player/src/components/TrackStage.tsx`, `apps/add-ons/media-player/src/MediaPlayer.test.tsx`

## Files you must NOT touch

- `apps/add-ons/media-player/src/components/TransportBar.tsx`,
  `apps/add-ons/media-player/src/components/Playlist.tsx`, `packages/ui/`

## What to do

1. `openFilm` says which sound is missing, with tests for DTS, TrueHD, an unknown one, no track, and one that plays.
2. The notice as drawn.

## Acceptance

- In the built desktop in Chromium, with films made by ffmpeg: one with DTS alone and one with TrueHD alone show their
  sentence, and one with AAC and one without sound show none. Captures beside the drawing at both sizes.
- The notice is gone 10 seconds into the film, and at once after a press on its close button.
- The notice is read by a screen reader once: it is a `status`.
- The existing tests of `apps/add-ons/media-player/src/MediaPlayer.test.tsx` pass unchanged.
- `npm run check` exits 0.
