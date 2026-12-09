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

## Outcome (2026-12-09, 1.556.0, ready for deploy)

Built in 111e6c9c. A canvas bigger than its window opens at the zoom that fits (`fitZoom`, never above 100%, rounded
down to a whole percent; measured with a ResizeObserver on the canvas area), on every screen: an 800x600 canvas shows at
36% on a 313 px phone area and 84% in the 1280x800 window. The zoom menu is now Fit, 50%, 100%, 200% and 400%, opening
on Fit. Under 600 px the nine swatches and the custom colour are one button showing the current colour that opens the
palette as a popover. One decision beyond the brief: 44 px buttons do not fit one row at 360 px with Fill shapes, Stroke
size and Zoom beside them, so under 600 px those three sit in an Options popover (a sliders button at the row's end);
separators are hidden and the gap is 4 px there. On a touch-only screen from 600 px up the swatches in the row are 44 px
and the row wraps; the tool column scrolls in height. Nothing scrolls sideways at 390 and 360 (the 820 px-wide inner
box is gone) and the toolbar is 52 px, one row of 44 px buttons. Tests: fitZoom by hand, and four jsdom tests of Paint
(fit on a phone, Fit in the menu, one swatch button under 600 px, nine from 600 px); they failed on the old code. The
test needed `vitest` in Paint's package.json and a knip entry, as the other add-ons that run jsdom have. Walked by
touch at 390x844 (draw a line, pick a colour, undo, redo, save into Pictures) and with a mouse at 1280x800 (draw, undo,
100% from the menu). The walk left `w140-paint.png` in the dev container's Pictures. Shots, read:
`os-briefs-2026-12-08/140/before/` and `140/after2/` (1280x800 and 390x844, Apricot light and dark; also 360x640),
`140/after/` (768x1024), and the walk's `140/flow8/`. Paint has its own copy of `useMedia` and `PHONE`
(`apps/add-ons/paint/src/lib/useMedia.ts`), the sixth; an add-on can't import core's. Owner step: `server`; the kit is
unchanged, so no kit:sync.
