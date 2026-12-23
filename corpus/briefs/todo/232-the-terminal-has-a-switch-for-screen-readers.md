# Brief 232: The Terminal has a switch for screen readers

**Depends on:** none.

**Builder:** Sonnet: one switch, made like the one beside it.

**Before you start:** run `brief-board guide`.

Filed 2026-12-23 from the owner's answer of that day: yes, a switch, off at first. Line numbers are from that day.

## Context

The Terminal draws its text as a picture, so a screen reader finds nothing to read. xterm.js 6.0.0 has a mode for it
(`screenReaderMode`), which keeps the visible lines as text beside the picture and reads new output aloud. The Terminal
makes its xterm without it (`apps/add-ons/repl-interpreter/src/Terminal.tsx:108-128`).

The Terminal has no settings page. Its one other switch, "Notify when a long command finishes: on", is found in Start's
search (`apps/add-ons/repl-interpreter/src/lib/commandNotify.ts:54-75`, registered in `index.ts`).

## Decisions

All settled. None is open.

- **A second switch in the same place,** "Screen reader support in the Terminal: off", with "Turn it on" and "Turn it off"
  under it. Start finds it by "screen reader", "accessibility", "terminal" and "voice".
- **Off at first.** With it on, xterm keeps every visible line a second time, and that costs speed on a large output.
- **It works at once** in every open Terminal, also in other tabs (the browser's `storage` event), and in new ones. xterm
  takes this option while it runs.
- **It is kept in this browser,** under `imbatranim:terminal:screen-reader`, as the other switch is. The need for it goes
  with the computer you sit at.

## Files you OWN

- `apps/add-ons/repl-interpreter/src/lib/screenReader.ts` (new) with its test, `index.ts`
- `apps/add-ons/repl-interpreter/src/Terminal.tsx`: the option, and a listener for its change
- `corpus/wiki/decisions-terminal.md`

## Files you must NOT touch

- `commandNotify.ts`, `apps/core/`, `apps/backend/`

## What to do

1. The switch with its test, in the form of `commandNotify.test.ts`.
2. The option when a Terminal is made, and when the switch changes. The listeners go with the window.

## Acceptance

- In Chromium, with the switch on, run `ls` and read the page's accessibility tree
  (`Accessibility.getFullAXTree`): the names of the files are in it. With it off they aren't.
- Two Terminals are open and one more in a second tab: turning it on reaches all three, with no reload.
- `seq 1 200000` with the switch off takes as long as before the change. Write both times down.
- If a screen reader is at hand (Orca or NVDA), one note on how `ls` sounds. If not, the outcome note says that nobody
  listened.
- `npm run check` exits 0. Deploy step: `all`, the owner's.
