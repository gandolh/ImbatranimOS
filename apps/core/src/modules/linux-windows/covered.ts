type Box = { x: number; y: number; width: number; height: number };

/** One window of the stack, as the window manager has it. Sizes are CSS pixels. */
export type StackWindow = Box & {
  id: string;
  zIndex: number;
  workspace: number;
  minimised: boolean;
  /** Neither maximised, snapped nor full screen: its frame has round corners. */
  floating: boolean;
  /** Its title bar is being dragged: the frame is somewhere else than `x` and `y` say, until the drop. */
  dragged: boolean;
  /** A menu or other popup of it is open; those are drawn above every window. */
  popup: boolean;
};

/**
 * The largest corner radius a theme gives a floating window (`--k-radius-window`).
 * A theme with square corners covers a little more than this says, which only
 * keeps a window drawing that needn't.
 */
export const WINDOW_CORNER_PX = 12;

/** What is left of `box` outside `cover`, as up to four boxes. */
function outside(box: Box, cover: Box): Box[] {
  const left = Math.max(box.x, cover.x);
  const top = Math.max(box.y, cover.y);
  const right = Math.min(box.x + box.width, cover.x + cover.width);
  const bottom = Math.min(box.y + box.height, cover.y + cover.height);
  if (left >= right || top >= bottom) return [box];
  const rest: Box[] = [];
  if (top > box.y) rest.push({ x: box.x, y: box.y, width: box.width, height: top - box.y });
  if (bottom < box.y + box.height) {
    rest.push({ x: box.x, y: bottom, width: box.width, height: box.y + box.height - bottom });
  }
  if (left > box.x) rest.push({ x: box.x, y: top, width: left - box.x, height: bottom - top });
  if (right < box.x + box.width) {
    rest.push({ x: right, y: top, width: box.x + box.width - right, height: bottom - top });
  }
  return rest;
}

/**
 * The windows on `workspace` that nothing can be seen of: each one's box,
 * less every window above it, leaves nothing. A window's frame is opaque, so
 * any window covers; a floating one covers its box less `corner` on each
 * side, a dragged one nothing. A minimised window and one on another
 * workspace are away, which is not covered.
 */
export function coveredWindows(windows: readonly StackWindow[], workspace: number, corner: number): Set<string> {
  const onScreen = windows.filter((w) => !w.minimised && w.workspace === workspace);
  const covered = new Set<string>();
  for (const w of onScreen) {
    if (w.popup || w.dragged) continue;
    let seen: Box[] = [w];
    for (const above of onScreen) {
      if (seen.length === 0) break;
      if (above.zIndex <= w.zIndex || above.dragged) continue;
      const inset = above.floating ? corner : 0;
      const cover = {
        x: above.x + inset,
        y: above.y + inset,
        width: above.width - 2 * inset,
        height: above.height - 2 * inset,
      };
      seen = seen.flatMap((box) => outside(box, cover));
    }
    if (seen.length === 0) covered.add(w.id);
  }
  return covered;
}
