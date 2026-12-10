/**
 * Placement math for hosted desktop widgets. Pure, because a
 * widget dragged off the edge cannot be recovered by the user — the same
 * reason sticky notes made their clamp a tested module.
 */

export type Size = { width: number; height: number };
export type Point = { x: number; y: number };
export type Bounds = { width: number; height: number };

export type Rect = Point & Size;

const MIN_VISIBLE = 40;
/** A new widget keeps this far from the desktop's edges, and this far from the widgets beside it. */
const MARGIN = 24;
const GAP = 8;

/** Clamp a widget's top-left so it can always be grabbed again. */
export function clampWidget(pos: Point, size: Size, bounds: Bounds): Point {
  const maxX = Math.max(0, bounds.width - MIN_VISIBLE);
  const maxY = Math.max(0, bounds.height - MIN_VISIBLE);
  return {
    x: Math.min(Math.max(pos.x, MIN_VISIBLE - size.width), maxX),
    y: Math.min(Math.max(pos.y, 0), maxY),
  };
}

/**
 * Where a widget lands when the desktop has no free place left for it: staggered from the top-right margin, so the
 * Nth addition never hides the (N-1)th exactly.
 */
export function staggeredPosition(index: number, size: Size, bounds: Bounds): Point {
  const step = 28;
  const base = { x: bounds.width - size.width - MARGIN - (index % 4) * step, y: MARGIN + index * step };
  return clampWidget(base, size, bounds);
}

const overlaps = (a: Rect, b: Rect) =>
  a.x < b.x + b.width + GAP && b.x < a.x + a.width + GAP && a.y < b.y + b.height + GAP && b.y < a.y + a.height + GAP;

/**
 * Where a newly added widget lands: the first place that overlaps no widget already on the desktop, rows taken from
 * the top. Within a row the search starts at the right margin, the corner a new widget has always taken, so the icons
 * down the left stay clear for as long as there is room. The candidates are the margins and the edges beside the
 * placed widgets, which is where a tight fit always starts. With no free place left the widget is staggered as before.
 */
export function freePosition(size: Size, placed: readonly Rect[], bounds: Bounds): Point {
  const right = bounds.width - MARGIN - size.width;
  const xs = [right, ...placed.map((p) => p.x - GAP - size.width), ...placed.map((p) => p.x + p.width + GAP), MARGIN];
  const ys = [MARGIN, ...placed.map((p) => p.y + p.height + GAP)];
  const fits = (x: number) => x >= 0 && x + size.width <= bounds.width;
  for (const y of [...new Set(ys)].sort((a, b) => a - b)) {
    if (y + size.height > bounds.height) break;
    for (const x of [...new Set(xs)].filter(fits).sort((a, b) => b - a)) {
      const spot = { x, y, ...size };
      if (!placed.some((p) => overlaps(spot, p))) return { x, y };
    }
  }
  return staggeredPosition(placed.length, size, bounds);
}
