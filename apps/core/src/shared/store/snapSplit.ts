/**
 * Where snapped windows lie. A workspace has one vertical line and, on each side of it, one horizontal line; every
 * snapped window ends at the lines around its region, so two windows that share a line have no gap and no overlap.
 */

export type SnapRegion = "left" | "right" | "top" | "tl" | "tr" | "bl" | "br";

type Size = { width: number; height: number };
type Rect = { position: { x: number; y: number }; size: Size };

/** Where the lines are, as shares of the desktop: the vertical one, and the left and the right side's horizontal one. */
export type SnapSplit = { x: number; left: number; right: number };

export const HALVES: SnapSplit = { x: 0.5, left: 0.5, right: 0.5 };

/** The whole pixel a line at `share` of `length` is on. A line put on a pixel comes back to it, whatever the division left. */
const pixel = (share: number, length: number) => Math.floor(share * length + 1e-6);

/** The region's rectangle on a desktop of this size. */
export function snapRect(region: SnapRegion, split: SnapSplit, desktop: Size): Rect {
  const { width: W, height: H } = desktop;
  if (region === "top") return { position: { x: 0, y: 0 }, size: { width: W, height: H } };
  const middle = pixel(split.x, W);
  const onLeft = region === "left" || region === "tl" || region === "bl";
  const [x, width] = onLeft ? [0, middle] : [middle, W - middle];
  const line = pixel(onLeft ? split.left : split.right, H);
  const above = region === "tl" || region === "tr";
  const below = region === "bl" || region === "br";
  return { position: { x, y: below ? line : 0 }, size: { width, height: above ? line : below ? H - line : H } };
}

type SplitLine = keyof SnapSplit;

type Edge = "n" | "s" | "e" | "w";

/** The edges of a region that lie on a line; its others lie at the desktop's edge. */
const INNER: Record<SnapRegion, Partial<Record<Edge, SplitLine>>> = {
  left: { e: "x" },
  right: { w: "x" },
  top: {},
  tl: { e: "x", s: "left" },
  bl: { e: "x", n: "left" },
  tr: { w: "x", s: "right" },
  br: { w: "x", n: "right" },
};

/** The regions before and after each line. */
const SIDES: Record<SplitLine, [SnapRegion[], SnapRegion[]]> = {
  x: [
    ["left", "tl", "bl"],
    ["right", "tr", "br"],
  ],
  left: [["tl"], ["bl"]],
  right: [["tr"], ["br"]],
};

/** The lines that an edge or corner (`e`, `se`) of a snapped window moves: none when any of it is an outer edge. */
export function linesAt(region: SnapRegion | undefined, edges: string): SplitLine[] {
  if (!region) return [];
  const lines = [...edges].map((edge) => INNER[region][edge as Edge]);
  return lines.every((line) => line !== undefined) ? lines : [];
}

const LEAST = 0.2;
const MOST = 0.8;

/**
 * `from` with `lines` moved by `by` pixels. A line stays between 20% and 80% of the desktop and stops at the largest
 * minimum of the windows on either side of it. Where one of those is under its minimum already, the line can't make it
 * smaller still.
 */
export function moveLines(
  from: SnapSplit,
  lines: readonly SplitLine[],
  by: { x: number; y: number },
  windows: readonly { region: SnapRegion; min: Size }[],
  desktop: Size,
): SnapSplit {
  const next = { ...from };
  for (const line of lines) {
    const [length, delta] = line === "x" ? [desktop.width, by.x] : [desktop.height, by.y];
    const minimum = (side: SnapRegion[]) =>
      Math.max(
        0,
        ...windows.filter((w) => side.includes(w.region)).map((w) => (line === "x" ? w.min.width : w.min.height)),
      );
    const [before, after] = SIDES[line];
    const at = pixel(from[line], length);
    const first = Math.min(at, Math.max(Math.ceil(length * LEAST), minimum(before)));
    const last = Math.max(at, Math.min(Math.floor(length * MOST), length - minimum(after)));
    next[line] = Math.min(last, Math.max(first, at + delta)) / length;
  }
  return next;
}

/** A split read from the kept layout, with the middle for a line that is missing or out of its range. */
export function readSplit(value: unknown): SnapSplit {
  const kept = (typeof value === "object" && value !== null ? value : {}) as Record<string, unknown>;
  const share = (v: unknown) => (typeof v === "number" && v >= LEAST && v <= MOST ? v : 0.5);
  return { x: share(kept.x), left: share(kept.left), right: share(kept.right) };
}
