# Brief 140: Paint fits a phone: the canvas fits the window and the colours fold away

**Depends on:** brief 142 (the kit's touch sizes reach Paint's buttons).
**Before you start:** run `brief-board guide` ([CLAUDE.md](../../CLAUDE.md)).
**Builder:** Sonnet: Paint's toolbar and its first zoom.

Filed 2026-12-04 by brief 129's walk,
[research-phone-and-small-screens.md](../../wiki/research-phone-and-small-screens.md), fix A3 (rank 9 of 18). Shots
named `shots/…` are part 2's, in the scratch folder that page names; `os129-walk/shots/…` are part 1's. Neither is in
the repo, so take fresh ones.

## Context

Paint (`apps/add-ons/paint/src/Paint.tsx`) on a phone: the 800x600 canvas scrolls sideways (359 px of 820 shown at
390); tools and actions are 20 px icon buttons (`h-6 w-6 p-0`), the nine colours 16 px; the colours push the stroke
size and zoom onto a second toolbar row; and a tapped button's tooltip stays over the title band (the kit `Tooltip`
opens on focus, brief 142 stops that on touch).

Shot: `shots/phone-390-dark/app-paint.png`.

## Decisions

None of them is open.

- **The first zoom fits:** a canvas bigger than the window opens zoomed to fit its width and height, on every
  screen; the zoom menu still offers 100%.
- **Colours fold under 600 px:** one swatch button showing the current colour opens the palette as a popover, as
  Android's sketch apps do, so the toolbar keeps one row.
- **Touch sizes** come from brief 142; the tool column scrolls if it runs out of height.

## Files you OWN

- `apps/add-ons/paint/src/` and its tests.
- Corpus: [status.md](../../wiki/status.md), [log.md](../../log.md).

## Files you must NOT touch

- The kit (brief 142 owns its sizes).
- `vendor/house-style/`, and any surface another brief from 129's list owns.

## Steps

1. Tests: an 800x600 canvas in a 390 px window opens at the zoom that fits; under 600 px one swatch button replaces the
   row.
2. Build both.
3. Walk at 390x844 by touch: draw a line, pick a colour, undo, save into Pictures; at 1280x800 with a mouse.

## Acceptance

- [ ] At 390 and 360 nothing in Paint scrolls sideways when it opens, and the toolbar is one row.
- [ ] The walk's steps work by touch.
- [ ] Before and after shots at 1280x800 in Apricot light and 390x844 in Apricot dark of Paint with a new canvas, read,
      in a scratch folder outside the repo; the outcome note names their paths.
- [ ] The tests for the changed code pass; `npm run check` exits 0; `bash corpus/lint.sh` passes.

## Owner steps

- `node cli.ts imbatranim-os server` from vps-deploy.

## Owner decisions

- Asked 2026-12-02 (owner): "take a look on responsiveness of the layout so that it can be used on mobile or small
  devices too". The fix is the controller's call from brief 129's walk.
