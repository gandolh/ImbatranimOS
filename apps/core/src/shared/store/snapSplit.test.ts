import { describe, expect, it } from "vitest";
import { HALVES, linesAt, moveLines, readSplit, snapRect, type SnapRegion } from "./snapSplit";

const rect = (x: number, y: number, width: number, height: number) => ({ position: { x, y }, size: { width, height } });
const snapped = (region: SnapRegion, width = 0, height = 0) => ({ region, min: { width, height } });

describe("where snapped windows lie", () => {
  it("is today's half or quarter with every line in the middle, on odd sizes too", () => {
    const desktop = { width: 1601, height: 957 };
    const regions: SnapRegion[] = ["left", "right", "top", "tl", "tr", "bl", "br"];
    expect(regions.map((r) => snapRect(r, HALVES, desktop))).toEqual([
      rect(0, 0, 800, 957),
      rect(800, 0, 801, 957),
      rect(0, 0, 1601, 957),
      rect(0, 0, 800, 478),
      rect(800, 0, 801, 478),
      rect(0, 478, 800, 479),
      rect(800, 478, 801, 479),
    ]);
  });

  it("follows a vertical line at 70%, and at the same share of a smaller desktop", () => {
    const split = { ...HALVES, x: 0.7 };
    expect(snapRect("left", split, { width: 1600, height: 956 })).toEqual(rect(0, 0, 1120, 956));
    expect(snapRect("br", split, { width: 1600, height: 956 })).toEqual(rect(1120, 478, 480, 478));
    expect(snapRect("right", split, { width: 1000, height: 700 })).toEqual(rect(700, 0, 300, 700));
    expect(snapRect("top", split, { width: 1000, height: 700 })).toEqual(rect(0, 0, 1000, 700));
  });

  it("has a horizontal line of its own on each side", () => {
    const split = { x: 0.5, left: 0.3, right: 0.6 };
    const desktop = { width: 1600, height: 1000 };
    expect(snapRect("tl", split, desktop)).toEqual(rect(0, 0, 800, 300));
    expect(snapRect("bl", split, desktop)).toEqual(rect(0, 300, 800, 700));
    expect(snapRect("tr", split, desktop)).toEqual(rect(800, 0, 800, 600));
    expect(snapRect("br", split, desktop)).toEqual(rect(800, 600, 800, 400));
  });
});

describe("the lines an edge lies on", () => {
  it("are the inner edges', and both where two lines meet", () => {
    expect([linesAt("left", "e"), linesAt("right", "w"), linesAt("bl", "e"), linesAt("tr", "s")]).toEqual([
      ["x"],
      ["x"],
      ["x"],
      ["right"],
    ]);
    expect([linesAt("tl", "se"), linesAt("br", "nw")]).toEqual([
      ["left", "x"],
      ["right", "x"],
    ]);
  });

  it("are none for an outer edge, a corner with an outer edge in it, and a window that isn't snapped", () => {
    expect([
      linesAt("left", "w"),
      linesAt("left", "se"),
      linesAt("tl", "ne"),
      linesAt("top", "s"),
      linesAt(undefined, "e"),
    ]).toEqual([[], [], [], [], []]);
  });
});

describe("moving a line", () => {
  const desktop = { width: 1600, height: 1000 };
  const x = (by: number, windows: ReturnType<typeof snapped>[], from = 0.5) =>
    Math.round(moveLines({ ...HALVES, x: from }, ["x"], { x: by, y: 0 }, windows, desktop).x * 1600);

  it("goes with the pointer, and moves no other line", () => {
    expect(moveLines(HALVES, ["x"], { x: 320, y: 90 }, [], desktop)).toEqual({ x: 0.7, left: 0.5, right: 0.5 });
    expect(moveLines(HALVES, ["left"], { x: 320, y: -200 }, [], desktop)).toEqual({ x: 0.5, left: 0.3, right: 0.5 });
    expect(moveLines(HALVES, ["right", "x"], { x: -160, y: 100 }, [], desktop)).toEqual({
      x: 0.4,
      left: 0.5,
      right: 0.6,
    });
  });

  it("stays between 20% and 80%", () => {
    expect([x(5000, []), x(-5000, [])]).toEqual([1280, 320]);
  });

  it("stops at the largest minimum on either side, of the windows that touch it", () => {
    const windows = [snapped("left", 500), snapped("tl", 620), snapped("br", 700), snapped("right", 450)];
    expect([x(5000, windows), x(-5000, windows)]).toEqual([900, 620]);
    const quarters = [snapped("tl", 0, 350), snapped("bl", 0, 420), snapped("tr", 0, 700)];
    const y = (by: number) => moveLines(HALVES, ["left"], { x: 0, y: by }, quarters, desktop).left;
    expect([y(5000), y(-5000)]).toEqual([0.58, 0.35]);
  });

  it("lets a window that is under its minimum already grow and not shrink", () => {
    // The line is at 1120, and the window that came to the right side of it needs 600 of the 480 px there.
    const third = [snapped("right", 600)];
    expect([x(80, third, 0.7), x(0, third, 0.7), x(-20, third, 0.7), x(-200, third, 0.7)]).toEqual([
      1120, 1120, 1100, 920,
    ]);
  });

  it("puts the edge on the pointer's pixel, whatever the width", () => {
    for (const width of [1366, 1601, 1920]) {
      const wide = { width, height: 900 };
      const half = Math.floor(width / 2);
      for (let by = -200; by <= 200; by++) {
        const split = moveLines(HALVES, ["x"], { x: by, y: 0 }, [], wide);
        expect(snapRect("left", split, wide).size.width).toBe(half + by);
        expect(snapRect("right", split, wide)).toEqual(rect(half + by, 0, width - half - by, 900));
      }
    }
  });
});

describe("a split from the kept layout", () => {
  it("is itself, and halves for a line that is missing or can't be one", () => {
    expect(readSplit({ x: 0.7, left: 0.25, right: 0.8 })).toEqual({ x: 0.7, left: 0.25, right: 0.8 });
    expect(readSplit({ x: 0.95, left: "0.3", right: 0.4 })).toEqual({ x: 0.5, left: 0.5, right: 0.4 });
    expect([readSplit(null), readSplit(7), readSplit(undefined)]).toEqual([HALVES, HALVES, HALVES]);
  });
});
