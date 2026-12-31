# Brief 203: The window you type in goes first

**Depends on:** 201, 373 and 374. Measure the gap again after those two, which shorten the wait it is about.

**Builder:** Opus: threads and ordering in the host.

**Before you start:** run `brief-board guide`.

**Where it is measured (owner, 2026-12-31):** in the cloud workspace, natively, for any computer and not for one laptop: rule 8
of [how-we-measure.md](../../wiki/how-we-measure.md). It adds the half CPU to this brief's caps, and it stands where the text
below says "the dev container" or "a laptop".

Filed 2026-12-22 from [the rendering plan](../../wiki/research-rendering-plan.md), after the owner asked for its briefs.
Calls marked (planner) are Claude's. Line numbers are from that day.

## Context

The host encodes every window's frames on its one event loop, so a key pressed in one window can wait behind a video
frame of another. Brief 115 measured 17 to 33 ms more at p95, and stopped: a single encoder thread fed in order would
only move the queue, and one CPU has no room for a second worker
([research-host-encoder-thread.md](../../wiki/research-host-encoder-thread.md)). It named the design that could work:
let a small, typed-into window go ahead.

## Decisions

All settled. None is open.

- **The bar, written first:** take 201's gap, the p95 of typing beside the clip less the p95 of typing alone, at two
  CPUs. If it is under 16 ms, close the brief as "measured, not built". Otherwise ship only if the gap closes by half or
  more, host CPU per video frame rises by no more than 5%, and at one CPU no number is worse than today by more than 5%.
- **Two encoder threads, two lanes** (planner). Video regions go to one, everything else to the other. A video frame
  never sits in front of a lossless one.
- **Input and Wayland stay on the event loop,** which no longer encodes.
- **The focused window first** within the lossless lane, then the smallest frame.
- **One frame in flight per window stays.** So does the order of a window's own frames: a scroll copy reads what the
  tab already has.
- **The number of CPUs is the owner's call.** The brief is built and judged at two. The deployment allows one today, so
  its outcome tells the owner what the second one buys. It changes no deployment.

## Files you OWN

- `apps/wayland-host/src/`: `main.rs`, `session.rs`, `pixels.rs`, `video.rs`, and a new `encode.rs`
- `corpus/wiki/research-rendering-measured.md`, `corpus/wiki/decisions-linux-apps-built.md`

## Files you must NOT touch

- `PROTOCOL.md`: the bytes on the wire don't change. The backend and the tab.

## What to do

1. Put the encoders behind one interface: pixels, a rectangle and an encoding go in, bytes come out. Do this first, with
   no thread, and show that the frames are the same byte for byte.
2. Give each frame its own copy of the pixels it needs, so the app can draw on while it is encoded. Say what that costs
   in memory.
3. Add the lanes. Close, freeze, resync and a changed size must each drop or finish the frames under way. Write a test
   for each.
4. Measure at one CPU and at two.

## Acceptance

- The bar is met, or the brief closes as measured with step 1 kept if it stands on its own.
- With no window open the host still uses no CPU: 0 ms over 20 s, as in round 8.
- Typing, a scroll and a playing video together for five minutes: no frame out of order and no window left stale.
- The host's `cargo test --locked` and `npm run check` exit 0. Deploy step: `server`, the owner's.
