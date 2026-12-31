# Brief 202: Video colours are converted faster

**Depends on:** 201, for its clip workload, and 373 and 374, which change how many of the clip's frames are drawn and what one costs.

**Builder:** Sonnet: one function, with a number to pass.

**Before you start:** run `brief-board guide`.

**Where it is measured (owner, 2026-12-31):** in the cloud workspace, natively, for any computer and not for one laptop: rule 8
of [how-we-measure.md](../../wiki/how-we-measure.md). It adds the half CPU to this brief's caps, and it stands where the text
below says "the dev container" or "a laptop".

Filed 2026-12-22 from [the rendering plan](../../wiki/research-rendering-plan.md), after the owner asked for its briefs.
Calls marked (planner) are Claude's. Line numbers are from that day.

## Context

A video in a Linux window goes to the tab as VP8. Before each frame is encoded, `rgba_to_i420`
(`apps/wayland-host/src/video.rs:168`) turns its colours into the form VP8 wants, one pixel after another. Offline that
took 3.3 ms of about 10 ms for a 720p frame
([research-video-in-linux-windows.md](../../wiki/research-video-in-linux-windows.md)). The processor can do many pixels
at once.

## Decisions

All settled. None is open.

- **The bar, written first:** at least 20% less host CPU per frame on 201's clip workload at one CPU, and PSNR against
  the source no more than 0.1 dB lower. Below that, close the brief as "measured, not built".
- **The `yuv` crate** (planner): pure Rust, BSD-3-Clause or Apache-2.0, picks SSE4.1 or AVX2 while running, and pixelflux
  uses it for the same job. No default feature that brings in threads. If its closure adds more than 300 kB to the
  binary, write the loop by hand so that the compiler can vectorise it, and compare again.
- **The colours stay as they are:** BT.601 matrix, limited range, which the tab's decoder is told
  (`VP8_COLOR_SPACE` in `apps/core/src/modules/linux-windows/frames.ts`).
- **`convert_row` and `opaque` in `pixels.rs` stay out,** unless 201 shows that one of them takes over 10% of a frame.
  Then give it the same treatment here, with its own before and after.

## Files you OWN

- `apps/wayland-host/src/video.rs`, `Cargo.toml`, `Cargo.lock`
- `apps/wayland-host/src/pixels.rs`, only as the last decision allows
- `corpus/wiki/research-rendering-measured.md`

## Files you must NOT touch

- The protocol, the tab's decoder, the bitrate rules

## What to do

1. Write a test that holds today's output for the gradient in `video.rs`'s tests, and allows a difference of 2 per
   sample.
2. Swap the conversion. A machine without AVX2 must still work.
3. Measure before and after, as 201 did, in the same hour.

## Acceptance

- The bar is met, with both sets of numbers on the page, or the brief closes as measured.
- A paused video doesn't shift in colour when the sharp frame replaces it: a screenshot of the clip before and after
  the pause.
- The host's `cargo test --locked` and `npm run check` exit 0. Deploy step: `server`, the owner's.
