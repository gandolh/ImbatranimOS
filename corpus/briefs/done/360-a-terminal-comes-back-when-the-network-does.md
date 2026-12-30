# Brief 360: A Terminal comes back when the network does

**Depends on:** none

**Builder:** Sonnet: one timer and two events in one hook, with tests.

**Before you start:** run `brief-board guide`.

Filed 2026-12-29 from the open todos of this project, after each was read again in the code. Line numbers are from
that day.

## Context

A Terminal that loses its connection tries again for about 23 seconds and then waits for a press on Reconnect. The
network may be back a minute later, and the shell is still there, but the person has to press. The Terminal should
keep trying, as the windows of Linux apps do.

From the todo `a-terminal-stops-trying-after-23-seconds-offline`. Read in the code, and seen in the walk of brief 328.

`onclose` in `apps/add-ons/repl-interpreter/src/hooks/usePtyConnection.ts:153-166` counts to `MAX_RETRIES` (5,
`apps/add-ons/repl-interpreter/src/lib/closeReason.ts:91`) and then stops for good. The desktop does it differently
elsewhere: the link of the Linux windows never gives up and waits 30 seconds at most
(`apps/core/src/modules/linux-windows/connection.ts:383-399`), and the settings are read again as soon as the browser
is online (`apps/core/src/modules/auth/AuthGate.tsx:87`).

## Decisions

All settled. None is open.

- **After the first five tries the Terminal goes on every 30 seconds,** the longest wait of the Linux windows. A
  server that was away doesn't make the browser "online" again, so the event alone isn't enough.
- **It tries at once when the browser says `online` and when the tab is shown again.** Both also end a wait that is
  running, in the first five tries too.
- **What a person sees stays as it is.** After the first 23 seconds the bar has today's sentence and the Reconnect
  button. The later tries are quiet: no line in the Terminal, no change in the bar, until one of them has a
  connection. Then the bar goes and the shell's screen is back, as after a press.
- **"Giving up after 5 attempts." goes,** because it would no longer be true. The rest of the sentence stays. No new
  word and no new button.
- **Nothing tries by itself where nothing does today:** after an ended sign-in (`CLOSE_SESSION_REVOKED`), "Shell
  exited.", a shell that could not be started, and an ordinary close. That is the rule of brief 329. When a quiet try
  fails and `/me` answers 401 or 403, the bar says today's sentence for it, and the tries end there too.
- **Never two sockets.** A try that is under way is left alone, whatever event comes.
- **A shell that another tab has meanwhile** is answered as in the first five tries today: the Terminal says so and
  starts a new one.
- **Reconnect works as before** and starts the first five tries again.
- **Stored data isn't touched.**

## Files you OWN

- `apps/add-ons/repl-interpreter/src/hooks/usePtyConnection.ts`,
  `apps/add-ons/repl-interpreter/src/hooks/usePtyConnection.test.tsx`
- `apps/add-ons/repl-interpreter/src/lib/closeReason.ts` (the 30 seconds)
- `corpus/wiki/decisions-terminal.md`: the rule, beside the one about Reconnect

## Files you must NOT touch

- `apps/add-ons/repl-interpreter/src/Terminal.tsx`, `apps/add-ons/repl-interpreter/src/hooks/endClosedShells.ts`,
  `apps/backend/`, `apps/core/`, `packages/ui/`

## What to do

1. Read the skill `verify-terminal-sessions`. Its model has a tab that may ask for its shell at any moment (`Ask` in
   `Shells.tla`), and it covers three files of the server. None of them changes here, so the model and its record stay
   as they are. If a file of the server turns out to need a change, stop and say so.
2. Write the tests with the stand-in socket of `usePtyConnection.test.tsx` and see them fail. After five failed tries:
   - 30 seconds later there is a sixth socket, with the same token, and it goes on every 30 seconds
   - `online` makes one at once, and so does a tab that is shown again
   - while they fail, the status and the lines written to the terminal don't change
   - when one opens, the status is open and what was typed meanwhile goes out once
   - two events in a row make one socket
   - after an ended sign-in, "pty-exit", 1000, 1011 or a 401 from `/me`, none of the three makes a socket
   - after the window has gone, none does either
3. The timer and the two events in the hook. A quiet try doesn't set the status before its socket is open.

## Acceptance

- The tests of step 2 pass, and `apps/add-ons/repl-interpreter/src/Terminal.reconnect.test.tsx` and
  `apps/add-ons/repl-interpreter/src/Terminal.test.tsx` pass unchanged.
- In the dev container a Terminal runs `sleep 600` after a line of output. The browser is offline for a minute: the
  bar has Reconnect. It is online again: without a press the line and the running command are back.
- The same with the backend stopped for a minute and the browser online: the shell is asked for again within 30
  seconds of the backend's return, without a press.
- `node vendor/house-style/bin/check-models.mjs` is clean without a `sync`.
- `npm run check` exits 0. Deploy step: `server`, the owner's.

## Outcome (2026-12-30)

- Built as written, in `usePtyConnection.ts`, with `LATER_RETRY_DELAY` in `closeReason.ts`. A socket that the hook
  gave up (Reconnect over a try under way, or `/me` saying that nobody is signed in) is no longer heard when it closes,
  so it can't start a second socket.
- Walked at 1280x800 in Chrome, on the built desktop and backend run natively as an ordinary user, with every
  connection going through a proxy of the walk that could cut them. With `sleep 600` running, the browser was offline
  for over a minute: the bar had Reconnect, two more sockets were tried, and no line or bar text changed. Online again,
  the line and the command were back after 53 ms without a press. Then the backend was stopped for a minute with the
  browser online: two more quiet tries, and the next one came 29 s after the backend answered again. That was a new
  shell, which answered.
- Not checked here: the image and the dev container, and a phone. After the `server` deploy, run the second and third
  points of Acceptance once.
- `check-models.mjs` is clean without a `sync`: no file of the server changed.
- Checks run: the tests of `apps/add-ons/repl-interpreter` (the reconnect and Terminal tests unchanged),
  `npm run check:fast`, Prettier on the changed files, `npm run check:conventions` and `corpus/lint.sh`. The full gate
  was the controller's.
- Deploy step: `server`, the owner's.
