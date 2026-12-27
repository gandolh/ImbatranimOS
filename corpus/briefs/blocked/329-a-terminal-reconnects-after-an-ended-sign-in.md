# Brief 329: A Terminal has a Reconnect button after an ended sign-in

**Blocked by:** the owner's yes to its drawing on the design board

**Depends on:** none. Not beside 328, which changes the same hook.

**Builder:** Sonnet: one condition that goes, one sentence, two tests.

**Before you start:** run `brief-board guide`.

Filed 2026-12-27 from this repo's open todos, which the owner had read and asked to be built: stored data stays as it
is, and nothing a person sees changes without an approved drawing. The code was read again before filing. Line numbers
are from that day.

## Context

When a sign-in ends, an open Terminal says "Session ended. Sign in again, then reload the page to come back to this
shell." The shell waits on the server, so a button could bring it back without the reload. The Terminal has that
button after a lost connection already.

The sentence and the rule are in `apps/add-ons/repl-interpreter/src/lib/closeReason.ts:15-23`: `allowManualRetry` is
false for this close and true for every other one. The button is drawn when it is true
(`apps/add-ons/repl-interpreter/src/Terminal.tsx:638`). Two tests hold the rule on purpose
(`apps/add-ons/repl-interpreter/src/lib/terminal.test.ts:22` and line 257 of the same file), from a time when the
shell ended with the sign-in. Since brief 216 it doesn't. Read in the code, not run.

## To draw first

- **The Terminal's status bar after an ended sign-in,** with the Reconnect button that it has after a lost connection,
  in the same place and size.
- **The sentence:** "Session ended. Sign in again, then press Reconnect to come back to this shell." It stands in the
  bar and as a faint line in the Terminal, as today.
- **At 390 px** the bar cuts today's sentence off. The drawing shows it on two lines beside the button.
- At 1280x800 and 390x844, light and dark.

## Decisions

All settled. None is open.

- **The button asks for the same shell again,** by the token that the window keeps. If the shell has ended meanwhile,
  a new one starts and says so, as after any long absence.
- **Pressed before the new sign-in, it says what it says today** for a connection that is refused: "Signed out. Sign
  in again from the desktop." The button stays.
- **Nothing connects by itself.** The rule that a page never retries alone on an ended sign-in stays, because each try
  is refused until somebody signs in.
- **`allowManualRetry` goes.** With this change it is true for every close, so the field and `canRetry` say nothing
  any more.
- **The server doesn't change.** It lets the shell go to any valid sign-in already.
- **Stored data isn't touched.**

## Files you OWN

- `apps/add-ons/repl-interpreter/src/lib/closeReason.ts`, `apps/add-ons/repl-interpreter/src/lib/terminal.test.ts`,
  `apps/add-ons/repl-interpreter/src/hooks/usePtyConnection.ts` with its test,
  `apps/add-ons/repl-interpreter/src/Terminal.tsx` (the status bar)

## Files you must NOT touch

- `apps/backend/`, `packages/ui/`, `apps/core/`

## What to do

1. The two tests say the new rule: no close retries alone after an ended sign-in, and every close that ends has the
   button.
2. The sentence, the bar as drawn, and the field that goes.

## Acceptance

- In the dev container: a Terminal runs `sleep 600` in the foreground after a line of output. The sign-in is ended
  from another browser. The bar has the sentence and the button. A press says "Signed out". After a new sign-in in the
  same page a press brings back the line of output and the running command. Captures beside the drawing at both sizes.
- `apps/add-ons/repl-interpreter/src/Terminal.test.tsx` passes unchanged.
- `npm run check` exits 0.
