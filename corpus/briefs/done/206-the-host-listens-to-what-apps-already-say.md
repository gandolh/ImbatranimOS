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

## Outcome (2026-12-30)

Built as decided. A surface that says `video` or `game` goes lossy with its second change in a row, not counting a frame
the host sends whole by itself, and stays lossy until it has been still. `keep_awake` goes out once per round of events
when the answer changes, and again after a `resync`. The tab's part is `keepAwake.ts`. A window on a stretched root is
drawn again when the tab moves to a sharper screen, since its app has no reason to.

**Where it differs from the brief.** `src/main.rs` got one line, the call that sends the message with the round's others.
`wayland.gateway.ts` needed no change: it already passes on every message of the host's. A crop that changes without a
new buffer shows at once only inside the part shown before. Any other waits for the app's next buffer, because the host
keeps only what shows (`PROTOCOL.md`, "Scale").

**Checked.** `cargo test --locked` in `apps/wayland-host` exits 0 as root and as an ordinary user. The 13 new end-to-end
tests fail on the base commit, and nine deliberate breaks of the new code each fail a test. Clippy and rustfmt report
nothing on these changes that the base doesn't. One hand-written client that gives no hint got the same bytes from the
old host and the new one: 192 pictures, at scale 1 and 2, as WebP, JPEG and copies. The base commit's tab ignores
`keep_awake`. The tests of both `linux-windows/` and `wayland/`, `check:fast`, `check:conventions`, `format:check` and
`corpus/lint.sh` were run. The full gate is the controller's.

**Walked natively**, not in the dev container (headless Chrome at 1440x900, the built backend and web, the release host,
Debian's mpv 0.37 with `--vo=wlshm`).

- mpv's clip was VP8 from the third frame, and from the sixth with its hint turned off. This was counted from the frames on
  the page's socket, because the stats overlay shows only the last second.
- Chrome granted the page the real lock. It was let go 34 ms after a pause, 170 ms after minimise and 88 ms after close,
  and also on another workspace and in a hidden page. It came back each time, and after a reload.
- GStreamer's `waylandsink` window has scale 2 on a scale-2 screen, where the old host gave it 1. Its `videocrop` cuts the
  picture itself, so the crop is proven by the hand-written client only.
- Chrome 159, run as a Linux app with a film, kept the screen on too. Drawing in software, it never said `video`.
- On the session's bus, all four names Firefox may ask first (`ScreenSaver`, `PowerManagement`, the portal's `Inhibit`,
  GNOME's `SessionManager`) answer with an error within 35 ms. Firefox's current source goes on to the next way after
  any error, and Wayland's is the last.

**Not checked here**, the owner's: a real screen, Firefox itself, and Android.

1. Set the laptop's screen timeout to one minute and open the desktop in Chrome over https.
2. Play a film in mpv for three minutes, then one in Firefox: the screen stays on.
3. Minimise mpv and wait: the screen turns off.
4. The same with mpv in Chrome on Android.

Deploy step: `server`.
