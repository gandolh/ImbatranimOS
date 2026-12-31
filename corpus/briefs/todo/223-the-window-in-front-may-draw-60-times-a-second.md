# Brief 223: The window in front may draw 60 times a second

**Depends on:** 201, 203, 221, 373 and 374. The last of the rendering work: it spends what they save.

**Builder:** Opus: more frames on one CPU core, without making anything else late.

**Before you start:** run `brief-board guide`.

**Where it is measured (owner, 2026-12-31):** in the cloud workspace, natively, for any computer and not for one laptop: rule 8
of [how-we-measure.md](../../wiki/how-we-measure.md). It adds the half CPU to this brief's caps, and it stands where the text
below says "the dev container" or "a laptop".

Filed 2026-12-23 from [the weight and reach research](../../wiki/research-weight-and-reach.md). Calls marked (planner)
are Claude's.

## Context

The host draws a Linux window at most once every 33 ms (`TICK`, `apps/wayland-host/src/main.rs`), so scrolling in
Firefox and anything that moves tops out at 30 frames a second. The first frame after a pause goes at once, so typing
doesn't wait for it.

The owner also wants light games to stay possible: "keep in mind that we should be able to run low spec games". No
game or emulator is asked for now. A game that draws in software is the honest test of whether the desktop is ready
for one.

## Decisions

All settled. None is open.

- **Only the focused window, only while it changes, and only when the link keeps up:** 221's acks within one tick of
  the smallest round trip. Everything else stays at 33 ms.
- **It gives way by itself** (planner). When preparing a frame takes more than 8 ms at the median of the last 30, or
  the host uses over 60% of a core for 2 s, that window goes back to 33 ms for 10 s.
- **Not on a phone or a battery** (planner): the tab asks for the faster tick, and doesn't when its screen is small or
  the browser says it saves data.
- **The bar, written before measuring:** scrolling Firefox reaches 50 frames a second at the median, with the host's
  CPU at most 1.7 times what it was, and foot typed beside it no later than before by more than 3 ms at p95. Below
  that it isn't shipped.
- **The game to try** (planner): Chocolate Doom with the free Freedoom data, both from Nix, at 640x400. It draws in
  software and runs at 35 frames a second. Held keys, sound and speed are what is looked at. What doesn't work is
  written down as findings, not fixed here.
- **No graphics chip.** That is 204's question.

## Files you OWN

- `apps/wayland-host/src/main.rs`, `session.rs`, `PROTOCOL.md` and their tests
- `connection.ts` (asking for the tick), `scripts/bench/workloads/` (one new workload)
- A results page in `corpus/wiki/`, `corpus/log.md`

## Files you must NOT touch

- The encoders, the backend beyond passing the one message on

## What to do

1. Measure Firefox's scroll and foot beside it, with 201's tools, as they are.
2. Build it, and measure again.
3. Play the game for ten minutes, on a laptop and through 100 ms of delay. Write down what a player would notice.

## Acceptance

- The bar above, met or the change left out, with the numbers either way.
- An idle desktop with a focused Linux window uses no more CPU than before.
- The findings page says plainly what kinds of light games work today and what stops the others.
- `npm run check` exits 0. Deploy step: `server`, the owner's.
