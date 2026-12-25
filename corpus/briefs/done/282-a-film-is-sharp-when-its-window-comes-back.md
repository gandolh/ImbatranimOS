# Brief 282: A film is sharp when its window comes back into sight

**Depends on:** none. Not beside 201, 202, 203, 204, 206, 221 or 223, which change the host's video.

**Builder:** Opus: rate control in a C encoder, judged by captures and by bytes on the line.

**Before you start:** run `brief-board guide`.

Filed 2026-12-24 from this repo's open todos, which the owner had read and asked to be built: stored data stays as it
is, and nothing a person sees changes without an approved drawing. The code was read again before filing. Line numbers
are from that day.

## Context

A film in a Linux window shows coarse blocks for under a second after its window is uncovered. The same happens after
a minimised window comes back and whenever a film starts to move. The first picture of a video stream gets too few
bytes.

A window that is shown again is sent whole, and its old stream is gone. After six changed frames out of eight the host
starts a new VP8 stream (`apps/wayland-host/src/pixels.rs:381`), which begins with a keyframe. The encoder aims at 0.2
bits a pixel for a frame (`apps/wayland-host/src/video.rs:38`), and `apps/wayland-host/csrc/vp8.c:51` caps a keyframe
at three times that. With `rc_max_quantizer` at 56 (`apps/wayland-host/csrc/vp8.c:35`) the rest is lost as blocks,
until the next frames repair it. Seen by the builder of brief 208 in captures taken 300 ms after an uncover. The
numbers are read in the code; what a larger budget gives is not tried.

## To draw first

Captures of the same film, today and after the change, side by side at 100, 300, 600 and 1000 ms after an uncover, in
one picture per moment. No word, button or place changes. The person decides whether the difference is worth the
bytes, which are written under each pair.

## Decisions

All settled. None is open.

- **Only the first picture of a stream changes.** For it the keyframe's cap goes up and the largest quantizer comes
  down; from the second frame on both are as today. A film that runs costs the same.
- **The link still scales it.** `target_kbps` already multiplies by the link's factor, so a slow link keeps a small
  first picture and no window waits longer for it.
- **The larger budget may not be paid back in blocks.** The encoder holds a fixed rate, so a large first picture can
  starve the next ones. The captures at 600 and 1000 ms are there to show that. When no setting is better at every one
  of the four moments, stop, write the numbers down and change nothing.
- **Nothing in the tab and nothing in the protocol changes.**

## Files you OWN

- `apps/wayland-host/csrc/vp8.c`, `apps/wayland-host/src/video.rs`
- `corpus/wiki/status-linux-apps-layer.md` (it has room)

## Files you must NOT touch

- `apps/wayland-host/src/pixels.rs`, `apps/core/`

## What to do

1. Take the captures and the size of the first three frames on today's build, with a generated picture that changes
   everywhere, at 960 by 540 and at 1920 by 1080.
2. Add one call beside `imbatranim_vp8_set_bitrate` that sets the two values, use it around the first frame, and try
   three steps between today's and four times today's.
3. Show the pairs for a yes before the commit.

## Acceptance

- `ffprobe` or another outside decoder reads the stream's first ten frames without an error, before and after.
- The host's CPU for a film that runs for 20 s is within two points of today's.
- The drawing got a yes, and the commit has the settings it shows.
- The host's own tests pass, and `npm run check` exits 0.

## Outcome (2026-12-25)

Closed on 2026-12-25 without a change of the code. Its own rule says it: no setting is better at every one of the four
moments.

Three larger budgets for the first picture (450, 750 and 1,200 % of a frame's share) were tried in the host with a
generated film that changes everywhere, at 960 x 540 and 1920 x 1080. The table is the sharpness against the film at
960 x 540, in dB.

| | Today | 450 % | 750 % | 1,200 % |
| --- | --- | --- | --- | --- |
| 300 ms | 42.7 to 42.8 | same | same | same |
| The first video picture | 30.8 | 32.1 to 32.2 | 34.3 to 34.4 | 37.4 |
| 600 ms | 31.4 to 31.9 | 31.4 to 32.0 | 31.0 to 31.6 | 30.6 to 31.1 |
| 1,000 ms | 32.6 to 33.0 | 32.7 to 32.8 | 32.3 to 32.4 | 32.1 to 32.3 |
| The first three pictures, kB | 8.3, 8.7, 4.8 | 21.8, 8.2, 4.7 | 42.1, 7.3, 4.0 | 73.7, 7.4, 3.3 |

- Only one picture gets sharper, for about 40 ms, and the next ones pay for it.
- **The cause is another one than the Context says.** The first video picture is no worse than the ones after it. The
  blocks come with the change from whole pictures (about 43 dB) to the running video (about 31 dB), which gets better
  slowly. A new brief would look at the bitrate of the video's first second.
- The largest quantizer of 56 is never reached: the encoder chose 42 to 51. A cap over 750 % also needs a larger
  `rc_buf_initial_sz`.
- At 1920 x 1080 the video starts 600 to 890 ms after the uncover, and at 1,000 ms no setting was ahead.
- Not done: the CPU over 20 s and the outside decoder, because nothing was built.
