import { describe, expect, it } from "vitest";
import { playStateFrom } from "./playState";

describe("playStateFrom", () => {
  it("is the track and its second", () => {
    const state = { root: "home", path: "Music/a.mp3", second: 42 };
    expect(playStateFrom(state)).toEqual(state);
  });

  it.each([
    ["nothing", null],
    ["a way out of the home", { root: "home", path: "../a.mp3", second: 1 }],
    ["an unknown root", { root: "etc", path: "a.mp3", second: 1 }],
    ["a file that is no track", { root: "home", path: "a.txt", second: 1 }],
  ])("is none for %s", (_what, kept) => {
    expect(playStateFrom(kept)).toBeNull();
  });

  it.each([-1, 1.5, "7", null, Infinity])("starts at the beginning for the second %s", (second) => {
    expect(playStateFrom({ root: "home", path: "a.mp3", second })?.second).toBe(0);
  });
});
