import { describe, expect, it } from "vitest";
import {
  GRID_GAP,
  ICON_HEIGHT,
  ICON_WIDTH,
  PADDING,
  PHONE_GRID_GAP,
  clampToDesktop,
  layoutIcons,
  overlaps,
  type Point,
} from "./layoutIcons";

const STRIDE = ICON_HEIGHT + GRID_GAP;
const ids = (n: number) => Array.from({ length: n }, (_, i) => `app-${i}`);

function assertSane(out: Record<string, { x: number; y: number }>, viewport: { width: number; height: number }) {
  const seen = new Set<string>();
  for (const [id, p] of Object.entries(out)) {
    expect(p.y, `${id} must not sit above the top edge`).toBeGreaterThanOrEqual(0);
    expect(p.x, `${id} must not sit left of the edge`).toBeGreaterThanOrEqual(0);
    expect(p.y + ICON_HEIGHT, `${id} must fit above the bottom edge`).toBeLessThanOrEqual(viewport.height);
    const key = `${p.x},${p.y}`;
    expect(seen.has(key), `${id} overlaps another icon at ${key}`).toBe(false);
    seen.add(key);
  }
}

describe("layoutIcons", () => {
  it("derives rows from the viewport height instead of a fixed 8", () => {
    const short = layoutIcons(ids(23), {}, { width: 1280, height: 533 });
    const tall = layoutIcons(ids(23), {}, { width: 1440, height: 856 });

    const shortCols = new Set(Object.values(short).map((p) => p.x)).size;
    const tallCols = new Set(Object.values(tall).map((p) => p.x)).size;

    expect(shortCols).toBeGreaterThan(tallCols);
    assertSane(short, { width: 1280, height: 533 });
    assertSane(tall, { width: 1440, height: 856 });
  });

  it("never places an icon below the usable height", () => {
    const viewport = { width: 1280, height: 533 };
    const out = layoutIcons(ids(23), {}, viewport);
    for (const p of Object.values(out)) {
      expect(p.y + ICON_HEIGHT).toBeLessThanOrEqual(viewport.height);
    }
  });

  it("places nothing on top of a pinned icon", () => {
    const pinned = { pinnedApp: { x: PADDING, y: PADDING + STRIDE } };
    const out = layoutIcons(ids(6), pinned, { width: 1280, height: 533 });

    expect(out.pinnedApp, "a pinned icon is not re-placed").toBeUndefined();
    for (const p of Object.values(out)) {
      expect(`${p.x},${p.y}`).not.toBe(`${PADDING},${PADDING + STRIDE}`);
    }
    assertSane({ ...out, ...pinned }, { width: 1280, height: 533 });
  });

  it("lays out only the ids it is given", () => {
    const out = layoutIcons(["a", "b", "c"], {}, { width: 1280, height: 533 });
    expect(Object.keys(out).sort()).toEqual(["a", "b", "c"]);
    expect(out.b.y - out.a.y).toBe(STRIDE);
    expect(out.c.y - out.b.y).toBe(STRIDE);
  });

  it("survives a viewport too short for even one row", () => {
    const out = layoutIcons(ids(3), {}, { width: 400, height: 10 });
    expect(Object.keys(out)).toHaveLength(3);
    expect(new Set(Object.values(out).map((p) => p.x)).size).toBe(3);
  });

  it("is deterministic", () => {
    const a = layoutIcons(ids(23), {}, { width: 1280, height: 533 });
    const b = layoutIcons(ids(23), {}, { width: 1280, height: 533 });
    expect(a).toEqual(b);
  });

  describe("after a resize, with pinned icons", () => {
    const TALL = { width: 1440, height: 856 };
    const SHORT = { width: 1440, height: 456 };

    function drawn(n: number, pinned: Record<string, Point>, viewport: typeof TALL) {
      const out: Record<string, Point> = { ...layoutIcons(ids(n), pinned, viewport) };
      for (const [id, p] of Object.entries(pinned)) out[id] = clampToDesktop(p, viewport);
      return out;
    }

    function overlapping(out: Record<string, Point>) {
      const entries = Object.entries(out);
      const pairs: string[] = [];
      for (let i = 0; i < entries.length; i++) {
        for (let j = i + 1; j < entries.length; j++) {
          if (overlaps(entries[i][1], entries[j][1])) pairs.push(`${entries[i][0]}|${entries[j][0]}`);
        }
      }
      return pairs;
    }

    it("keeps auto icons off a pinned icon that sits between grid cells", () => {
      const pinned = { "app-3": { x: 64, y: 70 } };
      expect(overlapping(drawn(29, pinned, TALL))).toEqual([]);
      expect(overlapping(drawn(29, pinned, SHORT))).toEqual([]);
    });

    it("has no overlaps through shrink, grow, and shrink again", () => {
      const pinned = {
        "app-0": { x: 64, y: 70 },
        "app-5": { x: 300, y: 610 },
        "app-9": { x: 900, y: 400 },
      };
      for (const viewport of [TALL, SHORT, TALL, SHORT]) {
        const out = drawn(29, pinned, viewport);
        expect(overlapping(out), `at ${viewport.height}px`).toEqual([]);
        assertInside(out, viewport);
      }
    });

    it("clamps a pinned icon the shrunken desktop no longer contains", () => {
      const pinned = { "app-2": { x: 16, y: 700 } };
      const out = drawn(29, pinned, SHORT);
      expect(out["app-2"]).toEqual({ x: 16, y: SHORT.height - ICON_HEIGHT });
      expect(overlapping(out)).toEqual([]);
      assertInside(out, SHORT);
    });

    it("puts a clamped icon back where the owner left it once the desktop grows", () => {
      const p = { x: 1400, y: 700 };
      expect(clampToDesktop(p, SHORT)).toEqual({
        x: SHORT.width - ICON_WIDTH,
        y: SHORT.height - ICON_HEIGHT,
      });
      expect(clampToDesktop(p, { width: 1920, height: 1000 })).toEqual(p);
    });
  });
});

describe("layoutIcons on a phone", () => {
  it("fits the 32 icons in four columns of eight rows at 390 and 360", () => {
    for (const viewport of [
      { width: 390, height: 844 - 56 },
      { width: 360, height: 800 - 56 },
    ]) {
      const out = layoutIcons(ids(32), {}, viewport);
      expect(new Set(Object.values(out).map((p) => p.x)).size).toBe(4);
      expect(new Set(Object.values(out).map((p) => p.y)).size).toBe(8);
      assertInside(out, viewport);
    }
  });

  it("packs the rows 88 px apart", () => {
    const out = layoutIcons(ids(2), {}, { width: 390, height: 788 });
    expect(out["app-1"].y - out["app-0"].y).toBe(ICON_HEIGHT + PHONE_GRID_GAP);
    expect(ICON_HEIGHT + PHONE_GRID_GAP).toBe(88);
  });

  it("runs on in rows below a short screen instead of a column past its edge", () => {
    const viewport = { width: 360, height: 500 };
    const out = layoutIcons(ids(32), {}, viewport);
    for (const p of Object.values(out)) expect(p.x + ICON_WIDTH).toBeLessThanOrEqual(viewport.width);
    expect(Math.max(...Object.values(out).map((p) => p.y))).toBeGreaterThan(viewport.height);
    expect(overlappingPairs(out)).toEqual([]);
  });

  it("adds rows for the cells a pinned icon covers instead of a fifth column", () => {
    for (const viewport of [
      { width: 390, height: 844 - 56 },
      { width: 360, height: 640 - 56 },
    ]) {
      const pinned = { "app-3": { x: 8, y: 140 } };
      const out = layoutIcons(ids(36), pinned, viewport);
      expect(Object.keys(out)).toHaveLength(35);
      for (const [id, p] of Object.entries(out)) expect(p.x + ICON_WIDTH, id).toBeLessThanOrEqual(viewport.width);
      expect(overlappingPairs({ ...out, "app-3": pinned["app-3"] })).toEqual([]);
    }
  });
});

function overlappingPairs(out: Record<string, Point>): string[] {
  const entries = Object.entries(out);
  return entries.flatMap(([a, pa], i) =>
    entries
      .slice(i + 1)
      .filter(([, pb]) => overlaps(pa, pb))
      .map(([b]) => `${a}+${b}`),
  );
}

function assertInside(out: Record<string, Point>, viewport: { width: number; height: number }) {
  for (const [id, p] of Object.entries(out)) {
    expect(p.x, `${id} left`).toBeGreaterThanOrEqual(0);
    expect(p.y, `${id} top`).toBeGreaterThanOrEqual(0);
    expect(p.x + ICON_WIDTH, `${id} right`).toBeLessThanOrEqual(viewport.width);
    expect(p.y + ICON_HEIGHT, `${id} bottom`).toBeLessThanOrEqual(viewport.height);
  }
}
