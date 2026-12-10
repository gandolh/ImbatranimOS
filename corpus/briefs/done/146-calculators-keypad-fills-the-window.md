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

## Outcome (2026-12-10, 1.564.0, ready for deploy)

Under 600 px (`max-[600px]:`, where Calculator opens maximised) the display is `flex-none`, keeping the height its
value needs, and each block of key rows grows by one share per row it holds (`src/components/phoneFill.ts`): Basic's
grid, Sci's DEG row, function rows and pad rows, Prog's A-F row and its six-row grid. A row never shrinks below its
keys' own height (the kit's 44 px on a touch-only screen; Sci's `h-6`/`h-7` keys keep that as `min-h`), and on a phone
the keys centre their labels, which a tall key needs. The decision said the keys share the height "in every mode":
Conv has no keypad (two fields and a swap), so it is unchanged. Wider screens keep today's layout, which is how "at
1280 the window looks as it did" holds: applying the rule at every width would have shrunk the 340x560 window's
299 px display to 44 and stretched its keys.

The new `apps/core/e2e/calculator.spec.ts` (phone-390 and phone-360: Basic, Sci and Prog digits taller than 44 px and
the keypad within 10 px of the window's foot; desktop-1280: digits 32 px or less) failed on both phones with the fill
classes emptied, then passed. Walked in a cloud session (backend and Vite on the host): digit keys at 390x844 went from
44 px under a 396 px display to 114 (Basic), 72 (Sci) and 83 (Prog); at 360x640 to 74, 50 and 54; at 1280x800 they
stay 28 px under the 299 px display, as before. Checked in Apricot dark, Apricot light and Classic dark. Shots:
`/tmp/claude-0/s/062583162090/scratchpad/shots/146/before/` and `.../146/after/` (`calc-<mode>__<viewport>__<look>.png`).
brief-board was not updated: it is not installed in this session. Owner step: `node cli.ts imbatranim-os server` from
vps-deploy.
