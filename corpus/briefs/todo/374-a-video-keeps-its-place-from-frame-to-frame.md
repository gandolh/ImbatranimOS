# Brief 374: A video keeps its place from frame to frame

**Depends on:** 201, for its numbers and its way to compare two builds. Before 373, 202, 203 and 223, whose numbers it moves.

**Builder:** Opus: a rule about what counts as the video, which trades CPU, bytes and sharpness.

**Before you start:** run `brief-board guide`.

Filed 2026-12-31 from what [brief 201](../done/201-where-a-linux-windows-frame-spends-its-time.md) measured, after the owner asked
for the performance briefs to be done for any computer. Calls marked (planner) are Claude's.

## Context

A region that changes all the time goes to the tab as a VP8 stream. `Canvas::observe` (`apps/wayland-host/src/pixels.rs`) sets
the region to the rectangle that changed in this very frame (`hot.rect = b`), and `take_video_frame` starts a new stream when
the region isn't the last one, to the pixel. A new stream begins with a whole picture.

So a clip whose edges stand still now and then starts over all the time: 79 to 85 frames in 100 for a test picture or a
cartoon, 27 to 34 for a film between black bars, none for a film that fills its window. A new stream costs 2 to 3.3 times what
the next picture of a running one costs ([the numbers](../../wiki/research-rendering-measured.md), "A new video stream").

This is the change that helps a slow computer most. On half a CPU one picture takes 61 ms of CPU and the CPU runs out, so only
less work per picture gives more pictures. A trial of two lines took 21 to 22% off the host's part.

## Decisions

All settled. None is open.

- **The place holds still.** A change inside the place, or one that the place can grow to hold within today's limit
  (`LOSSY_FOLLOW_GROWTH`, 1.5 times its area), starts no new stream unless the place really grew.
- **It may shrink again** (planner), when the changes of a good while together would fit a clearly smaller place. Count in
  frames, not in milliseconds, and choose the numbers so that a letterboxed film settles and stays. A shrink is one new stream.
- **What stands still stays sharp** (planner). Text that never changed and lies outside everything that changed isn't drawn into
  the stream's place any further than today's limit already allows. When the film ends, all of the place comes sharp, as now.
- **The bitrate rules stay** (`Link` and the target by area in `video.rs`). A steady stream spends its whole bitrate, where a
  stream that starts over didn't, so the bytes may rise. What they buy is measured: see the bar.
- **The bar, written before measuring.** Before and after take turns, at half a CPU, one and two, on 201's clip:
  1. New streams: at most 25 in 100 frames of `clip`, at most 5 in 100 of the letterboxed film, and none more than today for a
     film that fills its window.
  2. The host's CPU for one picture: at least 15% less at half a CPU and at one.
  3. Pictures a second: no fewer at any cap.
  4. Bytes: KiB a picture at most 10% more, **or** the received picture is at least 1 dB PSNR nearer to the clip's own.
  5. Typing beside the clip, typing alone and both scrolls: no number worse by more than 5%.

## Files you OWN

- `apps/wayland-host/src/pixels.rs` and its tests; `video.rs` only for a test or for what `pixels.rs` needs of it
- `scripts/bench/` for a letterboxed clip and the PSNR of what the tab received, as small as that can be
- `corpus/wiki/research-rendering-measured.md`, `corpus/log.md`

## Files you must NOT touch

- The protocol, the backend, the tab, the bitrate rules, the frame clock (373)

## What to do

1. Tests first, on `Canvas`: a region whose edges flicker keeps one stream; one that grows past the limit starts one new stream;
   one that has shrunk for good gets a smaller place once; two videos at once; a scroll beside a video; a paused video ends sharp
   over the whole place; text beside the film stays lossless.
2. Build it, and measure as the bar says. Read "For the next builders" in 201's report first.
3. Look at it: a letterboxed film, a film with a line of text under it, the pause, the end. Screenshots.

## Acceptance

- The bar is met, or the brief closes as "measured, not built" with the numbers.
- The host's `cargo test --locked` and `npm run check` exit 0. Deploy step: `server`, the owner's.
