# Brief 214: Snapped windows share their edge

**Depends on:** 212, so that both don't change `Window.tsx` at once. Not beside 208, 210, 211 or 213, for the same reason.

**Builder:** Opus: pointer handling, and one geometry that several windows share.

**Before you start:** run `brief-board guide`.

Filed 2026-12-23 from [the Hyprland research](../../wiki/research-hyprland.md), after the owner asked for its briefs.
Calls marked (planner) are Claude's. Line numbers are from that day.

## Context

Two windows snapped side by side split the desktop in half, always (`computeSnapGeometry`, `windowStore.ts:282`). Making
the editor wider and the terminal narrower takes two drags, and leaves a gap or an overlap. In Hyprland, and in Windows
and macOS, dragging the edge between two snapped windows resizes both.

## Decisions

All settled. None is open.

- **The split belongs to the workspace, not to the windows** (planner): one vertical line, and one horizontal line for each
  side. `computeSnapGeometry` takes the split, and every snapped window is laid out from it. The snap preview and
  `reflowToViewport` use the same numbers.
- **Dragging the inner edge of a snapped window moves the line,** and every window snapped on that line moves with it, live.
  A corner where two lines meet moves both.
- **Dragging an outer edge** unsnaps the window and resizes it, as today.
- **The line stops** at the largest minimum size on either side, and always between 20% and 80%.
- **Double-click on the inner edge puts it back to half.** So does the workspace when its last snapped window goes.
- **A window snapped later fits the split that is there,** so a third window takes the narrow side at the narrow width.
- **Kept with the tab's layout,** through a reload. Never remembered longer (planner), as 213 doesn't remember snapping.
- **A Linux window's minimum** is the app's own plus our frame. An app that draws its own title bar and starts the resize
  itself (`runGrab`, `LinuxWindowBody.tsx`) follows the same rule.
- **Nothing new is drawn.** The pointer already changes over an edge.
- **Not on phones and touch-only screens,** where windows aren't snapped.

## Files you OWN

- A new `apps/core/src/shared/store/snapSplit.ts` with its test: the split, the minimum sizes and the desktop in, one
  rectangle per region out
- `windowStore.ts` and its test; `Window.tsx`; `SnapOverlay.tsx`; `LinuxWindowBody.tsx` (`runGrab`)
- `corpus/wiki/ui-conventions.md` (one line on the shared edge), `corpus/log.md`

## Files you must NOT touch

- The snap keys and `nextSnapState`: which region a window goes to doesn't change. The host and the protocol.

## What to do

1. Move the seven rectangles into `snapSplit.ts` with today's halves, and show that the existing tests pass unchanged.
2. Add the split to the store, per workspace, and to the kept layout. A kept layout without one reads as halves.
3. Tell inner edges from outer ones in the resize handles, then move the line. Lay out once per animation frame.
4. The stops, the double-click and `runGrab`.

## Acceptance

- Tests: every region at 50/50 gives today's rectangles; a line at 70%; four quarters with two different horizontal lines; a
  minimum that stops the line; the last snapped window closing; a smaller browser window.
- By hand: Files and Notepad side by side, then a Linux app beside one of ours. No gap and no overlap at any width, and the
  Linux window's picture follows within a tenth of a second of the pointer stopping.
- `npm run check` exits 0. Deploy step: `server`, the owner's.
