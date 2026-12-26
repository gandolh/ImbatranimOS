// @vitest-environment jsdom
import { act, useEffect } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { newDraftId, type DraftKeeper } from "../lib/draftKeeper";
import { SystemProvider } from "../systemContext";
import type { DraftInput, DraftOf, SystemDrafts, SystemHandle } from "../system";
import { useDraftKeeper } from "./useDraftKeeper";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const FILE: DraftOf = { root: "home", path: "a.txt" };
const OTHER: DraftOf = { root: "home", path: "b.txt" };

let root: Root;
let keeper: DraftKeeper;
/** The server's drafts, by path, and every write that reached it. */
let kept: Map<string, string>;
let writes: string[];
let fails: boolean;

const nameOf = (of: DraftOf) => ("id" in of ? of.id : of.path);
const server: SystemDrafts = {
  save: async (of: DraftOf, draft: DraftInput) => {
    if (fails) throw new Error("offline");
    kept.set(nameOf(of), draft.text);
    writes.push(draft.text);
  },
  load: async (of) => {
    if (fails) throw new Error("offline");
    const text = kept.get(nameOf(of));
    return text === undefined ? null : { text, version: null, name: null, savedAt: "2026-12-27T08:00:00.000Z" };
  },
  drop: async (of) => void kept.delete(nameOf(of)),
};

function Probe() {
  const mine = useDraftKeeper();
  useEffect(() => {
    keeper = mine;
  });
  return null;
}

function mount(drafts: SystemDrafts | undefined) {
  root = createRoot(document.createElement("div"));
  act(() =>
    root.render(
      <SystemProvider system={{ drafts } as unknown as SystemHandle}>
        <Probe />
      </SystemProvider>,
    ),
  );
}

const hide = (state: "hidden" | "visible") => {
  vi.spyOn(document, "visibilityState", "get").mockReturnValue(state);
  document.dispatchEvent(new Event("visibilitychange"));
};

beforeEach(() => {
  vi.useFakeTimers();
  kept = new Map();
  writes = [];
  fails = false;
  mount(server);
});
afterEach(() => {
  act(() => root.unmount());
  vi.restoreAllMocks();
  vi.useRealTimers();
});

describe("useDraftKeeper", () => {
  it("writes 2 s after the last key, once, with the text of that moment", () => {
    let text = "a";
    keeper.changed(FILE, () => ({ text }));
    vi.advanceTimersByTime(1500);
    text = "ab";
    keeper.changed(FILE, () => ({ text }));
    vi.advanceTimersByTime(1999);
    expect(writes).toEqual([]);
    vi.advanceTimersByTime(1);
    expect(writes).toEqual(["ab"]);
    vi.advanceTimersByTime(60_000);
    expect(writes).toEqual(["ab"]);
  });

  it("writes at once when the page is hidden, and not when it is shown again", () => {
    keeper.changed(FILE, () => ({ text: "one" }));
    keeper.changed(OTHER, () => ({ text: "two" }));
    hide("visible");
    expect(writes).toEqual([]);
    hide("hidden");
    expect(writes).toEqual(["one", "two"]);
    vi.advanceTimersByTime(5000);
    expect(writes).toHaveLength(2);
  });

  it("writes at once when the page goes", () => {
    keeper.changed(FILE, () => ({ text: "one" }));
    window.dispatchEvent(new Event("pagehide"));
    expect(writes).toEqual(["one"]);
  });

  it("a drop takes back a write that waits, and what was written", () => {
    keeper.changed(FILE, () => ({ text: "one" }));
    hide("hidden");
    keeper.changed(FILE, () => ({ text: "two" }));
    keeper.drop(FILE);
    vi.advanceTimersByTime(5000);
    expect([...kept]).toEqual([]);
    expect(writes).toEqual(["one"]);
  });

  it("sends nothing for a text that is not unsaved any more, or over the limit", () => {
    keeper.changed(FILE, () => null);
    keeper.changed(OTHER, () => ({ text: "x".repeat(1024 * 1024 + 1) }));
    vi.advanceTimersByTime(2000);
    expect(writes).toEqual([]);
  });

  it("writes nothing once its window is gone", () => {
    keeper.changed(FILE, () => ({ text: "one" }));
    act(() => root.unmount());
    vi.advanceTimersByTime(5000);
    window.dispatchEvent(new Event("pagehide"));
    expect(writes).toEqual([]);
  });

  it("reads no draft when the server can't be asked, or the desktop has none", async () => {
    kept.set("a.txt", "kept");
    expect((await keeper.load(FILE))?.text).toBe("kept");
    fails = true;
    expect(await keeper.load(FILE)).toBeNull();
    act(() => root.unmount());
    mount(undefined);
    expect(await keeper.load(FILE)).toBeNull();
  });
});

it("newDraftId is new each time, in the shape the server takes", () => {
  expect(newDraftId()).toMatch(/^[0-9a-f]{32}$/);
  expect(newDraftId()).not.toBe(newDraftId());
});
