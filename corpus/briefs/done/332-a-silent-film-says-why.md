# Brief 332: A film whose sound can't be played says so

**Drawing:** design/332-a-silent-film-says-why/, approved 2026-12-27. Where a number here and the drawing differ, the
drawing wins.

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
- At 1280x800 with a wide window, and at 390x844, where the Dolby TrueHD sentence takes two lines and the DTS one
  fits on one. Light and dark.

## Decisions

All settled. None is open.

- **Only for a film whose sound exists and can't be played.** A film without a sound track gets no notice.
- **On the film and not in the bell.** It is about what is on the screen now, and a bell entry would stay.
- **The volume control stays as it is.** It belongs to the player and not to one film.
- **It comes again when the film is opened again,** and nothing is stored about it.
- **Only for a film that the player rewraps.** What `<video>` plays by itself reports no missing sound, so there is
  nothing to go by.

## From the drawing (2026-12-27)

Found while the proposal was drawn. Where a line here and a line above differ, this one wins.

- **The sketch's 10 seconds start again after a pause.** The builder counts played time, so a pause doesn't bring
  the notice back for another 10 seconds.
- In the drawing the notice was there after 8.5 s of play and gone after 11.5 s.
- On a phone the notice is about 49 px high, because its Close button is finger-sized.
- `sketch.patch` does not apply together with brief 334's (both change `TrackStage.tsx`).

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

- The built page or picture is captured beside the pictures in `design/332-a-silent-film-says-why/`, and the outcome
  names every difference.
- In the built desktop in Chromium, with films made by ffmpeg: one with DTS alone and one with TrueHD alone show their
  sentence, and one with AAC and one without sound show none. Captures beside the drawing at both sizes.
- The notice is gone 10 seconds into the film, and at once after a press on its close button.
- The notice is read by a screen reader once: it is a `status`.
- The existing tests of `apps/add-ons/media-player/src/MediaPlayer.test.tsx` pass unchanged.
- `npm run check` exits 0.

## Outcome (2026-12-28)

Built as drawn. Ready for deploy (`server`).

- **`openFilm` tells it** through `onSilent`, once, when the film plays: "DTS", "Dolby TrueHD", or null for a sound without a name here. A film whose
  picture can't be played tells nothing, so the message about the picture stands alone.
- **The main track is the one that is named.** A film with DTS in English and AAC in another language stays silent
  ([brief 331](331-a-film-plays-the-sound-track-the-browser-can.md)), and says DTS.
- **The ten seconds are the film's own.** The browser keeps what was played (`played` of the element), so a pause and a jump don't count.
- **The status holds the sentence alone,** and it is on the page before it has one. That way a screen reader reads it once, without the button.
- **A message about a broken file takes its place.** In a narrow window the notice would have been drawn over it.

**Beside the drawing,** all six proposed pictures were taken again from the built desktop, with films made the same way. At 390x844 the top of the window, with
the notice and "Resumed at", is the same to the pixel, in light and in dark.

| Difference from the drawing or the sketch | Why |
|---|---|
| At 1280x800 the cross is 3 px further right | It is in the middle of its button now. In the sketch it stood at the left, which shows under the pointer |
| At 390x844 the film stands 24 px higher | The controls have two rows there since [brief 334](334-the-media-player-fits-a-phone.md). The drawing is older |
| "Resumed at" has no width of its own any more | Both boxes are in one column, 7 px from the sides, which is also the notice's limit on a phone. At 360 px "Resumed at" is still one line |

With a queue on a phone, which wasn't drawn, the notice lies over the upper part of the film: 133 px from the top of the window with "Resumed at"
above it, where the film ends at 267.

| Acceptance | Evidence |
|---|---|
| Captures beside the drawing | Above |
| DTS alone and TrueHD alone show their sentence, AAC and no sound show none | Four films of 95 s made by ffmpeg, in the built desktop in Chromium, at both sizes, light and dark |
| Gone 10 seconds into the film, and at once after Close | There at 8.5 s and gone at 10.1 s. With a pause of 11 s and a jump after 5 s of play, gone after 10.1 s played. Close by mouse, by finger and with Enter |
| Read once, a `status` | One text came into the status in the whole time, and Chromium's accessibility tree has the sentence as the status and Close beside it. Not heard with a real screen reader |
| `MediaPlayer.test.tsx` passes unchanged | Its 14 tests are untouched and pass, with seven new ones. The add-on has 147 |
| `npm run check` exits 0 | Prettier, ESLint, the type check, knip, dependency-cruiser and check-base-ui exit 0. The whole check wasn't run here: once for the whole batch, on the merged main |

- **Ten of the twelve new tests failed before the change.** The other two hold what stays: nothing is told of a film without sound, of one that plays
  its sound, or of one that isn't played at all.
- **`apps/core/e2e/mediaPlayer.spec.ts` has a case for the notice on a phone:** inside the film, no control covered, Close as large as a finger. All
  16 runs pass on the built desktop. The new case fails on the code before, without the width limit (at 360 px), when a finger goes through the
  notice, and when it hangs lower than the film.
- **Fifteen rules were broken once each,** and a unit test failed each time: which films are told of, the names, the ten seconds in four ways, the
  status in two, Close, the message about a broken file, the order under "Resumed at", and that it comes again.
