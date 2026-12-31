# Brief 373: A step of the frame clock lasts 33 ms, not 33 and its own work

**Depends on:** 201, for its workloads and its native runs, and 374, which makes a step's work shorter. Before 202, 203 and 223, whose
numbers it moves.

**Builder:** Opus: the pace of every Linux window, on computers of any speed.

**Before you start:** run `brief-board guide`.

Filed 2026-12-31 from what [brief 317](../done/317-a-linux-apps-picture-keeps-up-with-a-dragged-edge.md) found, after the owner
asked for the performance briefs to be done for any computer. Calls marked (planner) are Claude's.

## Context

The Wayland host draws a changing window once every 33 ms (`TICK`, `apps/wayland-host/src/main.rs`). `ensure_frame_clock`
asks for the next step with `TimeoutAction::ToDuration(TICK)` when a step has ended. So a step lasts 33 ms and its own work.
With 12.9 ms of encoding a clip of 30 pictures a second gets 21, and loses 26 to 29 in a hundred with nothing else going on.
The slower the computer, the more it loses.

Brief 317 tried `TimeoutAction::ToInstant(host.last_tick + TICK)` in a scratch build: 1 to 5 in a hundred lost, about 40%
more pictures to encode, and a dragged edge that came later beside the clip (137 to 199 ms, against 119 to 156).

On a slow computer the simple form has a trap. When a step's work takes longer than 33 ms, the next one is due at once, and
the host draws without a pause. The app, the backend and the keys then wait for it.

## Decisions

All settled. None is open.

- **A step is counted from its start.** `TICK` stays 33 ms: this brief makes the pace what it says, not faster.
- **The host always leaves room** (planner). After a step it rests for a share of the time that step took, also when the next
  one is overdue. The share is one number in the code, chosen by what the three caps show, and it is a share, never a time in
  milliseconds: that is what makes it right for a fast computer and a slow one alike.
- **The bar, written before measuring.** Before and after take turns, at half a CPU, one and two:
  1. The clip at rest loses at most 5 in a hundred at one CPU and at two, or at most a third of what it lost before where the
     step's work alone is over 25 ms. At half a CPU it loses no more than before.
  2. Typing beside the clip: key to frame at p95 no later than before by more than 5% or 3 ms, whichever is more, at each cap.
  3. The host's CPU for one frame rises by no more than 5%.
  4. Typing alone and both wheel scrolls: no number worse by more than 5%.
- **If only the half CPU fails,** a larger rest is tried before the change is given up. If the bar can't be met at all, the
  brief closes as "measured, not built".

## Files you OWN

- `apps/wayland-host/src/main.rs` and its tests
- `corpus/wiki/research-rendering-measured.md`, `corpus/log.md`

## Files you must NOT touch

- The encoders, the protocol, the sound's clock (`SOUND_TICK`), the backend and the tab

## What to do

1. Measure the build as it is, with 201's tools: the clip, typing beside it, typing alone, both scrolls.
2. Put the choice of the next step in a function of its own that takes the step's start, its end and `TICK`, and test it:
   a short step, one just under 33 ms, one over it, a clock that jumps, and many overdue steps in a row.
3. Measure again, taking turns with the build before.
4. Look at the drag of brief 317 too (`linux-window-drag.mjs`), alone and beside the clip, and write down what it costs.

## Acceptance

- The bar is met with both sets of numbers on the page, or the change is left out and the numbers say why.
- With no window open, and with one that doesn't change, the host uses no CPU: 0 ms over 20 s.
- The host's `cargo test --locked` and `npm run check` exit 0. Deploy step: `server`, the owner's.
