---
summary: Research (2026-12-22) on how to organise rendering for the whole OS, asked after LinuxServer's Webtop 4.1 and Selkies posts. Wayland is not the overhead (about 96 bytes of messages a frame; the pixels stay in shared memory), so it stays as the contract with apps and our own work goes into the frame protocol to the tab, which already exists. The OS's own apps keep costing the server nothing to draw. Order - measure again, faster colour conversion, small windows first, VP8 on the GPU; then app compatibility and running without Docker; then a tile cache or our own codec, each only when a number calls for it. Steps 1 to 6 and 8 are briefs 201 to 207 (filed 2026-12-22); nothing is built.
updated: 2026-12-30
---

# Research: a plan for rendering (2026-12-22)

**We learned** that Wayland costs almost nothing in our path; the time goes into encoding pixels and drawing them in
the app. **You should** keep Wayland as the only thing apps talk to, keep one stream per window, and spend the work
between the Wayland host and the tab, starting with a fresh measurement.

The owner's order: performance first, then compatibility with software the Linux community trusts, then performance
again through our own implementations. Sources and what wasn't read:
[research-rendering-plan-sources.md](research-rendering-plan-sources.md). Nothing was run for this page: the machine
was busy, so a benchmark would have measured the other work. Every number below is an earlier one of ours, or quoted.

**Filed the same day**, at the owner's word: steps 1 to 6 are briefs 201 to 206, in order, and step 8 is brief 207. Step 7
and phase 3 have no brief; each waits for the number or the trial named beside it.

## Three kinds of picture, cheapest first

| What | What the server sends | Server's drawing cost |
|---|---|---|
| The OS's own apps, installed web apps | Data; the browser draws | None |
| The Terminal | Text and escape codes | None |
| Linux apps (Firefox, LibreOffice, GIMP) | Pixels, per window, only what changed | The app's drawing, plus the host's encoding |

This is the main saving, and Selkies can't have it: it streams a whole desktop, so a clock tick or a menu is video too.
The rule from 2026-11-06 stays: Linux apps are for heavy work, and the OS's own apps stay in the tab
([decisions-linux-apps.md](decisions-linux-apps.md)).

## Where a Linux app's frame goes today

| Stage | Where | What we know |
|---|---|---|
| 1. The app draws | the app | Firefox scrolling: 25% of a core (2026-11-06) |
| 2. It tells the host | Wayland | About 96 bytes a frame, both ways, for one changed area. The pixels are in shared memory |
| 3. Compare and compose | `pixels.rs` | Not measured alone. Two full copies of each window are kept |
| 4. Choose and encode | `pixels.rs`, `video.rs` | Lossless: about 5 ms for a full 1280×800 terminal. VP8: about 10 ms for a 720p frame, 3.3 of them our own colour conversion |
| 5. Relay | the backend | About 0.1 ms of JavaScript a frame; the rest is socket work |
| 6. Draw | the tab | Under 0.1 ms of JavaScript, about 0.3 ms to draw |

A key typed in foot reached the tab as a frame in 5.0 ms (median, uncapped machine, 2026-11-23), and that is all six
stages. Whatever Wayland adds is inside it.

**Some of these numbers are stale.** The Firefox figures are from 2026-11-06, and brief 115's (typing beside a video)
from the morning of 2026-11-23. Sending only changed rows, moving scrolled rows and letting the clock sleep all came
that evening. They have to be taken again before anything is built on them.

## The shape: three contracts

1. **App to host: Wayland, never forked.** Every toolkit speaks it. A display protocol of our own would need a new
   backend in GTK, Qt, Chromium, Firefox and SDL, and would save 96 bytes a frame. X11 apps keep coming through
   Xwayland, installed on demand.
2. **Inside the host: one encoder interface.** Pixels and a rectangle go in, bytes come out. Lossless, VP8 on the CPU
   and VP8 on a GPU sit behind it. Choosing between them is a separate step that can be tested alone.
3. **Host to tab: our protocol** ([PROTOCOL.md](../../apps/wayland-host/PROTOCOL.md)). It is already ours, versioned,
   and new encodings are negotiated, so an old tab keeps working. "Write our own protocol" happens here.

## What others do, and the verdict

| Piece | What it does | Verdict |
|---|---|---|
| Selkies, Webtop 4.1 and 5.0 | A whole desktop as one video, over WebSockets, decoded with WebCodecs | **No** as a base: one screen, not windows. It confirms WebSockets, nothing sent at rest, and a sharp frame when motion stops; we have all three |
| pixelflux (its encoder library, MPL-2.0) | NVENC, VA-API and software encoders; takes frames an app pushes | **Learn from, don't link.** It brings its own smithay fork and about ten codec libraries. Runner-up, below |
| Its zero-copy GPU path | The app's GPU buffer goes to the encoder without passing the CPU | **Adapt**, for video regions, where a GPU exists |
| WSLg (Microsoft) | Linux apps as single Windows windows, through Weston and RDP | **Covered.** The same shape as ours, and it ships with Windows 11's WSL |
| wprs | Per-window Wayland over SSH; a fast lossless filter, then zstd | **Later**, as the model for a codec of our own |
| waypipe | Sends only differences from a mirror copy | **Covered** by the changed-rows work |
| Greenfield | A compositor in the browser | **No**, still. It has commits again (2026-11-12), but its server half still wants GStreamer |
| Content-type hints | Chromium and mpv tell the display "this is video" | **Adopt.** Today the host guesses, after six changed frames of eight |

## Phase 1: performance, with what exists

1. **Measure again.** Time per stage for five cases: typing, a foot scroll, a Firefox scroll, a 720p clip, typing
   beside the clip; on one CPU and on two. No bar: this one sets the others'.
2. **Faster colour conversion.** `rgba_to_i420` goes pixel by pixel. Use a vector library (pixelflux uses the `yuv`
   crate). Bar: 20% less host CPU per 720p frame, picture quality within 0.1 dB. Smallest change, helps every machine.
3. **The window you type in goes first.** Encoding moves off the event loop, and small frames of the focused window
   jump the queue. Brief 115 showed one CPU can't gain from a thread, so this needs the container allowed two. Bar:
   half of the gap step 1 finds. If step 1 finds under 16 ms, it isn't built.
4. **VP8 on the GPU, when there is one.** Intel's driver encodes VP8 on Kaby Lake to Tiger Lake and DG1, so the tab
   needs no change. Bar: at most a third of the CPU encoder's host time per frame, at no more than 1.2 times the bytes
   for the same look. Without a GPU, libvpx as today. Cost: 40 MiB of driver, so a build option and not the default
   image. Newer Intel chips dropped VP8 encoding, so they would need H.264 as a second codec.

## Phase 2: compatibility and trust

5. **Linux apps start on Wayland.** With both displays offered and no `XDG_SESSION_TYPE`, Chromium picks X11, which
   needs Xwayland running beside it. Set the session type and the toolkits' hints, then walk Chromium, VS Code and
   an SDL game.
6. **The host listens to what apps already say:** content type (video starts at once), idle inhibit (the screen stays
   on during a film) and viewport crop (GStreamer's video sink needs it). All are standard extensions that smithay has.
   Built on 2026-12-30 ([brief 206](../briefs/done/206-the-host-listens-to-what-apps-already-say.md)).
7. **Apps that draw on the GPU,** after step 4 proves the device works in the container. The host can ask for linear
   buffers and read them with `mmap`, with no OpenGL of its own (smithay has the calls; UNVERIFIED on a real device).
   Apps from Nix need Nix's Mesa at `/run/opengl-driver`.
8. **Running without Docker.** The same backend and host as a systemd service, under a Linux user of its own.
   Rendering doesn't change: both already ran outside the container for our measurements.

## Phase 3: our own implementations, each behind a number

| Idea | Build it when |
|---|---|
| A tile cache: the tab keeps pieces it has seen (a reopened menu, a switched tab) and the host names them | A recorded hour of normal use shows 20% of the lossless bytes were sent before |
| Our own lossless codec, on wprs's model | Lossless encoding is over 30% of host CPU in step 1. Chrome and Safari can't decompress zstd themselves, so the tab would need WebAssembly |
| Frames skip the backend | The relay is over 15% of a frame's CPU. The sign-in stays in the backend ([decisions-linux-apps.md](decisions-linux-apps.md)) |
| A Wayland extension of our own | We also patch an app or toolkit that would send it. None today |

## Running it: container or plain server, https or http

- **The container stays the default.** It is the wall around "limited permissions": one Linux user, no sudo, a memory
  cap. On a plain server the user account and systemd's sandboxing are that wall, and it is thinner.
- **https is the full experience.** Browsers give WebCodecs only to https and localhost. Over plain http from another
  machine a video falls back to JPEG (about twice the bytes and a third more host CPU), Linux apps have no sound, the
  clipboard is limited, and the Browser's service worker can't start. Sign-in works. The OS should say so once
  instead of failing quietly.
- **A GPU is opt-in.** Every app in the container could open the device, which exposes the kernel's graphics driver.
  systemd's default lets any user open it; some distributions restrict it to a group, which a rootless container's
  user isn't in, so the deploy has to grant it.

## The runner-up, and the hedge

- **Runner-up: pixelflux behind our encoder interface.** It wins if the OS has to run on NVIDIA, AMD and Intel
  alike, or if video and 3D become the main use. Its `push_host` call takes the kind of frame we have.
- **The strongest case against this plan:** GPU encoding is fiddly work that Selkies has already done for many cards,
  and we would repeat a small part of it for one family. Step 4 is the only place this bites, so it starts as a trial
  with a bar, and it can end as "measured, not built".
- **The hedge:** contract 2. The encoder can be swapped without touching the apps' side or the tab's.

## Weighed and left

- **Streaming the whole desktop.** It would make the server pay to draw what the browser draws for free.
- **WebRTC or WebTransport.** WebRTC needs more ports and often a TURN server. WebTransport needs https, and
  HTTP/3 or HTTP/2 support for it in every proxy on the way. WebSockets need one port, and Selkies made the same default.
- **H.264 on the CPU.** It tied with VP8 ([research-video-in-linux-windows.md](research-video-in-linux-windows.md)).

**Check this page again after June 2027:** codecs, browsers and Selkies all move fast.
