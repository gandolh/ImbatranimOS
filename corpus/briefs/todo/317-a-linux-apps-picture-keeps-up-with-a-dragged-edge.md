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
