---
summary: How brief 201 measures a Linux window's frame (2026-12-23, natively and for any computer since 2026-12-31) - the desktop on your own Linux computer or in the dev container, in a cgroup with half a CPU, one or two, five workloads with fixed inputs and their sums, ten stages in CPU time, how two builds are compared in turns, and what the method can't see. The numbers are on research-rendering-measured.md.
updated: 2026-12-31
---

# Research: how a frame is measured

The numbers and what they mean are on [research-rendering-measured.md](research-rendering-measured.md), the commands in
[scripts/bench/README.md](../../scripts/bench/README.md), the general rules on [how-we-measure.md](how-we-measure.md).

## How a run works

- **Under test** are one production build of the backend, the Wayland host, the session bus and the apps. They run as an
  ordinary user in a cgroup of their own, with 1 GiB and half a CPU, one or two. `--native` does that on any Linux computer,
  with cgroups of version 1 or 2. Without it, the dev container is borrowed for the runs, and its dev servers are put aside.
- **The tab** is the real desktop in headless Chromium, 1920 by 1080, outside the cap. It draws without a graphics chip, so its
  CPU is higher than an ordinary browser's. On a computer with two CPUs it shares them with the capped group.
- **The browser under test** is Firefox. Where there is none, Chrome stands in for it, and every table says so.
- **The host** is the release build with the cargo feature `profile`. It adds up the CPU time and the calls of each stage
  and answers on a socket with the totals so far. A run is the difference between two answers, so an app's start isn't
  in it. The feature is off by default, and the shipped binary has none of this code.
- **Stages are CPU time, not time passed.** Under a cap the host is often interrupted, and the wait would count as work.
- **Key to frame** is from the page's `keydown` to the first frame message of foot's window that shows the letter. Drawing the
  frame isn't in it. On half a CPU foot draws two or three letters at once, so the first frame after a key can be an earlier
  key's. A frame's right edge tells how many letters it shows.
- **The CPU of the app, the backend and the host** is what `/proc` says about their threads, in nanoseconds. The tab's
  comes from Chromium. The desktop asks the backend for the machine's load now and then, and that is in both.

**Ten stages, not nine.** Making a VP8 encoder isn't encoding, and without a line of its own it would count as Wayland. The
host makes one for every new video stream.

**Wayland's own share** is the host's CPU less the ten stages. It also holds input, the event loop and packing the
messages, so it is the most Wayland can cost, not exactly what it costs.

**The check on it.** The host's CPU by its own clock, which is the stages and the rest, has to be within 10% of what `/proc`
says from outside.

**A run is dropped** when that check fails, when it began at a load of 2 or more, when other programs used over a quarter of
a CPU during it, when more than 8 MiB went to swap, or when the workload didn't happen (no scroll, the clip not sent as
video). It stays in its file with the reason. Each workload gets two warm-ups after a start and ten runs that count, under
each cap. When memory comes near the cap the desktop starts afresh. The tables give the median, and the lowest and highest
run in brackets.

## Two builds in turns

`--compare` opens both desktops at once, each in a cgroup of its own. One stands still while the other is measured: before,
after, before, after. After five pairs both start afresh, the other way round. A reading is taken over all ten runs of a build,
and its spread is a paired bootstrap: the same ten pairs are drawn 2,000 times with some left out and some counted twice, and
the table gives the middle 95 of 100 differences.

It has to be in turns. The same build on the same machine took 13.7 ms a frame in one minute and 20.2 in another
(2026-12-31), because a virtual machine shares its processor with strangers.

## The five workloads

| Workload | What happens in a run | Length, and why |
|---|---|---|
| Typing in foot | 40 keys at a shell prompt, 150 ms apart | 6 s. Ten runs give 400 keys, so 20 of them lie above the p95 |
| Wheel scroll in foot | 60 notches up and 60 down, 20 a second, through 256 KiB of coloured text | 6 s. Down and back, so every run draws the same rows |
| Wheel scroll in the browser | 40 notches down and 40 up a long page | 6.5 s. The last half second is the smooth scrolling coming to rest |
| The 720p clip in the browser | Seconds 2 to 10 of the clip, one pixel to one | 8 s. The host has settled on VP8 by second 2 |
| Typing beside the clip | The same 40 keys, over seconds 2 to 8 of the clip | 6 s, the same as typing alone |

## The inputs

They lie in `~/.cache/imbatranim-bench/` and never in the repo. `--prepare` makes them.

| File | What | sha256 |
|---|---|---|
| `scrollback.txt` | Coloured text for foot, from a fixed seed | `76a8c3307ed016887922f8dce40be4b3485247509dc46ea81c2d12e1b563b62e` |
| `long-page.html` | Headings, paragraphs, lists and drawings, from a fixed seed | `876ba9acad9e722b15268b96dee4f4a4d86e935b5f0bfc3fea0a47b43fd1b617` |
| `clip.html` | A page with only the clip. A press plays it from the start, the next one pauses it | `dd7b5e13b1f2dd5dde3777926862c0197c8b23296b0a124649817b35ed3f25f7` |
| `clip.webm` | ffmpeg's `testsrc2`, 1280 by 720, 30 frames a second, 20 s, VP9. Most of it stands still | ffmpeg 4.4.2 (the container's way): `07fd84ecf1945e6adc52b9ef9536ca5ab9c8493788d15d6b92dde821d0faaf03`<br>ffmpeg 6.1.1 (the readings of 2026-12-31): `e9fc7051998858d8bf87a1c5fe17fe4b42c5ab242b68e033b0d240454ac1c051` |
| `film.webm` | The same under a grain that moves every pixel, only with `--clip film` | ffmpeg 6.1.1: `5da7a858da460e9040b000805d50e5718a076cff497a1eca9c882ebff3a67ff2` |
| `clip.rgba` | The clip's 600 frames as raw RGBA, 2,211,840,000 bytes, only with `--raw` | ffmpeg 4.4.2: `c0ed397fa04a4af2aebc2e6c2836b60ce53e927fe27e260594bf14603301f990` |

Another ffmpeg makes another file of the same pictures, so compare two sets only when the clip's sum is the same.
`-fflags +bitexact` leaves out a random number that WebM files carry, and `-threads 4` fixes how the encoder splits its work.

**Brief 204 reads `clip.rgba`:** 3,686,400 bytes a frame, no header, rows from the top, red, green, blue, alpha.

## What the method can't see

- **Time that passes while the host waits for a CPU.** The stages leave it out on purpose. Key to frame has it.
- **How long anything takes elsewhere.** The tab shares the CPUs, so the times say better or worse (rule 8).
- **Work outside Linux.** The load and the "other work" column count this Linux system only. On Windows with WSL, what
  Windows itself does shows in neither.
- **The memory cap in the container.** Docker gives a container its limit files read-only, for root too, so the CPU cap goes
  through `docker update`, and 1 GiB can't be set there. `--native` sets both.
