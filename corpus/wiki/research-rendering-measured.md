---
summary: Where a Linux window's frame spends its time, measured 2026-12-31 (brief 201) for five workloads on half a CPU, one and two, Chrome in place of Firefox. A 720p clip loses 73 pictures in 100 on half a CPU, where CPU is the limit, and 38 on one or two, where the host's clock is. VP8 is 41 to 48% of the host's work on video, lossless WebP 36 to 56% on scrolls, colour conversion 8%, and what is left for Wayland is under 1 ms a frame. The host starts a new video stream for 7 to 8 frames in 10 when most of the picture stands still; a trial without that saves 21 to 22% a frame.
updated: 2026-12-31
---

# Research: rendering, measured

**We learned** that the same stages cost most on a slow computer and on a faster one. What differs is what runs out first. On
half a CPU it is the CPU, on one or two it is the host's clock. **You should** first stop the host from starting a new video
stream for every changed rectangle, then mend the clock. Faster colours and encoder threads come after that.

How a run works, the inputs and what this can't see: [research-rendering-method.md](research-rendering-method.md). The
commands: [scripts/bench/README.md](../../scripts/bench/README.md). All of it was read between 14:28 and 15:09 on one build,
150 runs that count and 3 dropped ones. The tab shares the machine's two CPUs with the desktop under test, most of all in the
rows for two CPUs, so these times say better or worse and not how long it takes elsewhere.

## The numbers

<!-- tables: node scripts/bench/rendering.mjs --fill -->

**Read** natively, without a container, on Intel(R) Xeon(R) Processor @ 2.60GHz, 2 CPUs, 7.8 GiB. **The browser** is Chrome in place of Firefox. **The build** is a4c6711a.

### Key to frame

| Workload | CPUs | Median | p95 | The runs' medians, ms | Shown after the next key |
| --- | --- | --- | --- | --- | --- |
| Typing in foot | 0.5 | 3.8 ms | 6.6 ms | 3.7 (3.4 to 4.1) | 0 of 400 |
| Typing in foot | 1 | 3.8 ms | 6.9 ms | 3.8 (3.6 to 4.1) | 0 of 400 |
| Typing in foot | 2 | 3.8 ms | 6.7 ms | 3.7 (3.6 to 4.0) | 0 of 400 |
| Typing beside the clip | 0.5 | 162.9 ms | 313.1 ms | 159.2 (140.5 to 205.5) | 223 of 400 |
| Typing beside the clip | 1 | 60.1 ms | 104.7 ms | 59.5 (47.6 to 66.2) | 2 of 400 |
| Typing beside the clip | 2 | 65.2 ms | 102.6 ms | 63.0 (52.7 to 69.5) | 2 of 400 |

### CPU by process, in percent of one core

| Workload | CPUs | App | Host | Backend | Tab, its page | Tab, all of Chromium | Frames a second | Of the clip's 30 a second, lost, % | KiB a frame | Host ms a frame |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Typing in foot | 0.5 | foot 0.2 (0.2 to 0.2) | 0.3 (0.3 to 0.3) | 0.7 (0.6 to 0.9) | 6.0 (5.7 to 6.8) | 11.8 (10.7 to 13.0) | foot 6.7 (6.7 to 6.7) |  | 0.2 (0.2 to 0.2) | 0.49 (0.46 to 0.51) |
| Typing in foot | 1 | foot 0.2 (0.2 to 0.2) | 0.3 (0.3 to 0.3) | 0.7 (0.6 to 0.9) | 5.7 (5.7 to 6.7) | 11.3 (11.2 to 12.7) | foot 6.7 (6.7 to 6.7) |  | 0.2 (0.2 to 0.2) | 0.47 (0.46 to 0.51) |
| Typing in foot | 2 | foot 0.2 (0.2 to 0.2) | 0.3 (0.3 to 0.3) | 0.7 (0.6 to 0.9) | 5.8 (5.5 to 7.0) | 11.5 (11.0 to 13.2) | foot 6.7 (6.7 to 6.7) |  | 0.2 (0.2 to 0.2) | 0.49 (0.47 to 0.51) |
| Wheel scroll in foot | 0.5 | foot 1.7 (1.6 to 1.8) | 17.0 (16.3 to 17.5) | 8.7 (7.6 to 9.2) | 38.3 (36.8 to 39.8) | 59.7 (57.6 to 62.0) | foot 19.0 (18.8 to 19.3) |  | 169.7 (169.5 to 169.9) | 8.95 (8.46 to 9.16) |
| Wheel scroll in foot | 1 | foot 1.6 (1.5 to 1.7) | 16.6 (15.1 to 17.2) | 6.3 (4.9 to 10.9) | 36.2 (34.5 to 39.0) | 57.0 (53.5 to 60.5) | foot 19.8 (19.8 to 20.0) |  | 170.3 (170.3 to 170.3) | 8.39 (7.59 to 8.63) |
| Wheel scroll in foot | 2 | foot 1.7 (1.6 to 1.8) | 16.6 (15.9 to 17.9) | 9.0 (7.0 to 10.3) | 37.3 (35.3 to 39.5) | 57.8 (55.6 to 61.8) | foot 20.0 (19.8 to 20.0) |  | 170.3 (170.3 to 170.3) | 8.30 (7.96 to 8.97) |
| Wheel scroll in the browser | 0.5 | browser 23.5 (22.5 to 25.4) | 19.4 (18.6 to 19.9) | 5.0 (3.2 to 6.8) | 39.8 (38.6 to 41.8) | 66.9 (65.5 to 70.3) | browser 15.5 (14.1 to 16.9) |  | 152.2 (128.2 to 165.8) | 12.46 (11.53 to 13.12) |
| Wheel scroll in the browser | 1 | browser 34.8 (30.5 to 36.8) | 28.2 (25.8 to 32.4) | 5.8 (4.4 to 8.9) | 48.6 (44.7 to 50.3) | 84.8 (77.0 to 88.3) | browser 21.5 (19.5 to 22.9) |  | 125.3 (114.1 to 210.3) | 13.11 (11.28 to 15.71) |
| Wheel scroll in the browser | 2 | browser 32.9 (30.6 to 37.6) | 27.0 (26.6 to 34.6) | 5.7 (2.6 to 7.3) | 48.1 (45.1 to 52.1) | 82.4 (78.0 to 92.3) | browser 22.5 (20.0 to 22.9) |  | 124.2 (115.2 to 151.9) | 12.02 (11.69 to 17.31) |
| The 720p clip in the browser | 0.5 | browser 30.0 (29.6 to 31.2) | 17.5 (16.9 to 18.2) | 2.5 (1.4 to 3.3) | 15.0 (13.7 to 15.6) | 28.4 (26.7 to 29.7) | browser 8.0 (7.6 to 8.9) | 73 (70 to 75) | 69.1 (49.5 to 78.6) | 21.10 (19.42 to 22.34) |
| The 720p clip in the browser | 1 | browser 36.3 (35.7 to 37.3) | 38.2 (36.1 to 39.4) | 2.8 (2.4 to 4.9) | 29.6 (28.6 to 30.5) | 57.1 (55.8 to 58.9) | browser 18.5 (17.9 to 19.1) | 38 (36 to 40) | 52.0 (50.8 to 59.2) | 20.68 (18.86 to 21.38) |
| The 720p clip in the browser | 2 | browser 35.9 (35.1 to 37.3) | 38.3 (36.5 to 39.4) | 2.8 (1.8 to 4.2) | 29.1 (28.7 to 30.1) | 56.2 (54.7 to 58.8) | browser 18.6 (18.4 to 19.5) | 38 (35 to 39) | 52.4 (49.4 to 57.2) | 20.31 (18.74 to 21.33) |
| Typing beside the clip | 0.5 | foot 0.2 (0.2 to 0.2)<br>browser 28.9 (28.5 to 30.1) | 19.0 (17.8 to 19.5) | 2.2 (1.0 to 3.3) | 20.3 (19.7 to 22.6) | 38.7 (37.3 to 43.6) | foot 6.2 (6.0 to 6.5)<br>browser 9.3 (8.5 to 9.8) | 68 (67 to 72) | 37.5 (32.5 to 50.2) | 12.13 (10.99 to 13.10) |
| Typing beside the clip | 1 | foot 0.2 (0.2 to 0.2)<br>browser 36.2 (34.1 to 39.1) | 35.7 (34.4 to 40.2) | 4.2 (3.0 to 5.5) | 36.5 (34.1 to 38.7) | 71.4 (66.6 to 74.8) | foot 6.8 (6.8 to 6.8)<br>browser 18.5 (17.0 to 19.3) | 38 (36 to 43) | 47.3 (44.1 to 62.8) | 14.09 (13.15 to 16.89) |
| Typing beside the clip | 2 | foot 0.2 (0.2 to 0.2)<br>browser 37.4 (35.5 to 39.7) | 38.0 (35.2 to 39.8) | 4.1 (3.9 to 5.4) | 37.3 (35.5 to 38.3) | 72.5 (70.1 to 75.8) | foot 6.8 (6.8 to 6.8)<br>browser 17.7 (17.2 to 18.6) | 40 (38 to 43) | 47.7 (44.3 to 53.8) | 14.99 (13.89 to 16.54) |

### The host by stage, half a CPU, in percent of one core

| Stage | Typing in foot | Wheel scroll in foot | Wheel scroll in the browser | The 720p clip in the browser | Typing beside the clip |
| --- | --- | --- | --- | --- | --- |
| Copy and compare | 0.00 (1%) | 2.16 (13%) | 5.82 (30%) | 3.05 (18%) | 3.05 (16%) |
| Compose | 0.00 (0%) | 1.24 (7%) | 1.84 (10%) | 1.02 (6%) | 0.96 (5%) |
| Scroll search | 0.00 (0%) | 0.23 (1%) | 2.40 (12%) | 0.10 (1%) | 0.00 (0%) |
| Choosing | 0.00 (0%) | 0.07 (0%) | 0.00 (0%) | 0.42 (2%) | 0.44 (2%) |
| Colour conversion | 0.00 (0%) | 0.26 (2%) | 0.00 (0%) | 1.42 (8%) | 1.59 (9%) |
| Starting a VP8 stream | 0.00 (0%) | 0.01 (0%) | 0.00 (0%) | 1.76 (10%) | 1.86 (10%) |
| VP8 | 0.00 (0%) | 1.81 (11%) | 0.00 (0%) | 7.05 (41%) | 8.69 (46%) |
| JPEG | 0.00 (0%) | 0.00 (0%) | 0.00 (0%) | 0.00 (0%) | 0.00 (0%) |
| Lossless WebP | 0.02 (6%) | 9.49 (56%) | 8.37 (44%) | 2.06 (12%) | 1.63 (9%) |
| Writing to the control socket | 0.01 (2%) | 0.12 (1%) | 0.09 (0%) | 0.03 (0%) | 0.03 (0%) |
| The rest: Wayland, input, the event loop | 0.29 (90%) | 1.59 (9%) | 0.80 (4%) | 0.49 (3%) | 0.63 (3%) |
| **Stages and rest** | 0.33 (100%) | 16.98 (100%) | 19.35 (100%) | 17.54 (100%) | 18.97 (100%) |
| The host from `/proc` | 0.33 (100%) | 16.98 (100%) | 19.35 (100%) | 17.61 (100%) | 19.01 (100%) |

### The host by stage, one CPU, in percent of one core

| Stage | Typing in foot | Wheel scroll in foot | Wheel scroll in the browser | The 720p clip in the browser | Typing beside the clip |
| --- | --- | --- | --- | --- | --- |
| Copy and compare | 0.00 (1%) | 2.03 (12%) | 9.54 (34%) | 6.04 (16%) | 6.06 (16%) |
| Compose | 0.00 (0%) | 1.15 (7%) | 2.76 (10%) | 1.87 (5%) | 1.94 (5%) |
| Scroll search | 0.00 (0%) | 0.22 (1%) | 3.96 (14%) | 0.00 (0%) | 0.00 (0%) |
| Choosing | 0.00 (0%) | 0.07 (0%) | 0.00 (0%) | 0.89 (2%) | 0.86 (2%) |
| Colour conversion | 0.00 (0%) | 0.25 (2%) | 0.00 (0%) | 3.20 (8%) | 2.98 (8%) |
| Starting a VP8 stream | 0.00 (0%) | 0.01 (0%) | 0.00 (0%) | 3.93 (10%) | 3.97 (11%) |
| VP8 | 0.00 (0%) | 1.81 (11%) | 0.00 (0%) | 18.44 (48%) | 16.44 (44%) |
| JPEG | 0.00 (0%) | 0.00 (0%) | 0.00 (0%) | 0.00 (0%) | 0.00 (0%) |
| Lossless WebP | 0.02 (6%) | 9.48 (56%) | 10.21 (36%) | 2.85 (8%) | 3.18 (9%) |
| Writing to the control socket | 0.01 (2%) | 0.12 (1%) | 0.11 (0%) | 0.06 (0%) | 0.07 (0%) |
| The rest: Wayland, input, the event loop | 0.28 (90%) | 1.51 (9%) | 1.19 (4%) | 0.88 (2%) | 1.09 (3%) |
| **Stages and rest** | 0.31 (100%) | 16.63 (100%) | 28.22 (100%) | 38.22 (100%) | 35.74 (100%) |
| The host from `/proc` | 0.32 (101%) | 16.67 (100%) | 28.22 (100%) | 38.23 (100%) | 35.87 (100%) |

### The host by stage, two CPUs, in percent of one core

| Stage | Typing in foot | Wheel scroll in foot | Wheel scroll in the browser | The 720p clip in the browser | Typing beside the clip |
| --- | --- | --- | --- | --- | --- |
| Copy and compare | 0.00 (1%) | 2.11 (13%) | 9.23 (34%) | 5.89 (16%) | 6.32 (16%) |
| Compose | 0.00 (0%) | 1.20 (7%) | 2.77 (10%) | 1.90 (5%) | 1.92 (5%) |
| Scroll search | 0.00 (0%) | 0.23 (1%) | 3.91 (14%) | 0.00 (0%) | 0.00 (0%) |
| Choosing | 0.00 (0%) | 0.07 (0%) | 0.00 (0%) | 0.91 (2%) | 0.93 (2%) |
| Colour conversion | 0.00 (0%) | 0.24 (1%) | 0.00 (0%) | 3.14 (8%) | 3.22 (8%) |
| Starting a VP8 stream | 0.00 (0%) | 0.01 (0%) | 0.00 (0%) | 3.92 (11%) | 3.77 (10%) |
| VP8 | 0.00 (0%) | 1.79 (11%) | 0.04 (0%) | 18.26 (48%) | 17.36 (46%) |
| JPEG | 0.00 (0%) | 0.00 (0%) | 0.00 (0%) | 0.00 (0%) | 0.00 (0%) |
| Lossless WebP | 0.02 (6%) | 9.33 (56%) | 9.57 (35%) | 2.90 (8%) | 3.28 (8%) |
| Writing to the control socket | 0.01 (2%) | 0.12 (1%) | 0.11 (0%) | 0.06 (0%) | 0.07 (0%) |
| The rest: Wayland, input, the event loop | 0.29 (90%) | 1.54 (9%) | 1.15 (4%) | 0.90 (2%) | 1.07 (3%) |
| **Stages and rest** | 0.32 (100%) | 16.59 (100%) | 26.99 (100%) | 38.30 (100%) | 37.96 (100%) |
| The host from `/proc` | 0.33 (101%) | 16.59 (100%) | 26.99 (100%) | 38.30 (100%) | 38.08 (100%) |

### The conditions

| Workload | CPUs | Runs (dropped) | Load at the start | Other work, cores | Throttled, ms a second | Memory in use, MiB | Memory cap |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Typing in foot | 0.5 | 10 (0) | 0.88 (0.50 to 1.50) | 0.01 (0.00 to 0.02) | 0 (0 to 0) | 65 (64 to 65) | 1 GiB |
| Typing in foot | 1 | 10 (0) | 0.25 (0.14 to 0.45) | 0.02 (0.01 to 0.03) | 0 (0 to 0) | 65 (64 to 68) | 1 GiB |
| Typing in foot | 2 | 10 (0) | 0.23 (0.16 to 0.42) | 0.01 (0.00 to 0.04) | 0 (0 to 0) | 66 (66 to 67) | 1 GiB |
| Wheel scroll in foot | 0.5 | 10 (0) | 1.64 (1.46 to 1.94) | 0.00 (0.00 to 0.12) | 84 (65 to 108) | 77 (74 to 97) | 1 GiB |
| Wheel scroll in foot | 1 | 10 (0) | 1.15 (0.95 to 1.43) | 0.00 (0.00 to 0.01) | 0 (0 to 0) | 88 (79 to 102) | 1 GiB |
| Wheel scroll in foot | 2 | 10 (0) | 1.35 (1.13 to 1.85) | 0.00 (0.00 to 0.02) | 0 (0 to 0) | 88 (84 to 104) | 1 GiB |
| Wheel scroll in the browser | 0.5 | 10 (0) | 1.86 (0.20 to 1.93) | 0.01 (0.00 to 0.03) | 567 (524 to 667) | 280 (272 to 338) | 1 GiB |
| Wheel scroll in the browser | 1 | 10 (0) | 1.95 (1.84 to 1.99) | 0.00 (0.00 to 0.00) | 8 (0 to 19) | 277 (269 to 298) | 1 GiB |
| Wheel scroll in the browser | 2 | 10 (0) | 1.85 (1.70 to 1.96) | 0.00 (0.00 to 0.00) | 0 (0 to 0) | 288 (273 to 302) | 1 GiB |
| The 720p clip in the browser | 0.5 | 10 (1) | 1.16 (0.68 to 1.99) | 0.02 (0.01 to 0.04) | 1034 (983 to 1108) | 328 (316 to 352) | 1 GiB |
| The 720p clip in the browser | 1 | 10 (1) | 1.84 (1.38 to 1.96) | 0.00 (0.00 to 0.01) | 7 (0 to 23) | 350 (342 to 361) | 1 GiB |
| The 720p clip in the browser | 2 | 10 (1) | 1.89 (1.68 to 1.98) | 0.00 (0.00 to 0.00) | 0 (0 to 0) | 346 (329 to 357) | 1 GiB |
| Typing beside the clip | 0.5 | 10 (0) | 1.45 (0.90 to 1.99) | 0.04 (0.02 to 0.05) | 938 (808 to 1007) | 327 (316 to 344) | 1 GiB |
| Typing beside the clip | 1 | 10 (0) | 1.86 (1.64 to 1.98) | 0.00 (0.00 to 0.00) | 12 (8 to 23) | 349 (344 to 355) | 1 GiB |
| Typing beside the clip | 2 | 10 (0) | 1.92 (1.72 to 1.95) | 0.00 (0.00 to 0.01) | 0 (0 to 0) | 354 (336 to 360) | 1 GiB |

<!-- end of the tables -->

The stages and the rest are within 1% of `/proc` in every run that counts (the limit is 10%).

## What runs out first

- **Half a CPU: the CPU.** One picture of the clip takes 61 ms of CPU (Chrome 37, the host 21, the backend 3). Half a CPU has
  500 ms a second, so 8.2 pictures fit. 8.0 came.
- **One CPU: the clock.** The host rests 33 ms after each step, and a step works for 20.6 ms. That makes 18.6 pictures a
  second, and 18.5 came. The desktop used 77% of the CPU.
- **Two CPUs: the clock again.** Hardly a number is better than on one, because the host does one thing at a time.
- **A key beside the clip** waits for the clock's next step, then for the clip's picture in front of it. On one CPU nine
  keys in ten take 28 to 105 ms, where a step with its work is 54. On half a CPU a key waits for the CPU too.

## A new video stream for 7 to 8 frames in 10

`Canvas::observe` (`pixels.rs`) takes this frame's changed rectangle as the video's place. `take_video_frame` starts a new
stream when that place isn't the last one, to the pixel. Every new stream begins with a keyframe. Three runs each, one CPU:

| Clip | New streams, in 100 frames | Host, ms a frame | Colour conversion |
|---|---|---|---|
| `clip` (`testsrc2`: most of it stands still) | 79 to 85 | 20 | 8% |
| `film` (the same under a grain) and a Mandelbrot zoom | 0 to 1 | 19 to 22 | 17% |
| A soft picture with grain | 0 | 29 to 31 | 12% |
| The same between black bars | 27 to 34 | 32 to 36 | 9% |

So it isn't the bitrate or the size of the window. Cartoons, recorded screens and films between bars have it, a film that fills
its window doesn't. **What it costs:** on the same 720p pictures a delta takes 7.8 ms to encode. A new stream takes 22.3 ms and
3.3 ms more to set up, 3.3 times as much. For three other clips it was 2.0 to 2.2 times.

**A mend would keep the place steady:** grow it to hold the new change, up to today's limit of 1.5 times, and start a new stream
only then. A trial of two lines did that, against today's build in turns, ten pairs, with the middle 95 of 100 draws:

| The clip | Half a CPU | One CPU |
|---|---|---|
| New streams, in 100 frames | 71 to 16 | 78 to 18 |
| Host, ms a frame | -21% (-24 to -18) | -22% (-25 to -20) |
| Pictures a second | +14% (+11 to +18) | +9% (+8 to +10) |
| KiB a frame | +20% (-1 to +43) | +27% (+20 to +34) |

It isn't built. Open in it: the bytes, text beside a film that would turn soft, and when the place may shrink again.

## What the numbers decide

| Waiting for a number | It starts when | Reached? |
|---|---|---|
| [Brief 373](../briefs/todo/373-a-step-of-the-frame-clock-lasts-33-ms.md), the clock | It has a bar of its own | It can help on one CPU and two. On half a CPU the clock isn't the limit. 30 pictures a second would take about 105% of one CPU today and 90% with the steady place, so that comes first |
| [Brief 202](../briefs/todo/202-video-colours-are-converted-faster.md), whether `convert_row` and `opaque` join | One takes over 10% of a frame | No, at every cap. All of the choosing, `opaque` in it, is 2%. `convert_row` took 0.45 ms for a whole 720p picture on its own, about 3% |
| Brief 202's own bar | 20% less host CPU a frame on the clip | Out of reach: the conversion is 8% on the clip at every cap, and 17% on `film` |
| [Brief 203](../briefs/todo/203-the-window-you-type-in-goes-first.md) | Typing beside the clip is 16 ms slower at the p95 than alone, on two CPUs | Yes, 96 ms (98 on one CPU, 307 on half). Part of it is the clock, which threads don't shorten, so measure again after 373 |
| [Brief 221](../briefs/todo/221-the-tab-says-when-it-is-ready-for-the-next-frame.md) | A clip over 100 ms and 10 Mbit/s is over 500 ms old at the p95 | Not measured here. The scroll in foot sends 28 Mbit/s and the browser's 22, so either is too much for that link. The clip sends 8 |
| [Brief 223](../briefs/todo/223-the-window-in-front-may-draw-60-times-a-second.md) | 50 pictures a second in a browser scroll | Not yet, at any cap. The host needs 12 to 13 ms a picture. About 8 of them prepare it, and at 8 the brief falls back to 33 ms. With Chrome and the backend it is 30 to 32 ms, so one CPU has room for some 32 pictures |
| Our own lossless codec | Lossless encoding is over 30% of the host's CPU | Yes for both scrolls (56% in foot, 36 to 43% in the browser), at every cap. No for video and typing |
| Frames skip the backend | The relay is over 15% of a frame's CPU | For the scroll in foot, 29 to 33% of the server's part (10% with the tab), and for typing alone, 57% of 2 ms. No elsewhere. The scroll sends 170 KiB a frame, so smaller frames come first |

A tile cache needs a recorded hour of ordinary use, which these workloads don't give.

**The leak these readings found.** A stream that ended kept its picture's memory: about 600 MiB a minute of the clip on
Ubuntu. Since 1.920.0 the host stays at 25 MiB over four minutes. The readings above are from the mended build.
