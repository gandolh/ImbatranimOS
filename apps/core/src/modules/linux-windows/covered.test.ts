/// <reference types="node" />
import { readFileSync } from "fs";
import { join } from "path";
import { describe, expect, it } from "vitest";
import { coveredWindows, WINDOW_CORNER_PX, type StackWindow } from "./covered";

const CORNER = 12;

function win(id: string, zIndex: number, box: [number, number, number, number], extra: Partial<StackWindow> = {}) {
  const [x, y, width, height] = box;
  return {
    id,
    x,
    y,
    width,
    height,
    zIndex,
    workspace: 1,
    minimised: false,
    floating: false,
    dragged: false,
    popup: false,
    ...extra,
  } satisfies StackWindow;
}

const covered = (windows: StackWindow[], workspace = 1) => [...coveredWindows(windows, workspace, CORNER)].sort();

describe("which windows nothing can be seen of", () => {
  const film = win("film", 1, [100, 100, 400, 300], { floating: true });
  const maximised = win("files", 2, [0, 0, 1280, 676]);

  it("is the window under a maximised one, and never the one on top", () => {
    expect(covered([film, maximised])).toEqual(["film"]);
    expect(covered([maximised, film])).toEqual(["film"]);
    expect(covered([{ ...film, zIndex: 3 }, maximised])).toEqual([]);
  });

  it("is a window that two snapped halves hide together and neither hides alone", () => {
    const wide = win("wide", 1, [200, 100, 800, 400], { floating: true });
    const left = win("left", 2, [0, 0, 640, 676]);
    const right = win("right", 3, [640, 0, 640, 676]);
    expect(covered([wide, left])).toEqual([]);
    expect(covered([wide, right])).toEqual([]);
    expect(covered([wide, left, right])).toEqual(["wide"]);
  });

  it("is not a window that shows through a gap of one pixel", () => {
    const wide = win("wide", 1, [200, 100, 800, 400], { floating: true });
    const left = win("left", 2, [0, 0, 640, 676]);
    const right = win("right", 3, [641, 0, 639, 676]);
    expect(covered([wide, left, right])).toEqual([]);
    const above = win("above", 2, [0, 0, 1280, 100]);
    const below = win("below", 3, [0, 101, 1280, 575]);
    expect(covered([film, above, below])).toEqual([]);
  });

  it("takes a floating cover as its box less the round corner on each side", () => {
    const sameBox = win("cover", 2, [100, 100, 400, 300], { floating: true });
    expect(covered([film, sameBox])).toEqual([]);
    const elevenOver = win("cover", 2, [89, 89, 422, 322], { floating: true });
    expect(covered([film, elevenOver])).toEqual([]);
    const twelveOver = win("cover", 2, [88, 88, 424, 324], { floating: true });
    expect(covered([film, twelveOver])).toEqual(["film"]);
    expect(covered([film, { ...sameBox, floating: false }])).toEqual(["film"]);
  });

  it("is not a window under a minimised one", () => {
    expect(covered([film, { ...maximised, minimised: true }])).toEqual([]);
  });

  it("is not a window whose cover is on another workspace, nor a window that is away itself", () => {
    expect(covered([film, { ...maximised, workspace: 2 }])).toEqual([]);
    expect(covered([film, maximised], 2)).toEqual([]);
    expect(covered([{ ...film, minimised: true }, maximised])).toEqual([]);
  });

  it("is never a window with a menu or other popup open", () => {
    expect(covered([{ ...film, popup: true }, maximised])).toEqual([]);
  });

  it("is not a window under one that is being dragged, until the drop", () => {
    const cover = win("cover", 2, [0, 0, 1000, 600], { floating: true });
    expect(covered([film, { ...cover, dragged: true }])).toEqual([]);
    expect(covered([film, cover])).toEqual(["film"]);
  });

  it("is not a window that is being dragged itself: the store has its old place", () => {
    expect(covered([{ ...film, dragged: true }, maximised])).toEqual([]);
  });
});

describe("the corner a floating window leaves open", () => {
  it("is the largest one a theme of the desktop draws", () => {
    const css = readFileSync(join(__dirname, "../../index.css"), "utf8");
    const drawn = [...css.matchAll(/--k-radius-window:([^;]*);/g)].map(([, value]) => value.trim());
    expect(drawn.length).toBeGreaterThan(0);
    expect(drawn.filter((value) => !/^\d+px$/.test(value))).toEqual([]);
    expect(WINDOW_CORNER_PX).toBe(Math.max(...drawn.map((value) => parseInt(value, 10))));
  });
});
