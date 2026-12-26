import { describe, expect, it } from "vitest";
import type { SystemWindow } from "../system";
import { keepWindowState, lineFrom, placeFrom, readWindowState } from "./windowState";

function fakeWindow(kept: string | null = null) {
  const writes: (string | null)[] = [];
  const win = {
    savedState: () => kept,
    saveState: (value: string | null) => {
      kept = value;
      writes.push(value);
    },
  } as unknown as SystemWindow;
  return { win, writes };
}

describe("keepWindowState", () => {
  it("is read back as it was", () => {
    const { win } = fakeWindow();
    keepWindowState(win, { root: "home", line: 3 });
    expect(readWindowState(win)).toEqual({ root: "home", line: 3 });
  });

  it("keeps the first state of at most 512 characters", () => {
    const { win, writes } = fakeWindow();
    // {"p":"…"} is 8 characters around the value.
    keepWindowState(win, { p: "x".repeat(505) }, { p: "y".repeat(504) }, { p: "z" });
    expect(writes).toEqual([`{"p":"${"y".repeat(504)}"}`]);
  });

  it("keeps nothing rather than an old state when none fits", () => {
    const { win, writes } = fakeWindow('{"p":"old"}');
    keepWindowState(win, { p: "x".repeat(600) });
    expect(writes).toEqual([null]);
  });

  it("writes the same state once", () => {
    const { win, writes } = fakeWindow();
    keepWindowState(win, { p: "a" });
    keepWindowState(win, { p: "a" });
    expect(writes).toHaveLength(1);
  });
});

describe("what comes back is text from outside", () => {
  it.each(["{", "", "4", "null", '"text"', '["a"]'])("%s is no state", (kept) => {
    expect(readWindowState(fakeWindow(kept).win)).toBeNull();
  });

  it("a desktop that keeps nothing has no state", () => {
    expect(readWindowState({} as SystemWindow)).toBeNull();
  });

  it.each([
    ["home", "Documents/a.txt"],
    ["notes", ""],
    ["home", "..a/b..txt"],
  ])("%s:%s is a place", (root, path) => {
    expect(placeFrom(root, path)).toEqual({ root, path });
  });

  it.each([
    ["etc", "passwd"],
    ["home", "../other/a.txt"],
    ["home", "a/../../b"],
    ["home", "/etc/passwd"],
    ["home", "a\0b"],
    ["home", "x".repeat(1025)],
    ["home", 4],
    [undefined, "a"],
  ])("%s:%s is none", (root, path) => {
    expect(placeFrom(root, path)).toBeNull();
  });

  it("a line is a whole number from 1", () => {
    expect([7, 0, -1, 1.5, "7", null, Infinity].map(lineFrom)).toEqual([7, 1, 1, 1, 1, 1, 1]);
  });
});
