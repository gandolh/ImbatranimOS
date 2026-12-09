# Brief 139: Sticky notes stay reachable on a small screen, and their controls take a finger

**Depends on:** none.
**Before you start:** run `brief-board guide` ([CLAUDE.md](../../CLAUDE.md)).
**Builder:** Sonnet: a clamp at draw time and touch sizes in one add-on.

Filed 2026-12-04 by brief 129's walk,
[research-phone-and-small-screens.md](../../wiki/research-phone-and-small-screens.md), fix S8 and Sticky Notes' list
(rank 8 of 18). Shots named `shots/…` are part 2's, in the scratch folder that page names; `os129-walk/shots/…` are part
1's. Neither is in the repo, so take fresh ones.

## Context

Part 1: a note placed at x 900 on a laptop is drawn there at every width, so at 1024 and below its text and all
three buttons are off the screen (1024x600 shows its left 124 px); only the Sticky Notes window can take it off the
desktop. Rule 48 clamps a note only when it is dropped (`apps/add-ons/sticky-notes/src/noteGeometry.ts`). The note's
header buttons are 14 px on touch (`DesktopNote.tsx`). Part 2: in the Sticky Notes window a note's controls in the
list show only on hover (`StickyNotes.tsx`, `opacity-0 group-hover:opacity-100`), and Change colour is 27x21.

Shots: part 1's `os129-walk/shots/sticky__1024x600__apricot-dark.png`; `shots/phone-390-dark/app-sticky-notes.png`.

## Decisions

None of them is open.

- **Drawn inside the desktop it is shown on:** a note's place is clamped when it is drawn, as a pinned icon's is
  (`clampToDesktop`), and the stored place is kept, so the note goes back when the screen is wide again.
- **Touch sizes:** on a touch-only screen the note's header buttons are 44 px and the list's controls show at rest.

## Files you OWN

- `apps/add-ons/sticky-notes/src/` (`DesktopNote.tsx`, `DesktopNotes.tsx`, `noteGeometry.ts`, `StickyNotes.tsx`) and
  their tests.
- Corpus: [ui-desktop-layer.md](../../wiki/ui-desktop-layer.md), [status.md](../../wiki/status.md), [log.md](../../log.md).

## Files you must NOT touch

- The desktop layer's contract (`desktopLayer`, rule 47).
- `vendor/house-style/`, and any surface another brief from 129's list owns.

## Steps

1. A test in `noteGeometry.test.ts` that fails today: a stored x of 900 draws inside a 1024 desktop and the stored
   value is unchanged.
2. Build the clamp at draw time and the touch sizes.
3. Walk: place a note at x 900 at 1280x800, then load at 1024x600, 768x1024 and 390x844; it is whole on each, and back
   at x 900 at 1280.

## Acceptance

- [ ] The note is whole and its buttons reachable at every width above; its stored place survives.
- [ ] On a touch-only screen the header buttons are 44 px and the list's controls are visible.
- [ ] Before and after shots at 1280x800 in Apricot light and 390x844 in Apricot dark of a note placed at x 900, read,
      in a scratch folder outside the repo; the outcome note names their paths.
- [ ] The tests for the changed code pass; `npm run check` exits 0; `bash corpus/lint.sh` passes.

## Owner steps

- `node cli.ts imbatranim-os server` from vps-deploy.

## Owner decisions

- Asked 2026-12-02 (owner): "take a look on responsiveness of the layout so that it can be used on mobile or small
  devices too". The fix is the controller's call from brief 129's walk.

## Outcome (2026-12-09, 1.548.0 to 1.549.0, ready for deploy)

`noteGeometry.ts` got `fitToDesktop`: a note is drawn whole inside the desktop it is shown on (narrowed to the desktop
if wider, x and y pulled in), and the stored place is never changed, so it is back at x 900 when the screen is wide
again. On a touch-only screen the note's header and its three buttons are 44 px and the list's put-on and delete
buttons are 44 px and shown at rest (the kit `Button` size sm did not grow on its own: 27x21 before). The new
`noteGeometry.test.ts` cases failed on a stub, then passed. Walked at 1280x800, 1024x600, 768x1024 and 390x844 in
Apricot light and dark: before, the note sat at x 900 at every width; after, it is at 900, 804, 548 and 170 and whole.
Shots: `os-briefs-2026-12-08/139/before/` and `os-briefs-2026-12-08/139/after/` (desk__ and list__ per width and look).
Owner step: `node cli.ts imbatranim-os server` from vps-deploy.
