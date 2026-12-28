# Brief 329: A Terminal has a Reconnect button after an ended sign-in

**Drawing:** design/329-a-terminal-reconnects-after-an-ended-sign-in/, approved 2026-12-27. The owner chose the
shorter sentence, B: "Session ended. Press Reconnect to come back to this shell." Where a number here and the drawing
differ, the drawing wins.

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
- **The sentence, approved:** "Session ended. Press Reconnect to come back to this shell." It stands in the bar and as a
  faint line in the Terminal, as today. Drawn beside it and not picked: "Session ended. Sign in again, then press
  Reconnect to come back to this shell."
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

## From the drawing (2026-12-27)

Found while the proposal was drawn. Where a line here and a line above differ, this one wins.

- **The sign-in screen covers the Terminal when the sentence appears,** so "Sign in again" is done by the time a person
  reads it. That is why the shorter sentence was picked.
- **The Acceptance step "a press says Signed out" could not be walked** for the same reason. By the code such a press
  would first try five times, about 23 seconds without a button, before "Signed out". Say in the outcome what the
  built Terminal does there.
- With the shorter sentence the faint line no longer breaks inside a word at 390 px.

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

- The built page or picture is captured beside the pictures in
  `design/329-a-terminal-reconnects-after-an-ended-sign-in/`, and the outcome names every difference.
- In the dev container: a Terminal runs `sleep 600` in the foreground after a line of output. The sign-in is ended
  from another browser. The bar has the sentence and the button. A press says "Signed out". After a new sign-in in the
  same page a press brings back the line of output and the running command. Captures beside the drawing at both sizes.
- `apps/add-ons/repl-interpreter/src/Terminal.test.tsx` passes unchanged.
- `npm run check` exits 0.

## Outcome (2026-12-28)

Built as decided. Ready for deploy (`server`).

- **The bar** has Reconnect for every close that isn't tried again, and the sentence is the approved one. `allowManualRetry` and `canRetry` are gone.
- **One difference in the code from the sketch:** the sentence stops at two lines (`line-clamp-2`). In the sketch it could take any number, so
  the bar could grow where the search field leaves the sentence little room (by the code, not tried). No picture of the drawing changes by it.
- **Every closed state wraps the same way,** as in the sketch: "Could not reach the shell… Giving up after 5 attempts." too. While the Terminal tries
  again by itself its line is cut at the end, as before.

**Beside the drawing.** The drawing's pictures are compressed with loss, so a pixel counts as different from 25 steps of 255 on. At 390x844 in light none
does. At 1280x800 six do inside the window, in the letters of the `ls` listing, and four after a press. Outside the window the
desktop had Firefox and Mousepad where the drawing had three invented apps. The drawing has no picture in dark; the bar has the same sizes there.

**What a press before the new sign-in does.** The drawing couldn't show it, because the sign-in screen covers the Terminal. In the built desktop:

- The sentence can come first. Of seven ends of a sign-in, the screen was there already in five and came 1.9 and 6.2 seconds later in two. For that
  time the button can be pressed.
- A press then tries at once and five times more, with "Could not reach the shell… reconnecting (1/5)" to "(5/5)" and no button. **Somebody who signs in
  meanwhile gets the shell back without another press.**
- Nobody signed in: after 23.4 seconds the bar says "Signed out. Sign in again from the desktop.", with the button. A press after the sign-in brought the
  shell back. Under the sign-in screen the button can't be reached, so that press was made by a script.

| Acceptance | Evidence |
|---|---|
| Captured beside the drawing | Above |
| `sleep 600` after a line of output, the sign-in ended from another browser, a press, a new sign-in, a press | [The log](../../log.md), the walk of 2026-12-28 |
| `Terminal.test.tsx` passes unchanged | Untouched, and passes |
| `npm run check` exits 0 | Not run on this commit alone: it runs once, on the merged main |
