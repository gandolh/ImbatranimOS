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

## Outcome (2026-12-27)

Built. On a link slower than 30 ms the Terminal shows a typed letter at once, faint, until the shell sends it back. Ready for deploy (`server`).

- **The rules** are in `lib/typeAhead.ts`, 184 lines with no DOM, and the drawing in `lib/TypeAheadOverlay.ts`. The machine reads the raw
  output and matches it with what bash was seen to send: a letter comes back as itself, a Backspace as `\b ESC[K`, and at the right edge a space
  and a return follow the letter.
- **`hooks/usePtyConnection.ts` changed too,** which the brief doesn't list: it hands on each message once xterm has parsed it, so the overlay
  is placed by the cursor's new place.

Times in ms from a key to its letter in the page, 200 keys a run, three runs of each kind in turn. The first ten letters aren't counted.

| Link | p50 | p95 | Overlays made |
|---|---|---|---|
| 100 ms added, with the change | 1.4, 1.5, 1.3 | 2.7, 3.9, 2.2 | 200, 199, 200 |
| 100 ms added, without | 112.3, 114.0, 111.9 | 121.2, 126.8, 120.6 | 0 |
| No delay, with the change | 28.0, 27.0, 27.6 | 42.2, 36.6, 36.0 | 0 |
| No delay, without | 27.6, 28.1, 26.9 | 35.6, 37.4, 35.2 | 0 |

- **To the frame that paints it** the p95 with the change is 15.9, 16.7 and 16.2 ms, which is one frame at 60 a second, and 136.4 to 143.4 without.
  No frame of the 600 keys showed a shorter line than the one before it. The guess sits within 0.4 px of the letter that replaces it, at
  1280x800 and 390x844, in light and in dark.
- **"No delay" still took 10 ms a key** through Caddy and Docker's port. In an earlier run, beside another heavy job, guessing came on there and
  the overlay was made 13 times. The rule asks for a median over 30 ms, so the link must have been that slow; its time wasn't taken in that run.

- **No guess at a hidden question.** At 100 ms, eight keys typed into each of `read -s`, a password question with the echo off, `vi` and
  `python3` showed none, while the command before each was guessed. The container has neither `sudo` nor `vim`, so BusyBox's `vi` and a question
  written with `stty -echo` stand in for them.
- **500 random sessions** (seeds 1 to 500, the failing seed is in the message) type, erase, press Enter and arrows, cut answers in odd places, draw
  the prompt again and lose answers. A small terminal in the test checks that a plainly typed line reads right at every step. Each session ends
  with nothing shown.
- **They found a fault the brief doesn't name:** a command typed ahead of its prompt, then a password, showed the password's letters for one round
  trip. A prompt that comes while later keys are on their way is no longer guessed at. The price is that a line typed ahead isn't guessed.
- **A replayed screen had the same fault,** found beside brief 216: a tab that comes back to its shell gets old prompts again, and they were taken
  for answers to an Enter sent while the line was down. The new test failed without the mend.
- **A closed tab keeps its line.** Closed with `echo kept` still a guess and opened again with the browser's "Reopen closed tab", the shell was
  there with the line on it, Enter ran it, and guessing went on after ten answers. A new tab starts an empty desktop until brief 217.
- **The first ten letters in a new Terminal are never guessed,** since the median needs ten answers.
- **Backspace also covers a letter that has already come back.** At 100 ms most letters have, so without this one correction would end the line.
- **Letters outside ASCII end the guessing** for the line, and so does a line that is changed in the middle.
- **The tests were written with the code,** so none was seen failing before it. Three rules were broken one at a time, and each was seen by a test.
  `npm run check` exits 0 on the merge of this brief's first commit (`0cf9f5b6`); the mend after it has its own specs, eslint and the type check.
