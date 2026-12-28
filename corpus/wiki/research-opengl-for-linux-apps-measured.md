---
summary: Brief 310's measurement (2026-12-28) of Mesa's software OpenGL for Linux apps, on one CPU and 1 GiB. Two of four bars fail. nixpkgs' Mesa adds 863 MB to a home with one SDL game (LLVM alone is 577), against a bar of 300, and Neverball's first level runs at 9 to 11 pictures a second, against 20. Firefox stays as it is, GTK 4 needs GSK_RENDERER=cairo beside it, and SDLPoP plays the same. Measured, not built.
updated: 2026-12-28
---

# OpenGL for Linux apps in the container: measured

An app from the Linux apps pane finds no OpenGL, so a game that draws through it doesn't open. Brief 310 asked what
Mesa's software OpenGL would cost, and wrote four bars first ([how-we-measure.md](how-we-measure.md), rule 1). It ships
only if all four hold.

**Verdict: measured, not built.** The size and the speed fail, and neither is close.

| Bar | Measured | Holds |
|---|---|---|
| At most 300 MB more in a home with one SDL game | 863 MB | no |
| Neverball's first level at 20 pictures a second or more, at 640x480 | 9 to 11 | no |
| Firefox and GNOME Text Editor use at most 5% more memory and open at most 5% later | yes for Firefox. The editor only with `GSK_RENDERER=cairo` | with that |
| SDLPoP plays at least as many pictures a second as today | 12 with it and without it | yes |

## Method

- **Where.** A container of its own from the dev image, with `--cpus 1 --memory 1g` and no swap: the backend, the Wayland
  host, Xwayland and the apps. The page ran outside it, in headless Chromium at 1280x800. The machine: a Ryzen 7 7735U with
  16 threads, shared with other builds; the load at each run is in the tables.
- **The driver.** `/run/opengl-driver` as a link to nixpkgs' `mesa-26.3.2`, there or not there. Nothing in the
  environment names it.
- **Order.** With and without took turns, two warm-ups and then ten runs of each for Firefox and the editor.
- **Memory** is `Pss` from `smaps_rollup`, added up over the app and its children 9 seconds after its window came.
  **Opening** is from the launch request to the window in the page. **Pictures** are the frames that reached the tab.

## Size

Mesa's closure, less what a home with the game, the base profile and Xwayland already holds: 862,727,542 bytes. The same for
SDLPoP, LTris2 and Neverball. LLVM is 577 MB of it and Mesa 285, of which the Vulkan drivers are 208. A Mesa without Vulkan
would still add about 650 MB. One without LLVM has only the slower `softpipe`, which wasn't measured.

## Neverball

| Run | 1 | 2 | 3 | 4 | 5 | 6 |
|---|---:|---:|---:|---:|---:|---:|
| Pictures a second | 8.9 | 9.6 | 10.9 | 9.4 | 9.3 | 9.6 |
| Load | 18 | 14 | 35 | 8 | 8 | 10 |

Twenty seconds each, on the level "easy", with the pointer tilting the floor.

The game, the host and the backend share the one CPU, and it was full in every run. In the capture of the first run the
game's own counter says 9.

## Firefox and GNOME Text Editor

Medians of ten runs, with the 95th percentile in brackets.

| | Opens in, ms | Memory, MiB | Load |
|---|---:|---:|---:|
| Firefox, without | 1,968 (2,564) | 453.6 (457.8) | 4 to 13 |
| Firefox, with Mesa | 1,980 (3,650) | 452.4 (462.4) | 5 to 11 |
| Editor, without | 755 (1,245) | 57.2 (57.7) | 10 to 16 |
| Editor, with Mesa | 1,509 (2,734) | 203.5 (203.8) | 7 to 17 |
| Editor, without, second round | 1,129 (1,227) | 55.3 (56.2) | 5 to 19 |
| Editor, with Mesa and `GSK_RENDERER=cairo` | 1,108 (1,188) | 55.0 (55.8) | 5 to 16 |

Firefox, open on a blank page, didn't load Mesa. GTK 4 moves to OpenGL by itself as soon as it finds a driver: the editor then takes 3.6
times the memory and twice the time. With `GSK_RENDERER=cairo` it stays as it is today.

## SDLPoP

Pictures a second over 20 seconds of running left and right in the first level, with the share of the one CPU that the whole
container took. Each run had a backend and an Xwayland of its own.

| | Run 1 | Run 2 | Run 3 |
|---|---:|---:|---:|
| Without | 12.1 (13%, load 15) | 13 (13%, load 14) | 12.1 (11%, load 13) |
| With Mesa | 12.1 (17%, load 13) | 12.1 (16%, load 15) | 12.1 (18%, load 11) |

The game draws 12 pictures a second by its own clock. With Mesa it draws through OpenGL on X11, takes 101 MiB instead of 20, and
needs a little more of the CPU.

## What a later try has to know

- **Xwayland takes its OpenGL when it starts.** One that started without the driver tells every app "GLX is not supported" until it
  ends, and Neverball then opens no window. A profile that comes with the first game has to come before Xwayland, or Xwayland has
  to start again.
- **Neverball and SDLPoP chose X11 with Mesa there,** not Wayland. In brief 205 SDLPoP had opened on Wayland, with Mesa named in
  its environment.
- **Another way to the size** is a Mesa built for this alone, or the graphics chip
  ([brief 204](../briefs/todo/204-a-trial-of-video-encoding-on-the-graphics-chip.md)), which would bring its own driver.
