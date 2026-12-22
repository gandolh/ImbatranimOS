# Brief 206: The host listens to what apps already say

**Depends on:** none. Don't build it at the same time as 202 or 203: they change the same files.

**Builder:** Opus: the host, the protocol and the tab.

**Before you start:** run `brief-board guide`.

Filed 2026-12-22 from [the rendering plan](../../wiki/research-rendering-plan.md), after the owner asked for its briefs.
Calls marked (planner) are Claude's. Line numbers are from that day.

## Context

Wayland apps tell the display things that our host ignores. Three of them would show at once:

- **"This is a video."** Chromium and mpv say so (content type). The host guesses instead, after six changed frames of
  the last eight (`LOSSY_HOT_FRAMES`, `apps/wayland-host/src/pixels.rs:46`), and sends full lossless frames until then.
- **"Keep the screen on."** mpv says so on Wayland, and so does Firefox when nothing on D-Bus takes the request. Our own
  idle cover already waits for a Linux app that draws or plays sound (`useIdleLock.ts`), but the laptop's or phone's
  screen still turns off during a film.
- **"Show only this part of my picture."** `viewport_size` (`src/session.rs:338`) uses the size and drops the crop, so a
  cropped video shows whole and squeezed. And a window whose own surface is one stretched pixel, as GStreamer's video
  window is, gets scale 1 on a sharp screen (`window_scale`, `src/pixels.rs:674`).

smithay 0.7, which the host uses, has all three extensions.

## Decisions

All settled. None is open.

- **A video hint shortens the wait and forces nothing** (planner). With `video` or `game` set, a region counts as video
  after two changed frames in a row. The least size, the opaque check and the sharp frame after eight quiet ticks stay.
  `photo` and no hint change nothing.
- **One message for the screen** (planner): `keep_awake` with `session` and `on`. The host sends it when the answer
  changes: on while some mapped, visible window of the session asks for it, off when that window is minimised, closed
  or on another workspace, when the tab is hidden, and when the apps are frozen.
- **The tab uses the browser's Screen Wake Lock.** It asks again when the page is visible again, since the browser drops
  the lock then. Without https, or in a browser without it, nothing happens and nothing is reported.
- **The cover screen's rule doesn't change.**
- **The crop is applied while copying,** so the host keeps only what shows. Parts of a pixel round outwards.
- **A stretched root takes the output's scale:** when a surface is larger than its buffer, the window's scale is the
  screen's.
- **`hello`'s version stays at 10:** an older tab ignores a message it doesn't know. Check that it does.

## Files you OWN

- `apps/wayland-host/`: `src/session.rs`, `src/stubs.rs`, `src/pixels.rs`, `src/protocol.rs`, `tests/`, `PROTOCOL.md`,
  `protocol-fixtures/`
- `apps/backend/src/modules/wayland/`: `wayland.protocol.ts`, `wayland.gateway.ts` and their specs
- `apps/core/src/modules/linux-windows/`: `connection.ts`, a new `keepAwake.ts`, and their tests

## Files you must NOT touch

- `useIdleLock.ts`, the bitrate rules, `vendor/smithay/`

## What to do

1. The crop first, with an end-to-end test by the hand-written Wayland client: a buffer of four colours, cropped to one
   and stretched, at scale 1 and 2. Damage in buffer and in surface coordinates must land in the right place.
2. The content type, with a test for each of the four values.
3. The keep-awake message, in one commit across the four places the host's rules name, then the tab.
4. Our session bus already owns the settings portal's name, so Firefox may ask it to keep the screen on first. It must
   get an error there and move on to Wayland. Check that it does.
5. Walk it: a film in mpv and in Firefox with the system's screen timeout at one minute, in Chrome on a laptop; mpv
   minimised, and the screen may turn off. Android Chrome is the owner's to try.

## Acceptance

- mpv's clip is VP8 from the third frame, read from the stream stats. An app without a hint sends the same bytes as
  before.
- The screen stays on during the film, and the lock is let go within a second of pause, minimise and close.
- The cropped test picture shows the right quarter at both scales.
- The host's `cargo test --locked` and `npm run check` exit 0. Deploy step: `server`, the owner's.
