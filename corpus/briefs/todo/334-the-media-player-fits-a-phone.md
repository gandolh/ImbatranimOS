# Brief 334: Every control of the Media Player can be reached on a phone

**Drawing:** design/334-the-media-player-fits-a-phone/, approved 2026-12-27. Where a number here and the drawing
differ, the drawing wins.

**Depends on:** none. Not beside 332, which changes `TrackStage.tsx` too.

**Builder:** Sonnet: a layout by the window's width, as drawn.

**Before you start:** run `brief-board guide`.

Filed 2026-12-27 from this repo's open todos, which the owner had read and asked to be built: stored data stays as it
is, and nothing a person sees changes without an approved drawing. The code was read again before filing. Line numbers
are from that day.

## Context

On a phone the Media Player's queue takes almost half of the screen beside the film, and the row of controls is cut
off after the next button. Shuffle, repeat, speed, volume and full screen can't be reached. The player gets a layout
for a narrow window.

The queue has a fixed width of `w-52` (`apps/add-ons/media-player/src/components/Playlist.tsx:18`), which is 170 of
the 390 px. The controls are one row that neither wraps nor scrolls
(`apps/add-ons/media-player/src/components/TransportBar.tsx:105`). Seen in the walk of brief 224, and older than it.

The row has eleven controls and a volume slider of `w-16`. By their sizes in the code it needs about 400 px, so it
doesn't fit a phone without the queue either. The same happens on a desktop: the window can be made 360 px wide
(`apps/add-ons/media-player/src/index.ts:16`).

## To draw first

- **A narrow window, at 390x844:** the film has the whole width. The controls are under it in two rows: first the
  timeline, then previous, back, play, forward and next in the middle of their row, then shuffle, repeat, subtitles,
  speed, mute and full screen. The queue is under the controls and scrolls by itself.
- **The volume slider** isn't there on a phone, where the phone's own buttons do that. Mute stays. A narrow window on
  a desktop keeps the slider.
- **A track without a picture:** the note and the name get the height they need, and the queue the rest.
- **On its side, 844x390:** as on a desktop, with the queue beside the film.
- **The desktop's first size, 560x420, stays as it is today,** and it is on the board beside the new one.
- Light and dark, with a folder of ten tracks and with one film alone.

## Decisions

All settled. None is open.

- **The window's width decides, not the screen's,** with a container query as the appearance settings have
  (`apps/core/src/modules/settings/AppearanceSettings.tsx:194`). So a window that was made narrow on a desktop is
  mended too. The slider goes by the `touch` variant: `phone` means a screen under 600 px, so the slider would come back on a
  phone held on its side.
- **The buttons are as large for a finger as the kit makes them elsewhere on a phone.** No size of their own.
- **Order, names and shortcuts of the controls stay,** so a keyboard and a screen reader meet the same player.
- **The queue is one list in both layouts,** moved by CSS and not made twice, so its scroll and focus survive a turn
  of the phone.
- **Stored data isn't touched.**

## From the drawing (2026-12-27)

Found while the proposal was drawn. Where a line here and a line above differ, this one wins.

- **"In two rows" is three lines:** the timeline, then two rows of buttons.
- **"About 400 px" is wrong.** With finger-sized buttons the row needs about 585 px. With a mouse it fits in 358 px, so
  a narrow desktop window is cut today only because the queue stands beside it.
- **The controls don't follow the window's width.** In the sketch they are two groups that wrap when they don't fit:
  the phone looks as drawn, and a narrow desktop window keeps one row.
- **Queue rows are 44 px high on a touch screen** (27 today), and a film takes at most half the window's height when
  there is a queue. Both were shown and approved. An upright film was not drawn.
- **The accepted cost:** in a window of 360 by 260 the queue shows one row, where it showed five.
- The timeline is still 13 px high for a finger. Left as it is; name it in the outcome.
- The drawing has five tracks, not ten, and its buttons were measured, not pressed: the Acceptance's presses are the
  builder's.
- `sketch.patch` does not apply together with brief 332's (both change `TrackStage.tsx`).

## Files you OWN

- `apps/add-ons/media-player/src/components/Playlist.tsx`,
  `apps/add-ons/media-player/src/components/TransportBar.tsx`, `apps/add-ons/media-player/src/components/Timebar.tsx`,
  `apps/add-ons/media-player/src/MediaPlayer.tsx` (the outer layout),
  `apps/add-ons/media-player/src/components/TrackStage.tsx` (only the box that holds the film and the controls)

## Files you must NOT touch

- `apps/add-ons/media-player/src/film/`, `packages/ui/`

## What to do

1. The layout as drawn, for the four sizes 390x844, 844x390, a window of 360x260 and the first size.
2. A walk through every control at 390x844 with touch.

## Acceptance

- The built page or picture is captured beside the pictures in `design/334-the-media-player-fits-a-phone/`, and the
  outcome names every difference.
- In the built desktop in Chromium at 390x844 with touch, with a folder of ten tracks: each control is pressed once
  and does its work, and the film is 388 px wide (the window has a border). Captures beside the drawing, light and dark.
- At 360 px and at 390 px no control lies outside the window: a script reads each button's box.
- At 560x420 and 1280x800 a capture is the same as before the change.
- The existing tests of `apps/add-ons/media-player/src/MediaPlayer.test.tsx` pass unchanged.
- `npm run check` exits 0.
