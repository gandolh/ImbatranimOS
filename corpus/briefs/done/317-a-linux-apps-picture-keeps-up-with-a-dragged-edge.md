# Brief 317: A Linux app's picture keeps up with a dragged edge

**Depends on:** 308 first: it orders the same step. Not beside 203, 206, 221 or 223, which change the same host files.

**Builder:** Opus: the timing of the host's loop, with a bar.

**Before you start:** run `brief-board guide`.

Filed 2026-12-27 from this repo's open todos, which the owner had read and asked to be built: stored data stays as it
is, and nothing a person sees changes without an approved drawing. The code was read again before filing. Line numbers
are from that day.

## Context

When you drag the edge of a Linux app's window, the frame follows the pointer at once and the picture inside follows
later. Brief 214 asked for 100 ms after the pointer stops and measured 118 at the median (85 to 133, 15 samples, on a
busy machine).

Where the time goes, read in the code for this brief:

- The tab sends a size 50 ms after the first change, and one at most every 50 ms (`CONFIGURE_THROTTLE_MS` and `flush`,
  `apps/core/src/modules/linux-windows/LinuxWindowBody.tsx:15` and `:184-202`). Letting go of the edge doesn't hurry
  it.
- The host works in steps of 33 ms (`TICK`, `apps/wayland-host/src/main.rs:39`). A GTK app draws its next picture only
  after the host has answered its last one, which happens in a step or when that picture was acknowledged
  (`fire_idle_callbacks` and `ack`, `apps/wayland-host/src/session.rs:716` and `:665`). The new picture then waits for
  a step of its own.
- With a size every 16 ms and nothing else changed, brief 214 read medians of 116 and 100 ms. So the tab alone isn't
  enough.

## Decisions

All settled. None is open.

- **The last size goes at once.** The tab sends a first change in the next animation frame, then at most one size
  every 33 ms, which is the host's step, and one more right away when the pointer lets go.
- **A window that was sent a new size doesn't wait for the step.** For such a window the host answers the app's last
  picture at once, and sends the first picture in the new size as soon as it is there. One picture for each size, so a
  drag sends no more than about 30 a second, as today.
- **Everything else keeps the 33 ms.** Brief 223 decides about faster steps for the window in front.
- **The bar:** a median of at most 100 ms over 15 samples, taken as brief 214 took them, and a playing 720p clip
  beside the drag loses at most one picture in twenty. The load average is under 2 when a run begins.
- **If the median stays over 100 ms,** keep what helped, and write down which step holds it, read with the host's
  `profile` feature from brief 201. That closes the todo as well.

## Files you OWN

- `apps/wayland-host/src/main.rs`, `apps/wayland-host/src/session.rs`, a test in `apps/wayland-host/tests/`
- `apps/core/src/modules/linux-windows/LinuxWindowBody.tsx`,
  `apps/core/src/modules/linux-windows/LinuxWindowBody.test.tsx`
- `corpus/wiki/ui-desktop-layer.md` (one line)

## Files you must NOT touch

- `apps/wayland-host/src/pixels.rs`, `apps/wayland-host/src/video.rs`, `apps/wayland-host/PROTOCOL.md`: no message
  changes

## What to do

1. Read the number again as things are, with Files and Mousepad snapped side by side and the edge dragged to five
   widths, three times, on a monotonic clock. Write down the time from the last move to the size sent, to the app's
   new picture, to the host's frame, and to the paint.
2. The tab's part, tests first: the first change, a stream of changes, the pointer let go, a window maximised in the
   middle of it. Read the number again.
3. The host's part, with the hand-written client: after a `configure`, the frame callback and the next frame come
   without waiting for the step, and a second picture in the same size waits for it. Read the number again.

## Acceptance

- The outcome has the 15 samples before, after step 2 and after step 3, and the bar is met or the step that holds it
  is named.
- An idle desktop with one Linux window uses no more CPU than before: 0 ms over 20 s.
- Dragged to its five widths, the picture ends at the window's size every time, with no strip of the old one.
- The host's `cargo test --locked` and `npm run check` exit 0. Deploy step: `server`, the owner's.

## Outcome (2026-12-31)

The drag is built and read. **The clip's part of the bar isn't met**, and the step that holds it is named below.

The code of steps 2 and 3 has been on `main` since 2026-12-27 (commit `9404c6fd`), without its readings. This run took
them and changed neither the tab nor the host. It adds the script that takes them,
[`linux-window-drag.mjs`](../../../scripts/bench/workloads/linux-window-drag.mjs).

**The readings.** Files and Mousepad side by side at 1280x800, the edge dragged to the five widths three times and held
still, from the browser's stamp of the last move to the frame that shows the picture in its last size. Native, not in
the container: headless Chromium, the backend, the host and the app shared two CPUs. So they say better or worse, not
whether the 100 ms are met. "Before" is today's code with the commit of 2026-12-27 taken out.

| Build | The 15 samples, ms | Median | Load before | Second pass, in reverse order |
|---|---|---:|---:|---:|
| Before | 100 62 57 57 40 84 107 64 76 96 98 51 69 64 82 | 69 | 0.2 | 59 |
| After step 2, the tab alone | 78 89 111 71 56 71 55 76 75 89 69 86 84 38 73 | 75 | 0.6 | 68 |
| After step 3, the tab and the host | 57 74 57 66 40 70 55 57 43 57 42 59 40 58 59 | 57 | 0.4 | 60 |

- **The gain is in the slow drags.** The second pass has the same median before and after. Over all passes 11 of 30 drags
  took more than 80 ms before, the slowest 107, and none of 60 after, the slowest 76. The medians of all are 65 and 55.
  The load was under 2 before each reading.
- **Both parts stay.** The tab alone gives no clear gain: more sizes only wait for the host's step. The host alone read 61
  and 65 (two more passes), the two together 53 and 55 beside it.
- **An earlier set** of two passes, timed from when the page heard of the move and so up to 16 ms shorter, read 71 and 81
  before, 59 and 69 with the tab alone, 54 and 51 with both.
- **Let go with the last move,** all passes together: a median of 59 before (30 drags, the slowest 100), 73 with the tab
  alone (30, 122), 56 with both (60, 74).
- **Where the time goes** (medians from the last move, in builds that write time stamps):

  | Build | Size sent | The app's picture | The host's frame | On the screen |
  |---|---:|---:|---:|---:|
  | Before | 38 | 43 | 59 | 68 |
  | The tab alone | 30 | 37 | 64 | 78 |
  | Both | 36 | 42 | 45 | 57 |

  The host's wait is gone: from the app's picture to the frame took 24 ms with the tab alone and takes 3 now, nearly all
  of it encoding. What is left is mostly the tab's own 33 ms between two sizes.
- **An app gets about 29 pictures a second during a drag,** where it got 15. That is the 30 this brief allows.

**The clip.** A 720p clip of 30 pictures a second in mpv, at 1920x1080, share of its pictures that never came:

| Build | At rest | Beside the drag |
|---|---:|---:|
| Before | 26 to 29% | 39 to 40% |
| The tab alone | 27 to 28% | 41 to 43% |
| Both | 28 to 29% | 37 to 38% |

- **This brief's change costs the clip nothing,** but the clip loses far more than one in twenty before anything is
  dragged. mpv draws 30.0 pictures a second and 21 leave the host.
- **The step that holds it:** `ensure_frame_clock` (`main.rs`) starts the next 33 ms when a step has ended, not when it
  began. So a step lasts 33 ms and its own work, here 12.9 ms of encoding. One in twenty would need less than 2 ms of
  work, so no machine that encodes 720p in software should meet it.
- **Tried in a scratch build, not built:** counting from the step's start (`ToInstant(host.last_tick + TICK)`) lost 1 to
  5% at rest and 14 to 16% beside the drag, in three readings. A fourth, taken while something else loaded the machine,
  lost 15 and 26%. It costs the host about 40% more pictures to encode, and the dragged picture came later beside the
  clip (medians of 137 to 199 ms, against 119 to 156). This brief leaves every other step as it is, so that is a
  decision for the rendering briefs (201, 221 and 223).

**The other lines of the acceptance.**

- With one Linux window open and idle, the host used 0.000 ms of CPU in 20 s, before and after.
- At every stop the picture's width was the window's, and the screenshots of the stops show no strip of the old one. The
  script stops with an error when the widths differ.
- `cargo test --locked` exits 0 with 194 tests, the 7 of `tests/resize.rs` among them. On the code from before, 4 of
  those 7 fail, and 4 of the tab's. `check:fast`, `format:check`, `check:conventions`, `corpus/lint.sh` and the tests of
  `linux-windows/` were run. The full gate is the controller's.

**Not covered:** an X11 app's window still waits for the step. The host takes the early way only for Wayland windows
(`configure` in `session.rs`).

**The owner's, on the laptop:** the bar itself, and the clip beside the drag. The steps and the two commands are in
[`scripts/bench/README.md`](../../../scripts/bench/README.md), "How soon a Linux app follows a dragged edge". Expect the
clip's line to fail for the reason above; the script also prints what it loses at rest.

Deploy step: `server`, if the image is older than 2026-12-27.
