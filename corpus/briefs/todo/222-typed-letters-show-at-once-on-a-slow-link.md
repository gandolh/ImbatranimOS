# Brief 222: Typed letters show at once on a slow link

**Depends on:** nothing.

**Builder:** Opus: a guess on the screen that must never leave a wrong letter behind.

**Before you start:** run `brief-board guide`.

Filed 2026-12-23 from [the weight and reach research](../../wiki/research-weight-and-reach.md). Calls marked (planner)
are Claude's. Line numbers are from that day.

## Context

A letter typed in the Terminal shows after the shell has sent it back, so on a phone's connection every letter is a
round trip late. Mosh shows the letter at once and corrects it when the answer comes: on a 3G link the median wait
fell from 503 ms to nearly nothing ([mosh.org](https://mosh.org/)). VS Code does the same above 30 ms, still as a
preview and off by default ([its page](https://code.visualstudio.com/docs/terminal/advanced)).

Our Terminal knows something they had to guess: where a command is being typed. The image's bash marks the prompt with
OSC 133, and the Terminal keeps the phase and the place where the input starts (`Terminal.tsx:170`, `inputStartRef`).

## Decisions

All settled. None is open.

- **Only at the shell's prompt** (planner): between mark B and mark C, on the normal screen. Not in vim, `less`, an
  ssh session, or a password question. Those don't have the marks.
- **Only plain letters at the end of the line, and Backspace over letters that were predicted.** Any other key ends
  the guessing for that line: arrows, Tab, Ctrl, a paste, history.
- **On by itself above 30 ms,** measured as the median of the last ten keys and their echoes, and off again under 20.
  No setting (planner).
- **Drawn over the terminal and never into it.** An overlay at the cursor, in the same font, at 60% strength. xterm's
  own buffer holds only what the shell sent, so a wrong guess is removed by removing the overlay.
- **The answer decides.** When the echo matches, that letter's overlay goes. When anything else arrives, all of it
  goes and guessing stops until the next prompt. A letter without an answer for 2 s goes too.
- **Written here,** about 200 lines (planner). VS Code's is 2,136 lines and leans on xterm's private parts, for cases
  we leave out.

## Files you OWN

- `apps/add-ons/repl-interpreter/src/lib/typeAhead.ts` (new, no DOM) and `TypeAheadOverlay.ts`, with tests
- `Terminal.tsx`: the wiring only
- `corpus/wiki/decisions-terminal.md`, `corpus/log.md`

## Files you must NOT touch

- The backend, the bash files in `infrastructure/bash/`, the Terminal's settings pane

## What to do

1. The rules as a pure state machine: keys and output in, letters to show out. Tests first, with 500 random sequences
   of typing, erasing, answers split in odd places and a prompt that redraws. The end state is always "nothing shown".
2. The overlay, then a 100 ms delay between browser and backend with a small relay (or 221's, if it is there).

## Acceptance

- With 100 ms added, a letter shows within 16 ms of its key at p95. Without the change it is over 100.
- With no delay the overlay is never created, and the Terminal's typing numbers don't move.
- `read -s`, `sudo`'s question, vim and `python3` never show a guess.
- `npm run check` exits 0. Deploy step: `server`, the owner's.
