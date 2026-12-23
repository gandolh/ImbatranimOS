---
summary: Where a Linux window's frame spends its time, stage by stage, for five workloads on one CPU and on two (brief 201). The method, the inputs with their sums and one command that runs all of it are here since 2026-12-23. The numbers are not measured yet, they wait for a quiet hour.
updated: 2026-12-23
---

# Research: rendering, measured

**Nothing is measured yet.** The code that measures is built and was tried on 2026-12-23, on a busy machine. The runs wait
for a quiet hour, and until then every table below says so. Don't quote numbers from the try-out: none are written here.

[The rendering plan](research-rendering-plan.md) orders its steps by cost, and the costs it knows are from before the host
sent only changed rows. This page takes them again. [how-we-measure.md](how-we-measure.md) has the general rules, and
[scripts/bench/README.md](../../scripts/bench/README.md) the commands to repeat it.

## How a run works

- **The container** is the dev container, `infrastructure-dev-1`, started for the runs and stopped after them. Its dev
  servers are put aside, so it holds one production build of the backend, the host and the apps.
- **The tab** is the real desktop in headless Chromium, 1920 by 1080, outside the container's limits. It draws without a
  graphics chip, so its CPU is higher than an ordinary browser's.
- **The host** is the release build with the cargo feature `profile`. It adds up the CPU time and the calls of each stage
  and answers on a socket with the totals so far. A run is the difference between two answers, so an app's start isn't
  in it. The feature is off by default, and the shipped binary has none of this code.
- **Stages are CPU time, not time passed.** On one CPU the host is often interrupted, and the wait would count as work.
- **Key to frame** is from the page's `keydown` to the first frame message of foot's window on the socket, as in
  [brief 115's measurement](research-host-encoder-thread.md). Drawing the frame isn't in it.
- **The CPU of the app, the backend and the host** is what `/proc` says about their threads, in nanoseconds. The tab's
  comes from Chromium. The desktop asks the backend for the machine's load now and then, and that is in both.

**Ten stages, not nine.** The try-out showed the host starting a new VP8 stream again and again while the clip played.
Making the encoder isn't encoding, and without a line of its own it would have counted as Wayland. Each run's file also
says how many frames came with a VP8 keyframe, which is the first frame of a new stream.

**Wayland's own share** is the host's CPU less the ten stages. It also holds input, the event loop and packing the
messages, so it is the most Wayland can cost, not exactly what it costs.

**The check on it:** the host's CPU by its own clock, which is the stages and the rest, has to be within 10% of what
`/proc` says from outside. A run where it isn't is dropped.

Each workload gets two warm-ups and ten runs under each cap. A run waits for a load under 2. One that began above it is
kept in a file and left out of the tables. The tables give the median, and the lowest and highest run in brackets.

## The five workloads

| Workload | What happens in a run | Length, and why |
|---|---|---|
| Typing in foot | 40 keys at a shell prompt, 150 ms apart | 6 s. Ten runs give 400 keys, so 20 of them lie above the p95 |
| Wheel scroll in foot | 60 notches up and 60 down, 20 a second, through 256 KiB of coloured text | 6 s. Down and back, so every run draws the same rows |
| Wheel scroll in Firefox | 40 notches down and 40 up a long page | 6.5 s. The last half second is Firefox's smooth scrolling coming to rest |
| The 720p clip in Firefox | Seconds 2 to 10 of the clip, one pixel to one | 8 s, about 200 frames. The host has settled on VP8 by second 2 |
| Typing beside the clip | The same 40 keys, over seconds 2 to 8 of the clip | 6 s, the same as typing alone |

Shorter runs aren't steady. The host's CPU jumps from one second to the next with what the clip or the page shows, and
over six to eight seconds the jumps even out. How far the ten runs still differ is in the tables' brackets.

## The inputs

They lie in `~/.cache/imbatranim-bench/` and never in the repo. `node scripts/bench/rendering.mjs --prepare` makes them.

| File | What | sha256 |
|---|---|---|
| `scrollback.txt` | Coloured text for foot, from a fixed seed | `76a8c3307ed016887922f8dce40be4b3485247509dc46ea81c2d12e1b563b62e` |
| `long-page.html` | Headings, paragraphs, lists and drawings, from a fixed seed | `876ba9acad9e722b15268b96dee4f4a4d86e935b5f0bfc3fea0a47b43fd1b617` |
| `clip.webm` | ffmpeg's `testsrc2`, 1280 by 720, 30 frames a second, 20 s, VP9 | `07fd84ecf1945e6adc52b9ef9536ca5ab9c8493788d15d6b92dde821d0faaf03` |
| `clip.html` | A page with only the clip. A press plays it from the start, the next one pauses it | `dd7b5e13b1f2dd5dde3777926862c0197c8b23296b0a124649817b35ed3f25f7` |
| `clip.rgba` | The clip's 600 frames as raw RGBA, 2,211,840,000 bytes, only with `--raw` | `c0ed397fa04a4af2aebc2e6c2836b60ce53e927fe27e260594bf14603301f990` |

The clip is made as on [research-video-in-linux-windows.md](research-video-in-linux-windows.md), with two flags more.
`-fflags +bitexact` leaves out a random number that WebM files carry, which gave that page's clip a new sum each time, and
`-threads 4` fixes how the encoder splits its work. ffmpeg is Ubuntu 22.04's 4.4.2, run in a throwaway container. The
clip came out the same, byte for byte, there and on the laptop.

**Brief 204 reads `clip.rgba`:** 3,686,400 bytes a frame, no header, rows from the top, red, green, blue, alpha.

## The numbers

<!-- tables: node scripts/bench/rendering.mjs --fill -->

### Key to frame

| Workload | CPUs | Median | p95 | The runs' medians, ms | Keys without a frame |
| --- | --- | --- | --- | --- | --- |
| Typing in foot | 1 | not measured yet | not measured yet | not measured yet | not measured yet |
| Typing in foot | 2 | not measured yet | not measured yet | not measured yet | not measured yet |
| Typing beside the clip | 1 | not measured yet | not measured yet | not measured yet | not measured yet |
| Typing beside the clip | 2 | not measured yet | not measured yet | not measured yet | not measured yet |

### CPU by process, in percent of one core

| Workload | CPUs | App | Host | Backend | Tab, its page | Tab, all of Chromium | Frames a second | Host ms a frame |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Typing in foot | 1 | not measured yet | not measured yet | not measured yet | not measured yet | not measured yet | not measured yet | not measured yet |
| Typing in foot | 2 | not measured yet | not measured yet | not measured yet | not measured yet | not measured yet | not measured yet | not measured yet |
| Wheel scroll in foot | 1 | not measured yet | not measured yet | not measured yet | not measured yet | not measured yet | not measured yet | not measured yet |
| Wheel scroll in foot | 2 | not measured yet | not measured yet | not measured yet | not measured yet | not measured yet | not measured yet | not measured yet |
| Wheel scroll in Firefox | 1 | not measured yet | not measured yet | not measured yet | not measured yet | not measured yet | not measured yet | not measured yet |
| Wheel scroll in Firefox | 2 | not measured yet | not measured yet | not measured yet | not measured yet | not measured yet | not measured yet | not measured yet |
| The 720p clip in Firefox | 1 | not measured yet | not measured yet | not measured yet | not measured yet | not measured yet | not measured yet | not measured yet |
| The 720p clip in Firefox | 2 | not measured yet | not measured yet | not measured yet | not measured yet | not measured yet | not measured yet | not measured yet |
| Typing beside the clip | 1 | not measured yet | not measured yet | not measured yet | not measured yet | not measured yet | not measured yet | not measured yet |
| Typing beside the clip | 2 | not measured yet | not measured yet | not measured yet | not measured yet | not measured yet | not measured yet | not measured yet |

### The host by stage, one CPU

| Stage | Typing in foot | Wheel scroll in foot | Wheel scroll in Firefox | The 720p clip in Firefox | Typing beside the clip |
| --- | --- | --- | --- | --- | --- |
| Copy and compare | not measured yet | not measured yet | not measured yet | not measured yet | not measured yet |
| Compose | not measured yet | not measured yet | not measured yet | not measured yet | not measured yet |
| Scroll search | not measured yet | not measured yet | not measured yet | not measured yet | not measured yet |
| Choosing | not measured yet | not measured yet | not measured yet | not measured yet | not measured yet |
| Colour conversion | not measured yet | not measured yet | not measured yet | not measured yet | not measured yet |
| Starting a VP8 stream | not measured yet | not measured yet | not measured yet | not measured yet | not measured yet |
| VP8 | not measured yet | not measured yet | not measured yet | not measured yet | not measured yet |
| JPEG | not measured yet | not measured yet | not measured yet | not measured yet | not measured yet |
| Lossless WebP | not measured yet | not measured yet | not measured yet | not measured yet | not measured yet |
| Writing to the control socket | not measured yet | not measured yet | not measured yet | not measured yet | not measured yet |
| The rest: Wayland, input, the event loop | not measured yet | not measured yet | not measured yet | not measured yet | not measured yet |
| **Stages and rest** | not measured yet | not measured yet | not measured yet | not measured yet | not measured yet |
| The host from `/proc` | not measured yet | not measured yet | not measured yet | not measured yet | not measured yet |

### The host by stage, two CPUs

| Stage | Typing in foot | Wheel scroll in foot | Wheel scroll in Firefox | The 720p clip in Firefox | Typing beside the clip |
| --- | --- | --- | --- | --- | --- |
| Copy and compare | not measured yet | not measured yet | not measured yet | not measured yet | not measured yet |
| Compose | not measured yet | not measured yet | not measured yet | not measured yet | not measured yet |
| Scroll search | not measured yet | not measured yet | not measured yet | not measured yet | not measured yet |
| Choosing | not measured yet | not measured yet | not measured yet | not measured yet | not measured yet |
| Colour conversion | not measured yet | not measured yet | not measured yet | not measured yet | not measured yet |
| Starting a VP8 stream | not measured yet | not measured yet | not measured yet | not measured yet | not measured yet |
| VP8 | not measured yet | not measured yet | not measured yet | not measured yet | not measured yet |
| JPEG | not measured yet | not measured yet | not measured yet | not measured yet | not measured yet |
| Lossless WebP | not measured yet | not measured yet | not measured yet | not measured yet | not measured yet |
| Writing to the control socket | not measured yet | not measured yet | not measured yet | not measured yet | not measured yet |
| The rest: Wayland, input, the event loop | not measured yet | not measured yet | not measured yet | not measured yet | not measured yet |
| **Stages and rest** | not measured yet | not measured yet | not measured yet | not measured yet | not measured yet |
| The host from `/proc` | not measured yet | not measured yet | not measured yet | not measured yet | not measured yet |

### The conditions

| Workload | CPUs | Runs (dropped) | Load at the start | Other work, cores | Throttled, ms a second | Memory in use, MiB | Memory cap |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Typing in foot | 1 | 0 (0) | not measured yet | not measured yet | not measured yet | not measured yet | not measured yet |
| Typing in foot | 2 | 0 (0) | not measured yet | not measured yet | not measured yet | not measured yet | not measured yet |
| Wheel scroll in foot | 1 | 0 (0) | not measured yet | not measured yet | not measured yet | not measured yet | not measured yet |
| Wheel scroll in foot | 2 | 0 (0) | not measured yet | not measured yet | not measured yet | not measured yet | not measured yet |
| Wheel scroll in Firefox | 1 | 0 (0) | not measured yet | not measured yet | not measured yet | not measured yet | not measured yet |
| Wheel scroll in Firefox | 2 | 0 (0) | not measured yet | not measured yet | not measured yet | not measured yet | not measured yet |
| The 720p clip in Firefox | 1 | 0 (0) | not measured yet | not measured yet | not measured yet | not measured yet | not measured yet |
| The 720p clip in Firefox | 2 | 0 (0) | not measured yet | not measured yet | not measured yet | not measured yet | not measured yet |
| Typing beside the clip | 1 | 0 (0) | not measured yet | not measured yet | not measured yet | not measured yet | not measured yet |
| Typing beside the clip | 2 | 0 (0) | not measured yet | not measured yet | not measured yet | not measured yet | not measured yet |

<!-- end of the tables -->

## What the numbers will decide

| Waiting for a number | It starts when | Reached? |
|---|---|---|
| [Brief 202](../briefs/todo/202-video-colours-are-converted-faster.md), and whether `convert_row` and `opaque` join it | One of the two takes over 10% of a frame | not measured yet |
| [Brief 203](../briefs/todo/203-the-window-you-type-in-goes-first.md) | Typing beside the clip is 16 ms slower at the p95 than typing alone, on two CPUs | not measured yet |
| Our own lossless codec | Lossless encoding is over 30% of the host's CPU | not measured yet |
| Frames skip the backend | The relay is over 15% of a frame's CPU | not measured yet |

A tile cache needs a recorded hour of ordinary use, which these workloads don't give.

## What the method can't see

- **Work outside Linux.** The load and the "other work" column count this Linux system only. On Windows with WSL, what
  Windows itself does shows in neither.
- **The memory cap needs a decision.** Docker gives a container its limit files read-only, for root too, so the command
  on [how-we-measure.md](how-we-measure.md) that writes them fails in today's dev container. The CPU cap goes through
  `docker update`, which can lift it again. It can't lift a memory limit. Without the cap the last table says "none" and
  shows how much memory was in use.
