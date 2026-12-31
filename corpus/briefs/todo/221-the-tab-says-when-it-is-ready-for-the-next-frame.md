# Brief 221: The tab says when it is ready for the next frame

**Depends on:** 201 and 203, which measure and change the same path. Not beside 206, 208 or 216.

**Builder:** Opus: flow control over a link nobody controls.

**Before you start:** run `brief-board guide`.

**Where it is measured (owner, 2026-12-31):** in the cloud workspace, natively, for any computer and not for one laptop: rule 8
of [how-we-measure.md](../../wiki/how-we-measure.md). It adds the half CPU to this brief's caps, and it stands where the text
below says "the dev container" or "a laptop".

Filed 2026-12-23 from [the weight and reach research](../../wiki/research-weight-and-reach.md). Calls marked (planner)
are Claude's. Line numbers are from that day.

## Context

The host sends a window's next frame after an ack. The ack comes from the backend, once its own socket holds under 512
KiB (`ackWhenDrained`, `apps/backend/src/modules/wayland/wayland.gateway.ts:319`). With a reverse proxy in front, that
socket ends on the same machine. It empties at once however slow the real link is, so the frames queue in the proxies
and the kernel, and the picture falls behind. On a 10 Mbit/s link every 512 KiB in a queue is 0.4 s.

The video's bitrate suffers too. `Link` in `apps/wayland-host/src/video.rs` lowers it when an ack takes 50 ms or more,
and that ack never does. Only the tab knows when a frame arrived and was drawn.

This was read in the code and not reproduced. So the brief measures first.

## Decisions

All settled. None is open.

- **Measure first, and stop if it isn't so.** The bar: with 100 ms of round trip and 10 Mbit/s, a playing clip's
  picture is more than 500 ms old at p95. Under that, write the numbers down and close the brief.
- **The tab acks** (planner): after it has drawn a frame it sends `drawn` with the window and the frame's number. The
  backend passes it to the host as today's `frame_ack`. Its own 512 KiB check stays as a second guard.
- **Several frames may be on the way.** One at a time would hold a 100 ms link to 10 frames a second. The host allows
  `ceil(round trip / tick) + 1`, at least 1 and at most 6 per window, and at most 512 KiB unacked per session. The
  round trip is the smallest from sending to ack in the last 10 s, so that a queue doesn't argue for a longer queue.
- **This changes one line of 203,** "one frame in flight per window". Its order of windows stays.
- **`Link` reads the new acks,** and compares with the smallest round trip instead of with 50 ms: slow is 30 ms above
  it.
- **An older tab** doesn't announce `drawn` among its codecs and is served as today.
- **A hidden tab** doesn't draw. It acks on arrival, as the visibility message already stops its frames.
- **WebRTC and WebTransport stay out.** Ruled on before.

## Files you OWN

- `apps/wayland-host/src/session.rs`, `video.rs`, `protocol.rs`, `PROTOCOL.md` and their tests
- `wayland.gateway.ts`, `wayland.protocol.ts`, `wayland.constants.ts` and their specs
- `apps/core/src/modules/linux-windows/connection.ts` and the drawing code it calls, with tests
- `scripts/bench/slow-link.mjs` (new): a TCP relay with a delay and a rate, between the browser and the backend
- A results page in `corpus/wiki/`, `corpus/wiki/how-we-measure.md` (one row), `corpus/log.md`

## Files you must NOT touch

- The encoders, the scroll copy, the sound's rules

## What to do

1. The relay, and the age of a picture: the clip draws a counter, the tab reads it back and compares clocks.
2. Measure foot typing, Firefox scrolling and the clip, at no delay, at 30 ms with 50 Mbit/s and at 100 ms with 10
   Mbit/s.
3. Build it, and measure the same nine again.

## Acceptance

- At 100 ms and 10 Mbit/s the clip's p95 age falls by at least half, and typing in foot beside it is no later than
  without the clip by more than 50 ms.
- With no delay, frames a second, CPU of the host and of the backend, and foot's key to picture are each within 5% of
  before.
- `npm run check` exits 0, with the host's tests. Deploy step: `server`, the owner's.
