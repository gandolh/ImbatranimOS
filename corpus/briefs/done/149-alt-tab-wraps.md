# Brief 149: Alt+Tab wraps its windows into rows

**Depends on:** none.
**Before you start:** run `brief-board guide` ([CLAUDE.md](../../CLAUDE.md)).
**Builder:** Sonnet: one shell surface's layout.

Filed 2026-12-04 by brief 129's walk,
[research-phone-and-small-screens.md](../../wiki/research-phone-and-small-screens.md), fix S12 (rank 18 of 18). Shots
named `shots/…` are part 2's, in the scratch folder that page names; `os129-walk/shots/…` are part 1's. Neither is in
the repo, so take fresh ones.

## Context

Alt+Tab (`apps/core/src/shared/components/switcher/AltTabSwitcher.tsx`) is a keyboard path; on touch the taskbar
switches windows. With six windows its strip scrolls sideways at 768 and below (772 px in 310 at 390, in 612 at 768),
so the windows past the edge are reached only by Tab, unseen.

Shot: part 1's `os129-walk/shots/alttab__390x844__apricot-dark.png`.

## Decisions

None of them is open.

- **Rows:** when the cells do not fit in one row the switcher wraps them into rows, as Windows' does, and never
  scrolls sideways; the selected cell is always in view.

## Files you OWN

- `apps/core/src/shared/components/switcher/AltTabSwitcher.tsx` and its test.
- Corpus: [ui-conventions.md](../../wiki/ui-conventions.md), [status.md](../../wiki/status.md), [log.md](../../log.md).

## Files you must NOT touch

- `switcherModel.ts`'s order.
- `vendor/house-style/`, and any surface another brief from 129's list owns.

## Steps

1. A test: six cells in a 390 px switcher wrap and its scroll width equals its width.
2. Build it.
3. Walk with six windows at 390x844, 768x1024 and 1280x800 (a keyboard attached in emulation).

## Acceptance

- [ ] With six windows every cell is in view at each viewport, without a sideways scroll.
- [ ] Before and after shots at 1280x800 in Apricot light and 390x844 in Apricot dark with six windows, read, in a
      scratch folder outside the repo; the outcome note names their paths.
- [ ] The tests for the changed code pass; `npm run check` exits 0; `bash corpus/lint.sh` passes.

## Owner steps

- `node cli.ts imbatranim-os server` from vps-deploy.

## Owner decisions

- Asked 2026-12-02 (owner): "take a look on responsiveness of the layout so that it can be used on mobile or small
  devices too". The fix is the controller's call from brief 129's walk.

## Outcome (2026-12-10, 1.570.0, ready for deploy)

The switcher's box is a grid of `repeat(auto-fit, 120px)` columns in a `w-max` box capped at `max-w-[80vw]`: the
browser fits as many 120 px columns as 80% of the screen holds and shrinks the box to them, so the cells wrap into
rows, as Windows' switcher does, with no JavaScript measuring. The box never scrolls sideways (`overflow-x-hidden`);
rows that outgrow a short screen (`max-h-[80dvh]`) scroll down, and the selected cell is scrolled into view
(`scrollIntoView({ block: "nearest" })`) as Tab steps. `switcherModel.ts` is untouched, so the order is as before.

Two new jsdom tests in `AltTabSwitcher.test.tsx` (the box is the wrapping grid with no sideways scroll; Shift+Tab
selects the last cell and scrolls it into view) failed on the old switcher, then passed; the test file stubs
`scrollIntoView`, which jsdom lacks. The new `apps/core/e2e/alttab.spec.ts` opens six windows and checks the box's scroll
width against its width, every cell inside it, and three rows at 390 and one at 1280; it failed at 390 on the old
switcher (772 px in 310), then passed. Its cleanup clicks each Close through `dispatchEvent`, since six overlapping
windows leave some Close buttons under others. Walked in a cloud session (backend and Vite on the host) with six windows: the box went from 772 px
of scroll in 310 to 266 px wide in three rows at 390x844 and 360x640, from 772 in 612 to two rows at 768x1024, and
stays one row of six at 1280x800; every cell in view at each size. Twelve windows at 360x640 make six rows in 486 px,
all in view. Checked in Apricot light, Apricot dark and Classic dark. Shots:
`/tmp/claude-0/s/062583162090/scratchpad/shots/149/before/` and `.../149/after/` (`alttab__<viewport>__<look>.png`).
brief-board was not updated: it is not installed in this session. Owner step: `node cli.ts imbatranim-os server` from
vps-deploy.
