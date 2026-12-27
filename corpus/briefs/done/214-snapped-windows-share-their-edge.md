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

## Outcome (2026-12-27)

Built as decided, with one acceptance number missed. Ready for deploy (`server`). Each workspace has one vertical line and a horizontal one on each
side of it (`apps/core/src/shared/store/snapSplit.ts`, as shares of the desktop). Every snapped window, the snap preview and the reflow are laid out
from them.

**The acceptance:**

- **The tests the brief lists** are there, and 28 cases failed before the code. The seven rectangles moved first, with all 1,382 tests of the desktop
  unchanged and green.
- **Files and Notepad, dragged to five widths** (862, 782, 702, 562 and 492 of 1280 px): gap 0 and overlap 0, held and let go. The line stopped at 880
  and at 480, which are Notepad's and Files' smallest widths. A double click put it back at 640.
- **Files and Mousepad, the same five widths, three times:** gap 0 and overlap 0.
- **The picture is late: 85 to 133 ms after the pointer stopped, median 118,** where the brief asks for 100. 1 of 15 was within it. The window itself
  follows at once, and the app's old picture stands in it for that time. Measured on a monotonic clock on a machine with other work.
- **Where that time goes:** the app hears its size up to 55 ms after the last move, since the tab sends one at most every 50 ms. The host works in
  steps of 33 ms, and the app has to draw. With one size every 16 ms the medians were 116 and 100 ms, so the tab alone can't reach it, and the 50 ms
  stay. The host was not this brief's to change.
- **`npm run check`** wasn't run by the builder: it runs once on the merged main. 896 tests, the type check, eslint and prettier pass on the change.

**The walk found a fault of this brief, and it is mended.** After the first drag the edge moved a few pixels and stopped. The drag had selected the text
it passed over, and the browser took the next drag for one of that text. An edge starts no selection now, and a drag of text can't start on one. The
new test failed before it, and the same drags pass, also with the whole page selected.

- **The stops are for the drag.** A layout at rest doesn't look at smallest sizes, as before: half is half, and a third window takes the narrow side
  however narrow. Where a window is under its smallest size already, the line can make it larger and not smaller. A minimised window doesn't stop it.
- **A corner where two lines meet** moves both: Files, Notepad and Calculator met at one point, 758,332, and still did after a reload.
- **A corner with an outer edge in it** counts as an outer edge: it takes the window off its half and resizes it. Before, a resized snapped window
  kept its half and jumped back to it at the next change of the browser's size.
- **An app that resizes itself** moves the line: FeatherPad's size grip on the top left quarter took Files along. An app that moves by its own title
  bar leaves its half (Mousepad), as our windows do. Without that the next move of the line would have pulled it back.
- **Kept with the layout, under two keys:** the windows stay a plain array under `imbatranimos:window-layout`, and the lines are under
  `imbatranimos:snap-splits`. So an older image after a rollback still reads the windows. A tab without the second key has halves.
- **A Linux window's half** is kept through a reload too. It came back floating before, so its edge would have shared nothing.
- **Phones and touch-only screens** are unchanged: at 390x844 Files fills the desktop. Nothing new is drawn, so there was no drawing.
