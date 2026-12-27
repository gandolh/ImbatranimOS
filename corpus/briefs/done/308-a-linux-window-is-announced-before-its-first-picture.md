# Brief 308: A Linux window is announced before its first picture

**Depends on:** none. Not beside 203, 206, 221 or 223, which change the same host files.

**Builder:** Opus: the order of messages in the host's loop.

**Before you start:** run `brief-board guide`.

Filed 2026-12-27 from this repo's open todos, which the owner had read and asked to be built: stored data stays as it
is, and nothing a person sees changes without an approved drawing. The code was read again before filing. Line numbers
are from that day.

## Context

A Linux app's window can come up empty and stay so until the app draws again. It happens when the window's first
picture leaves the host before the message that announces the window. Nobody has seen it: it needs two things to fall
due in the same moment.

Read in the code by the builder of brief 216, and again for this brief. Not run.

- `Host::tick` puts frames into the host's output (`apps/wayland-host/src/main.rs:434-448`). The waiting messages go
  there only afterwards, in `after_dispatch` (`apps/wayland-host/src/main.rs:450-465`).
- One round of the event loop handles the sockets first and then the timers that have run out. A window that opens in
  that round, or a `resync` after a reload (`apps/wayland-host/src/session.rs:783`), has its message in the outbox
  when the tick writes the picture.
- The tab drops a picture for a window it doesn't know (`apps/core/src/modules/linux-windows/connection.ts:541`). The
  backend has acknowledged it, so the host doesn't send it again.
- `apps/wayland-host/PROTOCOL.md:260-263` promises the order for a window whose scale changes, and the same path
  breaks it.
- So it reaches a second window that opens while another one plays, not only a desktop that comes back.

## Decisions

All settled. None is open.

- **`tick` moves every session's outbox into the output before it adds a frame.** One helper does it, and
  `after_dispatch` calls the same one, so there is one order: messages, then frames.
- **The outbox's own order doesn't change.** Sound packets stay where they are.
- **`PROTOCOL.md` says it for every message:** a frame never comes before a message that was due ahead of it.
- **A test that forces the coincidence comes first.** If you can't make the order go wrong on today's code, stop,
  write why it can't happen, and change nothing.

## Files you OWN

- `apps/wayland-host/src/main.rs`, a new test file in `apps/wayland-host/tests/`,
  `apps/wayland-host/tests/common/mod.rs`
- `apps/wayland-host/PROTOCOL.md` (one sentence)

## Files you must NOT touch

- `apps/core/`, `apps/backend/`, `apps/wayland-host/src/session.rs`

## What to do

1. The test, with the hand-written client: a first window keeps drawing, so the frame clock runs. Stop the host's
   process with `SIGSTOP`, let the client open and draw a second window, wait longer than one step (33 ms), and send
   `SIGCONT`. The socket and the timer are then due in the same round. Read the control socket's messages of both
   kinds in order (`Control::next_of` drops frames today, so the helper needs a reader that keeps them). No frame of a
   window stands before its `toplevel_created`.
2. The same with a `resync` in place of the second window: no frame between the `resync` and the window's
   announcement.
3. See both fail on today's code, more than once in ten runs, then make the change.

## Acceptance

- Both tests fail on the code from before and pass 50 times in a row after it. The report has both counts.
- The end-to-end tests that are there today pass unchanged.
- The host's `cargo test --locked` and `npm run check` exit 0. Deploy step: `server`, the owner's.

## Outcome (2026-12-27)

Built as decided. Ready for deploy (`server`).

- **The order could go wrong,** and did every time it was forced. Two end-to-end tests stop the host's process while its frame clock waits, let a
  second window open (or a `resync` arrive), and let it go on. On the code from before, both failed 10 times in 10: the picture of the second window
  came first. After the change both passed 50 times in a row.
- **`queue_messages` in `main.rs`** moves what every session has to say into the output. A step calls it before it adds a frame, and the end of each
  round calls it as before. It takes the text field's state and the pointer's shape along, which were put together only at the end of a round. So a
  frame passes no message at all, and the outbox keeps its own order. Sound packets stay where they were.
- **The tests can't pass by luck.** When the machine is so busy that the step ran before the host was stopped, the test sees its picture and
  tries again.
- **The tests' own client** (`tests/common/mod.rs`) can stop the host, draw a picture of any size, and read both kinds of messages in order.
- **`cargo test --locked`** exits 0, the tests from before unchanged. The app's screens weren't walked for this: nobody has seen the fault there.
