import { describe, expect, it } from "vitest";
import { editorStateFrom, editorStates, type KeptTab } from "./editorState";

const ID = "f".repeat(32);
const file = (path: string): KeptTab => ({ root: "home", path });
const back = (state: object) => editorStateFrom(JSON.parse(JSON.stringify(state)) as Record<string, unknown>);

describe("a Code Editor window's state", () => {
  it("is every tab in order, the front one and its line", () => {
    const tabs = [file("a.ts"), { id: ID, name: "new.ts" }, file("src/b.ts")];
    expect(back(editorStates(tabs, 2, 40)[0])).toEqual({ tabs, front: 2, line: 40, more: false });
  });

  it("gets shorter from the end, and keeps the front tab and new texts longest", () => {
    const tabs = [file("a.ts"), file("b.ts"), { id: ID, name: "new.ts" }, file("c.ts")];
    const shorter = editorStates(tabs, 3, 7).map((state) => back(state)!);
    expect(shorter.map((state) => state.tabs)).toEqual([
      tabs,
      [tabs[0], tabs[2], tabs[3]],
      [tabs[2], tabs[3]],
      [tabs[3]],
    ]);
    expect(shorter.map((state) => state.tabs[state.front])).toEqual([tabs[3], tabs[3], tabs[3], tabs[3]]);
    expect(shorter.map((state) => state.more)).toEqual([false, true, true, true]);
  });

  it("without tabs is a window that was here and had nothing open", () => {
    expect(back(editorStates([], 0, 1)[0])).toEqual({ tabs: [], front: 0, line: 1, more: false });
    expect(editorStateFrom(null)).toBeNull();
  });

  it("leaves out what is no place in the home and no new text, and the line of a front tab that went with it", () => {
    const kept = {
      tabs: [
        ["home", "a.ts"],
        ["home", "../b.ts"],
        ["etc", "passwd"],
        ["home", ""],
        "x",
        [ID, "../c.ts"],
        [ID, "c.ts"],
      ],
      front: 1,
      line: 9,
    };
    expect(back(kept)).toEqual({ tabs: [file("a.ts"), { id: ID, name: "c.ts" }], front: 1, line: 1, more: false });
    expect(back({ tabs: 4, front: "0", line: {} })).toEqual({ tabs: [], front: 0, line: 1, more: false });
  });
});
