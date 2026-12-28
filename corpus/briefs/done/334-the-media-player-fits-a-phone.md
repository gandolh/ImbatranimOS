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

## Outcome (2026-12-28)

Built as drawn. Ready for deploy (`server`).

- **The queue** goes under the film and the controls in a window narrower than 514 px, by a container query on the player itself. It is one list, so
  a turn of the phone keeps its focus.
- **The controls** are two groups that wrap. Names and order are as before. The volume slider is hidden on a touch screen.
- **A message about a broken file** needed more than the drawing had. In a narrow window with a queue it now has the place of the film or the name,
  and the height it needs. Drawn over a song's low box, its sign was squeezed and its button touched the edge.
- **"Resumed at"** covered half of a song's note there. The note stands lower while the word is shown, and the word keeps to one line at 360 px too.

**Beside the drawing**, all eight proposed pictures were taken again and laid over it. Inside the player the only difference is the grey part of the
timeline, which shows how much of the film was loaded at that moment. The drawing's desktop also had three installed apps' icons more.

| Difference from the drawing or the brief | Why |
|---|---|
| The limit of half the height is on the box around the film, not on the film | On the film it would hold in full screen too. The pictures are the same at every drawn size |
| A film narrower than the window keeps its own size in full screen, as before | The sketch's full width would have enlarged it there from a narrow window |
| `Timebar.tsx` is unchanged | The timeline is still 13 px high for a finger, as the drawing left it |

An upright film, which was not drawn, is as high as half of the window and stands in the middle.

| Acceptance | Evidence |
|---|---|
| Captures beside the drawing | Above, light and dark |
| At 390x844 with touch and ten tracks each control is pressed once and does its work, the film is 388 px wide | A script on the built desktop, light and dark: a row of the queue, the timeline and all eleven controls, each read from the film itself. The film is 388x218 |
| No control outside the window at 360 and 390 px | None from 320 to 700 px in steps of 4, with a finger and with a mouse, at 1x, 1.25x and 1.5x |
| 560x420 and 1280x800 as before | At the first size a film with a queue, a song and one film alone, on the whole desktop a film with a queue, light and dark: the same but for the grey part of the timeline |
| `MediaPlayer.test.tsx` passes unchanged | Its 14 tests pass, and the add-on's 118 with them |
| `npm run check` exits 0 | Prettier, ESLint and the type check of the changed files exit 0. The whole check wasn't run here: once for the whole batch, on the merged main |

`apps/core/e2e/mediaPlayer.spec.ts` is new and is not part of `npm run check`. It needs a running desktop and its password:
`OS_E2E_URL=<address> OS_E2E_PASSWORD=<password> npm run e2e -w @imbatranim/core -- mediaPlayer`.

- **Before the change** 10 of its 14 runs fail: controls out of reach, the film 183 px wide, the slider there on a phone. The other four are the two
  tests of a song's low box, which only the new layout has.
- **Fifteen rules were broken once each,** and a test failed each time: the queue's place, step, scroll, row height and focus, the wrapping, the
  slider, the middle of the row, the film's width, half height and full screen, the message, the note, the player as container, and the order of the
  controls (`TransportBar.test.tsx`).
