import { describe, expect, it } from "vitest";
import { MAX_H, MAX_W, MIN_H, MIN_W, clampNote, fitToDesktop } from "./noteGeometry";

const DESKTOP = { width: 1280, height: 676 };

describe("clampNote — a note must never become unreachable", () => {
  it("leaves a note that is already inside alone", () => {
    expect(clampNote({ x: 320, y: 240, w: 200, h: 180 }, DESKTOP)).toEqual({
      x: 320,
      y: 240,
      w: 200,
      h: 180,
    });
  });

  it("keeps a note-width on screen when dragged off the right edge", () => {
    const { x } = clampNote({ x: 5000, y: 100, w: 200, h: 180 }, DESKTOP);
    expect(x).toBe(DESKTOP.width - MIN_W);
    expect(x + MIN_W).toBeLessThanOrEqual(DESKTOP.width);
  });

  it("keeps the header on screen when dragged off the bottom edge", () => {
    const { y } = clampNote({ x: 100, y: 5000, w: 200, h: 180 }, DESKTOP);
    expect(y).toBe(DESKTOP.height - 28);
    expect(y).toBeLessThan(DESKTOP.height);
  });

  it("refuses negative coordinates from a drag past the top-left", () => {
    expect(clampNote({ x: -400, y: -400, w: 200, h: 180 }, DESKTOP)).toMatchObject({
      x: 0,
      y: 0,
    });
  });

  it("pins x to 0 on a desktop narrower than the visible margin", () => {
    expect(clampNote({ x: 50, y: 10, w: 200, h: 180 }, { width: 80, height: 80 })).toMatchObject({
      x: 0,
      y: 10,
    });
  });

  it("clamps a resize to the range the backend DTO accepts", () => {
    expect(clampNote({ x: 0, y: 0, w: 10, h: 4 }, DESKTOP)).toMatchObject({
      w: MIN_W,
      h: MIN_H,
    });
    expect(clampNote({ x: 0, y: 0, w: 9000, h: 9000 }, DESKTOP)).toMatchObject({
      w: MAX_W,
      h: MAX_H,
    });
  });

  it("rounds every value, because the server takes integers", () => {
    expect(clampNote({ x: 12.7, y: 8.2, w: 200.4, h: 180.6 }, DESKTOP)).toEqual({
      x: 13,
      y: 8,
      w: 200,
      h: 181,
    });
  });

  it("clamps a note wider than the desktop to x = 0, not off the left", () => {
    const box = clampNote({ x: 400, y: 20, w: 2000, h: 180 }, { width: 400, height: 400 });
    expect(box.x).toBe(400 - MIN_W);
    expect(box.w).toBe(MAX_W);
  });
});

describe("fitToDesktop: a stored place is drawn inside the desktop it is shown on", () => {
  it("draws a note stored at x 900 whole on a 1024 desktop and leaves the stored box alone", () => {
    const stored = { x: 900, y: 140, w: 220, h: 180 };
    const drawn = fitToDesktop(stored, { width: 1024, height: 600 });
    expect(drawn).toEqual({ x: 804, y: 140, w: 220, h: 180 });
    expect(stored).toEqual({ x: 900, y: 140, w: 220, h: 180 });
  });

  it("draws the note where it was stored when the desktop is wide again", () => {
    expect(fitToDesktop({ x: 900, y: 140, w: 220, h: 180 }, { width: 1280, height: 676 })).toEqual({
      x: 900,
      y: 140,
      w: 220,
      h: 180,
    });
  });

  it("pulls a note up above the bottom edge on a short desktop", () => {
    expect(fitToDesktop({ x: 10, y: 500, w: 200, h: 180 }, { width: 400, height: 300 })).toMatchObject({ y: 120 });
  });

  it("narrows a note wider than a phone desktop and pins it to the left edge", () => {
    expect(fitToDesktop({ x: 100, y: 10, w: 400, h: 180 }, { width: 360, height: 600 })).toMatchObject({
      x: 0,
      w: 360,
    });
  });
});
