---
summary: Sources for the rendering plan (2026-12-22) - which commits and files of Selkies, pixelflux, wprs, waypipe, Greenfield, WSLg, Intel's media driver, the WebCodecs spec and our own host were read, how each number was derived, and what was not read. Nothing from the clones was run.
updated: 2026-12-22
---

# Sources: a plan for rendering (2026-12-22)

For [research-rendering-plan.md](research-rendering-plan.md). Everything was read on 2026-12-22. Clones were read,
never built or run, and no benchmark was made for the page.

## The posts the question came from

- [Webtop 4.1: X11 is dead, and what is Selkies anyway](https://www.linuxserver.io/blog/webtop-4-1-x11-is-dead-and-what-is-selkies-anyway)
  (2026-04-28). It gives no frame rate, latency, CPU or bandwidth figures and doesn't discuss security.
- LinuxServer's Webtop 4.0 (2026-01-07) and Webtop 5.0 / Selkies 2.0 (2026-09-25) posts. The end of the 5.0 post was
  read as a summary, not in full.

## Code and docs, at a commit

| Source | Commit | Read |
|---|---|---|
| [selkies-project/selkies](https://github.com/selkies-project/selkies) | `a700d231` | `docs/design.md`, `embedding.md`, `components/pixelflux.md`; parts of `web-client.md`, `start.md`, `usage.md`, `faq.md`; `crates/pixelflux/src/app_pipeline.rs` (its interface) |
| pixelflux (a mirror; developed inside selkies) | `05d4dd96` | `README.md`, `Cargo.toml`, `LICENSE`, the module list, the heads of `src/wayland/wm.rs` and `src/encoders/vaapi/mod.rs` |
| [wprs](https://github.com/wayland-transpositor/wprs) | `12b864dc` | `README.md`, the commit path in `src/server/smithay_handlers.rs` |
| [waypipe](https://gitlab.freedesktop.org/mstoeckl/waypipe) | `243ac160` | `README.md`, the options in `waypipe.scd` |
| [Greenfield](https://github.com/udevbe/greenfield) | `e5995757` | `README.md`, the log since 2023, `docs/pages/design/index.md:93,142`, the proxy's options |
| [xpra-html5](https://github.com/Xpra-org/xpra-html5) | `5bdb2ccc` | `README.md`; the codec lists in `OffscreenDecodeWorker.js` and `VideoDecoder.js` |
| [WSLg](https://github.com/microsoft/wslg) | `6942bb53` | `README.md:146-173` |
| [intel/media-driver](https://github.com/intel/media-driver) | `b8a56444` | `README.md:108-150`, `docs/media_features.md:57-100` |
| [cros-codecs](https://github.com/chromeos/cros-codecs) | `a050c6cd` | `README.md`: VA-API encoders for H.264, VP9 and AV1, not VP8 |
| [WebCodecs](https://github.com/w3c/webcodecs) | `e3e611cc` | `index.src.html:304,660`: `AudioDecoder` and `VideoDecoder` are `SecureContext` |
| [MDN's browser data](https://github.com/mdn/browser-compat-data) | `f1c5d4cd` | `api/DecompressionStream.json`: zstd in Firefox 138 only; `api/VideoDecoder.json` |
| [systemd](https://github.com/systemd/systemd) | `8e7fa489` | `meson_options.txt:435`: render nodes default to mode 0666; `rules.d/50-udev-default.rules.in:63` |

Also read: Chromium 159.0.8154.112 `ui/ozone/platform/wayland/host/wayland_surface.cc:635-643` and mpv's
`video/out/wayland_common.c:3871-3879` (both send a content type), `wayland.xml`, NixOS's
`nixos/modules/hardware/graphics.nix:152` (`/run/opengl-driver`), and Alpine 3.24's package pages:
`intel-media-driver` 39.6 MiB installed, `mesa` 42.1 MiB, `llvm21-libs` 170.4 MiB.

## Our own numbers, and where they come from

| Number | Page | Taken |
|---|---|---|
| Firefox scrolling: app 25%, host 28%, backend 10% of a core | [research-native-apps-via-wayland.md](research-native-apps-via-wayland.md) | 2026-11-06 |
| VP8 about 10 ms a 720p frame, 3.3 ms of it conversion; JPEG twice the bytes, a third more CPU | [research-video-in-linux-windows.md](research-video-in-linux-windows.md) | 2026-11-17 |
| Typing beside a video: 17 to 33 ms later at p95 | [research-host-encoder-thread.md](research-host-encoder-thread.md) | 2026-11-23, morning |
| Lossless about 5 ms and 250 KiB a full terminal frame | [research-performance-sweep-1.md](research-performance-sweep-1.md) | 2026-11-23, round 3 |
| Key to frame 5.0 ms median, 6 to 8 ms p95 | [research-performance-sweep-2.md](research-performance-sweep-2.md) | 2026-11-23, round 8 |
| Relay 0.1 ms, tab under 0.1 ms, drawing 0.3 ms | [research-performance-sweep-3.md](research-performance-sweep-3.md) | 2026-11-23, round 11 |

They come from different machines and caps, so they show which stage is large, not an exact sum.

**The 96 bytes** are worked out, not measured: a Wayland message is an 8-byte header plus 4 bytes an argument.
`attach` 20, `damage_buffer` 24, `frame` 12 and `commit` 8 go to the host; `release` 8, `done` 12 and `delete_id` 12
come back. An app with more changed areas or subsurfaces sends more. Waking the two processes costs CPU too, and
that part has not been measured alone; step 1 of the plan does.

## Not read, not checked

- Selkies' own latency or CPU: no comparable figure was found in the posts or the docs read.
- That Selkies has no per-window stream rests on a search of its docs and of pixelflux's source for window-capture
  terms. It found window lists and whole-output capture. The rest of the Selkies code wasn't searched.
- Firefox and the content-type hint: only `widget/gtk/nsWaylandDisplay.cpp` was searched, and it isn't there.
- AMD and NVIDIA encoding for our case.
- VA-API VP8 encoding from Alpine's driver build, a render node inside a rootless container under a user that isn't
  root, and reading an app's GPU buffer with `mmap`: all UNVERIFIED until a trial on a real device.
