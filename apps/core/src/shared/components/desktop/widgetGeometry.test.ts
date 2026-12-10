import { describe, expect, it } from "vitest";
import { clampWidget, freePosition, staggeredPosition, type Rect } from "./widgetGeometry";

const BOUNDS = { width: 1280, height: 700 };
const SIZE = { width: 220, height: 120 };

describe("clampWidget", () => {
  it("leaves an in-bounds widget alone", () => {
    expect(clampWidget({ x: 100, y: 100 }, SIZE, BOUNDS)).toEqual({ x: 100, y: 100 });
  });

  it("a widget dragged off the right/bottom keeps a grabbable strip", () => {
    expect(clampWidget({ x: 5000, y: 5000 }, SIZE, BOUNDS)).toEqual({ x: 1240, y: 660 });
  });

  it("a widget dragged off the left keeps its trailing edge reachable", () => {
    const p = clampWidget({ x: -5000, y: 10 }, SIZE, BOUNDS);
    expect(p.x + SIZE.width).toBeGreaterThanOrEqual(40);
    expect(p.y).toBe(10);
  });

  it("never places above the top edge", () => {
    expect(clampWidget({ x: 10, y: -50 }, SIZE, BOUNDS).y).toBe(0);
  });

  it("degrades sanely on a tiny viewport", () => {
    const p = clampWidget({ x: 500, y: 500 }, SIZE, { width: 30, height: 30 });
    expect(p.x).toBe(0);
    expect(p.y).toBe(0);
  });
});

describe("staggeredPosition", () => {
  it("successive additions never coincide", () => {
    const a = staggeredPosition(0, SIZE, BOUNDS);
    const b = staggeredPosition(1, SIZE, BOUNDS);
    expect(a).not.toEqual(b);
  });

  it("stays clamped even at high indices", () => {
    const p = staggeredPosition(50, SIZE, BOUNDS);
    expect(p.y).toBeLessThanOrEqual(700 - 40);
  });
});

describe("freePosition", () => {
  const agenda = { width: 230, height: 118 };
  const stats = { width: 220, height: 118 };
  const clock = { width: 180, height: 76 };
  const apart = (a: { x: number; y: number; width: number; height: number }, b: typeof a) =>
    a.x + a.width <= b.x || b.x + b.width <= a.x || a.y + a.height <= b.y || b.y + b.height <= a.y;

  it("puts the first widget at the top-right margin, where it always went", () => {
    expect(freePosition(agenda, [], BOUNDS)).toEqual({ x: 1280 - 24 - 230, y: 24 });
  });

  it.each([
    ["a phone", { width: 390, height: 788 }],
    ["a tablet", { width: 768, height: 968 }],
    ["a laptop", { width: 1280, height: 744 }],
  ])("lands a third widget beside two where it overlaps neither, on %s", (_name, bounds) => {
    const placed: Rect[] = [];
    for (const size of [agenda, stats, clock]) placed.push({ ...freePosition(size, placed, bounds), ...size });
    expect(apart(placed[0], placed[1])).toBe(true);
    expect(apart(placed[0], placed[2])).toBe(true);
    expect(apart(placed[1], placed[2])).toBe(true);
    for (const p of placed) {
      expect(p.x).toBeGreaterThanOrEqual(0);
      expect(p.x + p.width).toBeLessThanOrEqual(bounds.width);
      expect(p.y + p.height).toBeLessThanOrEqual(bounds.height);
    }
  });

  it("takes the first free row from the top on a phone, stacking down the right", () => {
    const bounds = { width: 390, height: 788 };
    const first = { ...freePosition(agenda, [], bounds), ...agenda };
    const second = freePosition(stats, [first], bounds);
    expect(second.y).toBe(first.y + first.height + 8);
  });

  it("keeps a widget off one placed by hand in the middle", () => {
    const placed = [{ x: 600, y: 24, width: 600, height: 300 }];
    const p = { ...freePosition(clock, placed, BOUNDS), ...clock };
    expect(apart(p, placed[0])).toBe(true);
    expect(p.y).toBe(24);
  });

  it("staggers when the desktop has no free place left", () => {
    const tiny = { width: 240, height: 130 };
    const placed = [{ x: 0, y: 0, width: 240, height: 130 }];
    expect(freePosition(clock, placed, tiny)).toEqual(staggeredPosition(1, clock, tiny));
  });
});
