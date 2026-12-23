import { beforeEach, describe, expect, it } from "vitest";
import { canPasteInto, fileClipboard } from "./fileClipboard";

const a = { name: "a.txt", path: "docs/a.txt" };
const b = { name: "b.txt", path: "docs/b.txt" };

describe("fileClipboard", () => {
  beforeEach(() => fileClipboard.clear());

  it("holds the last thing copied or cut, and an empty selection changes nothing", () => {
    fileClipboard.hold("home", "copy", [a]);
    fileClipboard.hold("home", "cut", [a, b]);
    fileClipboard.hold("home", "copy", []);
    expect(fileClipboard.get()).toEqual({ root: "home", mode: "cut", entries: [a, b] });
  });

  it("can be pasted in its own root only, and not while it is being moved", () => {
    expect(canPasteInto(fileClipboard.get(), "home")).toBe(false);
    fileClipboard.hold("home", "cut", [a]);
    const cut = fileClipboard.get()!;
    expect(canPasteInto(cut, "home")).toBe(true);
    expect(canPasteInto(cut, "notes")).toBe(false);
    const end = fileClipboard.startMove(cut);
    expect(canPasteInto(fileClipboard.get(), "home")).toBe(false);
    end(new Set([a.path]));
    expect(canPasteInto(fileClipboard.get(), "home")).toBe(true);
  });

  it("is empty after a move, except for what could not be moved", () => {
    fileClipboard.hold("home", "cut", [a, b]);
    fileClipboard.startMove(fileClipboard.get()!)(new Set([b.path]));
    expect(fileClipboard.get()).toEqual({ root: "home", mode: "cut", entries: [b] });
    fileClipboard.startMove(fileClipboard.get()!)(new Set());
    expect(fileClipboard.get()).toBeNull();
  });

  it("keeps what was copied while a move ran", () => {
    fileClipboard.hold("home", "cut", [a]);
    const end = fileClipboard.startMove(fileClipboard.get()!);
    fileClipboard.hold("home", "copy", [b]);
    end(new Set([a.path]));
    expect(fileClipboard.get()).toEqual({ root: "home", mode: "copy", entries: [b] });
  });

  it("tells who listens about each change, until they stop", () => {
    const seen: (string | undefined)[] = [];
    const stop = fileClipboard.subscribe(() => seen.push(fileClipboard.get()?.entries[0].name));
    fileClipboard.hold("home", "copy", [a]);
    fileClipboard.clear();
    stop();
    fileClipboard.hold("home", "copy", [b]);
    expect(seen).toEqual(["a.txt", undefined]);
  });
});
