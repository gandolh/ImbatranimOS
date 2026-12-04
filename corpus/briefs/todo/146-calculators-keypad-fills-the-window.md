# Brief 146: Calculator's keypad fills the window

**Depends on:** brief 142 (the memory row and mode tabs' touch sizes).
**Before you start:** run `brief-board guide` ([CLAUDE.md](../../CLAUDE.md)).
**Builder:** Sonnet: one add-on's keypad layout.

Filed 2026-12-04 by brief 129's walk,
[research-phone-and-small-screens.md](../../wiki/research-phone-and-small-screens.md), fix A2 (rank 15 of 18). Shots
named `shots/…` are part 2's, in the scratch folder that page names; `os129-walk/shots/…` are part 1's. Neither is in
the repo, so take fresh ones.

## Context

On a phone Calculator opens maximised and its keys keep their 32 px height under a display that takes 500 px of
empty space (`apps/add-ons/calculator/src/BasicPad.tsx` and the other pads). Android's calculator gives the keys the
height instead.

Shot: `shots/phone-390-dark/app-calculator.png`.

## Decisions

None of them is open.

- **The keys share the height left under the display,** in every mode, with a 44 px minimum on a touch-only screen
  and today's 32 px minimum otherwise; the display keeps the height its value needs.

## Files you OWN

- `apps/add-ons/calculator/src/` (`BasicPad.tsx`, `ScientificPad.tsx`, `ProgrammerPad.tsx`, `ConverterPad.tsx`,
  `Calculator.tsx`) and their tests.
- Corpus: [status.md](../../wiki/status.md), [log.md](../../log.md).

## Files you must NOT touch

- The calculator's engine.
- `vendor/house-style/`, and any surface another brief from 129's list owns.

## Steps

1. A test: in a 390x788 window the basic keys are taller than 44 px.
2. Build it for each mode.
3. Walk each mode at 390x844, 360x640 and 1280x800.

## Acceptance

- [ ] At 390 and 360 the keypad reaches the window's foot in every mode, and at 1280 the window looks as it did.
- [ ] Before and after shots at 1280x800 in Apricot light and 390x844 in Apricot dark of Calculator's basic mode, read,
      in a scratch folder outside the repo; the outcome note names their paths.
- [ ] The tests for the changed code pass; `npm run check` exits 0; `bash corpus/lint.sh` passes.

## Owner steps

- `node cli.ts imbatranim-os server` from vps-deploy.

## Owner decisions

- Asked 2026-12-02 (owner): "take a look on responsiveness of the layout so that it can be used on mobile or small
  devices too". The fix is the controller's call from brief 129's walk.
