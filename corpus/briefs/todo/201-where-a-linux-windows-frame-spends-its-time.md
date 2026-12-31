# Brief 201: Where a Linux window's frame spends its time

**Depends on:** none. Briefs 202 and 203 use its workloads and its numbers.

**Builder:** Opus: a measurement that decides other work.

**Before you start:** run `brief-board guide`.

**Where it is measured (owner, 2026-12-31):** in the cloud workspace, natively, for any computer and not for one laptop: rule 8
of [how-we-measure.md](../../wiki/how-we-measure.md). It adds the half CPU to this brief's caps, and it stands where the text
below says "the dev container" or "a laptop".

Filed 2026-12-22 from [the rendering plan](../../wiki/research-rendering-plan.md), after the owner asked for its briefs.
Calls marked (planner) are Claude's. Line numbers are from that day.

## Context

The rendering plan orders its steps by what costs most, and the numbers it rests on are old. Firefox scrolling (app 25%
of a core, host 28%, backend 10%) was measured on 2026-11-06, and typing beside a video on the morning of 2026-11-23.
That evening the host began to send only changed rows, to move scrolled rows, and to rest its clock
([rounds 3 and 4](../../wiki/research-performance-sweep-1.md), [round 8](../../wiki/research-performance-sweep-2.md)).
Nobody has measured the stages one by one, or what Wayland itself costs.

## Decisions

All settled. None is open.

- **No bar.** This brief sets the bars' ground for the others; it ships numbers, a recipe and no change in behaviour.
- **The stages** (planner): copy and compare (`SurfaceImage::copy_from_shm`), compose (`Canvas::compose`), scroll search
  (`find_scroll`), choosing (`observe`, `opaque`), colour conversion (`rgba_to_i420`), VP8, JPEG, lossless WebP, and
  writing to the control socket. What is left of the host's CPU after them is Wayland, input and the event loop.
- **A cargo feature called `profile`, off by default** (planner). It adds up nanoseconds and calls per stage and prints
  one JSON line per session when the session closes. The shipped binary has none of it.
- **Five workloads:** typing in foot, a wheel scroll in foot, a wheel scroll of a long page in Firefox, the 720p clip of
  [research-video-in-linux-windows.md](../../wiki/research-video-in-linux-windows.md) in Firefox, and typing in foot
  beside that clip.
- **Two caps:** one CPU with 1 GiB, and two CPUs with 1 GiB.
- **The dev container is reused.** Build the host in the builder image, copy the binary in, and point
  `WAYLAND_HOST_BIN` at it. Never recreate the container.

## Files you OWN

- `apps/wayland-host/`: `Cargo.toml`, a new `src/profile.rs`, and the calls to it
- `scripts/bench/workloads/` and `scripts/bench/README.md`
- `corpus/wiki/research-rendering-measured.md` (new), and the stage table in `research-rendering-plan.md`

## Files you must NOT touch

- The protocol, the backend, `apps/core/`

## What to do

1. Read [how-we-measure.md](../../wiki/how-we-measure.md). Wait for a quiet machine: record the load average with every
   run, and drop a run that began above 2.
2. Add the feature and the workloads. The Firefox page and the clip are generated, with their sums on the wiki page.
3. For each workload and cap: two warm-ups and ten runs. Report median and p95 of key to frame where there is typing,
   and CPU per stage, for the app, the host, the backend and the tab.
4. Work out Wayland's own share, and say how: total host CPU less the stages.
5. Write the page. Say for 202, 203 and phase 3's ideas whether the number that would start them was reached.

## Acceptance

- The page holds the table for five workloads and two caps, with the machine, the load and the spread between runs.
- The stages and the rest add up to the host's CPU from `/proc` within 10%.
- A build without the feature gives the same frames byte for byte: the host's tests pass both ways.
- A stranger can repeat it from `scripts/bench/README.md`.
- `npm run check` and the host's `cargo test --locked` exit 0. Nothing to deploy.
