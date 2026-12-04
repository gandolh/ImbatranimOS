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
