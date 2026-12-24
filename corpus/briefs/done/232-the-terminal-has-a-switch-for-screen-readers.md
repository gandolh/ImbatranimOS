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

## Outcome (2026-12-24)

The switch is in `lib/screenReader.ts`, in the form of the one beside it, and `Terminal.tsx` follows it.

- **The two switches share one command source.** The walk found this: the desktop registers one source for each group
  (`apps/core/src/manifest.ts:57`), so the second one in the group "Terminal" was dropped without a word, and Start never
  showed the row. `index.ts` now joins the two, each acts on its own row only, and a test holds the add-on to one source.
- **A tab tells its own Terminals by itself,** since the browser's `storage` event reaches the other tabs only.
- Both switches' rows have an empty icon tile in Start, as the first one had before.

**Tried in the running desktop,** in Chromium on a scratch home, with two Terminals and one more in a second tab, `ls` run
in each.

| | xterm's text copies, first tab and second | File names in the accessibility tree |
|---|---|---|
| Off, at the start | 0 and 0 | none, in both tabs |
| Turned on from Start | 2 and 1, with no reload | all three, in both tabs |
| Turned off again | 0 and 0 | none, in both tabs |

A Terminal opened while it was on had its copy from the start. Start found the row by "screen reader", "accessibility",
"terminal" and "voice".

**`seq 1 200000`,** nine runs each, from Enter to the title the shell sets after it, on a busy laptop:

| | Median | Fastest |
|---|---|---|
| Before the change | 3251 ms | 2043 ms |
| After it, switch off | 2295 ms | 1955 ms |
| After it, switch on | 2498 ms | 1802 ms |

The runs differ more among themselves than the three rows do, so the switch costs nothing while it is off, and what it
costs while on is below this noise.

**Nobody listened.** There is no Orca or NVDA on this machine, so how `ls` sounds is not known.

**Checks.** `npm run check` exits 0 with this brief and brief 228 in. The backend's end-to-end suite passed on its second
run (240 tests). On the first, under load, one Marketplace test got a 503 where a service app's server starts
(`marketplace.e2e-spec.ts:384`); it passed three times alone, and no backend file changed. No image was built.

Deploy step: `all`, the owner's.
