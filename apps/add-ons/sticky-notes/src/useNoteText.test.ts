// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { QueryClientProvider } from "@tanstack/react-query";
import { queryClient, SystemProvider, type SystemHandle } from "@imbatranim/ui";
import { DesktopNotes } from "./DesktopNotes";
import { StickyNotes } from "./StickyNotes";
import { useStickyNoteEditorStore } from "./stickyNoteEditorStore";
import type { StickyNote, StickyNotePatch } from "./types";
import { dropNoteText } from "./useNoteText";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
Element.prototype.getAnimations ??= () => [];
globalThis.ResizeObserver ??= class {
  observe() {}
  unobserve() {}
  disconnect() {}
};
// jsdom lays nothing out, and the desktop layer draws no note on a desktop without a width.
Object.defineProperty(HTMLElement.prototype, "clientWidth", { configurable: true, get: () => 1000 });
Object.defineProperty(HTMLElement.prototype, "clientHeight", { configurable: true, get: () => 800 });

const failed = (status: number) =>
  Object.assign(new Error(`Request failed with status code ${status}`), { response: { status } });

// One id per test: text that a test leaves unsaved must not meet the next one's note.
let id = 0;
let stored: StickyNote | undefined;
/** Every text save that reached the fake server's door, in order, and who sent it. */
let sent: { content: string; via: string }[];
/** What the next saves do instead of working. */
let next: ((content: string) => Promise<void>)[];
let deleting: () => Promise<void>;
let notify: ReturnType<typeof vi.fn>;
let leaving: ReturnType<typeof vi.fn>;

const fails = (status: number) => () => Promise.reject(failed(status));
/** A save the test answers by hand. */
function held() {
  let answer!: (error?: Error) => void;
  const wait = new Promise<void>((resolve, reject) => (answer = (error) => (error ? reject(error) : resolve())));
  next.push(() => wait);
  return answer;
}

function makeSystem(via: string): SystemHandle {
  return {
    http: {
      get: async () => ({ data: stored ? [{ ...stored }] : [] }),
      patch: async (_url: string, patch: StickyNotePatch) => {
        if (patch.content !== undefined) sent.push({ content: patch.content, via });
        const behaviour = patch.content !== undefined ? next.shift() : next.length ? next.shift() : undefined;
        await behaviour?.(patch.content ?? "");
        stored = { ...stored!, ...patch } as StickyNote;
        return { data: { ...stored } };
      },
      delete: async () => {
        await deleting();
        stored = undefined;
        return { data: undefined };
      },
    },
    notify,
  } as unknown as SystemHandle;
}

type Parts = { desktop: boolean; window: boolean };
let container: HTMLDivElement;
let root: Root;
let desktopSystem: SystemHandle;
let windowSystem: SystemHandle;

const provide = (system: SystemHandle, child: ReturnType<typeof createElement>, key: string) =>
  createElement(SystemProvider, { key, system, children: child });

async function show({ desktop, window }: Parts) {
  await act(async () => {
    root.render(
      createElement(QueryClientProvider, {
        client: queryClient,
        children: [
          desktop && provide(desktopSystem, createElement("div", { id: "desk" }, createElement(DesktopNotes)), "d"),
          window &&
            provide(
              windowSystem,
              createElement("div", { id: "win" }, createElement(StickyNotes, { windowId: "w" })),
              "w",
            ),
        ],
      }),
    );
  });
  await pass(10);
}

const pass = (ms: number) => act(async () => void (await vi.advanceTimersByTimeAsync(ms)));
const box = (where: "desk" | "win") => container.querySelector<HTMLTextAreaElement>(`#${where} textarea`)!;
const says = (where: "desk" | "win", words: string) =>
  container.querySelector(`#${where}`)!.textContent!.includes(words);

function type(where: "desk" | "win", value: string) {
  const setter = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value")!.set!;
  act(() => {
    setter.call(box(where), value);
    box(where).dispatchEvent(new Event("input", { bubbles: true }));
  });
}

async function press(selector: string, text?: string) {
  const found = [...document.querySelectorAll<HTMLElement>(selector)].filter(
    (el) => text === undefined || el.textContent?.trim() === text,
  );
  await act(async () => found.at(-1)!.click());
  await pass(10);
}

async function hidePage() {
  Object.defineProperty(document, "visibilityState", { configurable: true, get: () => "hidden" });
  await act(async () => {
    document.dispatchEvent(new Event("visibilitychange"));
    window.dispatchEvent(new Event("pagehide"));
  });
  await pass(10);
}

/** The bodies that left by `fetch` for this test's note. */
const left = () =>
  leaving.mock.calls
    .filter(([url]) => url === `/api/sticky-notes/${id}`)
    .map(([, init]) => init as RequestInit & { body: string });

beforeEach(() => {
  vi.useFakeTimers();
  id += 1;
  stored = {
    id,
    content: "milk",
    x: 10,
    y: 10,
    width: 200,
    height: 200,
    color: null,
    onDesktop: true,
    createdAt: "2026-12-01T00:00:00Z",
    updatedAt: "2026-12-01T00:00:00Z",
  };
  sent = [];
  next = [];
  deleting = async () => {};
  notify = vi.fn();
  leaving = vi.fn(async (_url: string, init: { body: string }) => {
    stored = { ...stored!, ...(JSON.parse(init.body) as StickyNotePatch) } as StickyNote;
    return { ok: true };
  });
  vi.stubGlobal("fetch", leaving);
  vi.stubEnv("VITE_API_URL", "/api");
  desktopSystem = makeSystem("desktop");
  windowSystem = makeSystem("window");
  useStickyNoteEditorStore.getState().setEditor("w", id);
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
});

afterEach(async () => {
  act(() => root.unmount());
  container.remove();
  document.body.innerHTML = "";
  // The drafts outlive the windows: one test's unsaved note must not be the next one's.
  for (let note = 1; note <= id; note++) dropNoteText(note);
  queryClient.clear();
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

describe("a note open on the desktop and in the window", () => {
  it("keeps what was typed in each", async () => {
    await show({ desktop: true, window: true });
    type("desk", "milk, bread, eggs");
    await pass(900);
    expect(box("win").value).toBe("milk, bread, eggs");
    type("win", "milk, bread, eggs, tea");
    await pass(900);
    expect(box("desk").value).toBe("milk, bread, eggs, tea");
    expect(box("win").value).toBe("milk, bread, eggs, tea");
    expect(stored!.content).toBe("milk, bread, eggs, tea");
  });

  it("shows the other what is not saved yet, so neither writes over it", async () => {
    await show({ desktop: true, window: true });
    type("desk", "milk, bread");
    expect(box("win").value).toBe("milk, bread");
    type("win", "milk, bread, tea");
    await pass(900);
    expect(sent.map((s) => s.content)).toEqual(["milk, bread, tea"]);
  });

  it("follows the list when nothing is unsaved", async () => {
    await show({ desktop: true, window: true });
    stored = { ...stored!, content: "changed elsewhere" };
    await act(async () => void (await queryClient.invalidateQueries()));
    await pass(10);
    expect(box("desk").value).toBe("changed elsewhere");
    expect(box("win").value).toBe("changed elsewhere");
  });

  it("does not let a refresh replace unsaved text", async () => {
    await show({ desktop: false, window: true });
    type("win", "mine");
    stored = { ...stored!, content: "theirs" };
    await act(async () => void (await queryClient.invalidateQueries()));
    await pass(10);
    expect(box("win").value).toBe("mine");
  });
});

describe("a save that fails", () => {
  it("keeps the paragraph, says so, and sends it again by itself", async () => {
    next.push(fails(502));
    await show({ desktop: true, window: true });
    type("win", "a paragraph");
    await pass(900);
    expect(box("win").value).toBe("a paragraph");
    expect(box("desk").value).toBe("a paragraph");
    expect(says("win", "Not saved yet")).toBe(true);
    expect(says("desk", "Not saved yet")).toBe(true);
    await pass(2000);
    expect(stored!.content).toBe("a paragraph");
    expect(says("win", "Not saved yet")).toBe(false);
    expect(says("desk", "Not saved yet")).toBe(false);
    expect(says("win", "Saved")).toBe(true);
  });

  it("tries after 2, 4, 8 and then every 15 seconds, with one notice", async () => {
    next.push(...Array.from({ length: 6 }, () => fails(502)));
    await show({ desktop: false, window: true });
    type("win", "x");
    await pass(800);
    const count = () => sent.length;
    expect(count()).toBe(1);
    for (const [wait, tries] of [
      [2000, 2],
      [4000, 3],
      [8000, 4],
      [15000, 5],
      [15000, 6],
    ]) {
      await pass(wait - 1);
      expect(count()).toBe(tries - 1);
      await pass(1);
      expect(count()).toBe(tries);
    }
    expect(notify).toHaveBeenCalledTimes(1);
  });

  it("tries again at the next letter without waiting", async () => {
    next.push(fails(502), fails(502), fails(502));
    await show({ desktop: false, window: true });
    type("win", "a");
    await pass(800 + 2000 + 4000);
    expect(sent).toHaveLength(3);
    type("win", "ab");
    await pass(800);
    expect(stored!.content).toBe("ab");
  });

  it("is not tried again for a note that is gone, and the text stays", async () => {
    next.push(fails(404));
    await show({ desktop: false, window: true });
    type("win", "kept");
    await pass(800 + 60_000);
    expect(sent).toHaveLength(1);
    expect(box("win").value).toBe("kept");
  });

  it("is sent through the desktop after the window that typed it has closed", async () => {
    next.push(fails(502));
    await show({ desktop: true, window: true });
    type("win", "typed here");
    await pass(800);
    await show({ desktop: true, window: false });
    await pass(2000);
    expect(sent.map((s) => s.via)).toEqual(["desktop", "desktop"]);
    expect(stored!.content).toBe("typed here");
  });
});

describe("one save at a time", () => {
  it("holds newer letters until the save on its way is answered", async () => {
    const answer = held();
    await show({ desktop: false, window: true });
    type("win", "first");
    await pass(800);
    type("win", "first second");
    await pass(5000);
    expect(sent.map((s) => s.content)).toEqual(["first"]);
    await act(async () => answer());
    await pass(10);
    expect(sent.map((s) => s.content)).toEqual(["first", "first second"]);
    expect(box("win").value).toBe("first second");
    expect(stored!.content).toBe("first second");
  });

  it("waits for the pause when the answer comes while the typing goes on", async () => {
    const answer = held();
    await show({ desktop: false, window: true });
    type("win", "one");
    await pass(800);
    type("win", "one two");
    await act(async () => answer());
    await pass(10);
    expect(box("win").value).toBe("one two");
    expect(sent).toHaveLength(1);
    await pass(800);
    expect(stored!.content).toBe("one two");
  });

  it("sends the newest text when the older save fails", async () => {
    const answer = held();
    await show({ desktop: false, window: true });
    type("win", "old");
    await pass(800);
    type("win", "old and new");
    await pass(800);
    await act(async () => answer(failed(502)));
    await pass(2000);
    expect(stored!.content).toBe("old and new");
  });

  it("sends what is waiting when the window closes", async () => {
    await show({ desktop: false, window: true });
    type("win", "closing");
    await show({ desktop: false, window: false });
    expect(stored!.content).toBe("closing");
  });
});

describe("a page that hides or closes", () => {
  it("sends the last letters at once, once, with keepalive", async () => {
    await show({ desktop: false, window: true });
    type("win", "milk and honey");
    await pass(300);
    await hidePage();
    expect(left()).toHaveLength(1);
    expect(left()[0]).toMatchObject({ method: "PATCH", keepalive: true, credentials: "include" });
    expect(JSON.parse(left()[0].body)).toEqual({ content: "milk and honey" });
    await pass(2000);
    expect(sent).toHaveLength(0);
    expect(box("win").value).toBe("milk and honey");
  });

  it("sends nothing when everything is saved", async () => {
    await show({ desktop: true, window: true });
    type("win", "saved");
    await pass(900);
    await hidePage();
    expect(left()).toHaveLength(0);
  });

  it("does not wait for a retry, and the retry is not made after it worked", async () => {
    next.push(fails(502));
    await show({ desktop: false, window: true });
    type("win", "during a retry");
    await pass(900);
    await hidePage();
    expect(stored!.content).toBe("during a retry");
    await pass(20_000);
    expect(sent).toHaveLength(1);
  });

  it("sends the latest text again after an older save that was still on its way", async () => {
    const answer = held();
    await show({ desktop: false, window: true });
    type("win", "old");
    await pass(800);
    type("win", "old, new");
    await hidePage();
    expect(JSON.parse(left()[0].body)).toEqual({ content: "old, new" });
    // The older one lands last and puts its text back on the server.
    await act(async () => answer());
    await pass(2000);
    expect(sent.at(-1)!.content).toBe("old, new");
    expect(stored!.content).toBe("old, new");
  });

  it("falls back to an ordinary request when the browser refuses the keepalive one", async () => {
    leaving.mockRejectedValue(new TypeError("Failed to fetch"));
    await show({ desktop: false, window: true });
    type("win", "a long note");
    await hidePage();
    expect(sent.map((s) => s.content)).toEqual(["a long note"]);
    expect(stored!.content).toBe("a long note");
  });
});

describe("other changes to a note with unsaved text", () => {
  async function failingDraft() {
    next.push(fails(502));
    await show({ desktop: true, window: false });
    type("desk", "unsaved");
    await pass(800);
  }

  async function deleteIt() {
    await press('#desk [aria-label="Delete note"]');
    await press("button", "Confirm");
  }

  it("stops trying once the note is deleted", async () => {
    await failingDraft();
    await deleteIt();
    await pass(60_000);
    expect(sent).toHaveLength(1);
    expect(box("desk")).toBeNull();
  });

  it("sends nothing while a delete is under way, and carries on if it fails", async () => {
    await failingDraft();
    let refuse!: (error: Error) => void;
    deleting = () => new Promise<void>((_resolve, reject) => (refuse = reject));
    await deleteIt();
    await pass(5000);
    expect(sent).toHaveLength(1);
    await act(async () => refuse(failed(502)));
    await pass(2000);
    expect(box("desk").value).toBe("unsaved");
    expect(stored!.content).toBe("unsaved");
  });

  it("keeps the text through a change of colour", async () => {
    await failingDraft();
    await press('#desk [aria-label="Change colour"]');
    await press('#desk [aria-label="blue"]');
    expect(box("desk").value).toBe("unsaved");
    await pass(2000);
    expect(stored).toMatchObject({ content: "unsaved", color: "blue" });
  });

  it("does not take saved text back with a colour that fails", async () => {
    await show({ desktop: true, window: false });
    let refuse!: (error: Error) => void;
    next.push(() => new Promise<void>((_resolve, reject) => (refuse = reject)));
    await press('#desk [aria-label="Change colour"]');
    await press('#desk [aria-label="blue"]');
    type("desk", "saved meanwhile");
    await pass(900);
    // The server is away from here on: nothing reads the list again.
    desktopSystem.http.get = () => Promise.reject(failed(502));
    await act(async () => refuse(failed(502)));
    await pass(5000);
    expect(box("desk").value).toBe("saved meanwhile");
    expect(queryClient.getQueryData<StickyNote[]>(["sticky-notes"])![0].color).toBeNull();
  });
});

describe("a note over the server's limit of 10,000 characters", () => {
  const TOO_LONG = "Too long to save (10,000 characters at most)";
  const full = "x".repeat(10_000);

  it("is not sent, says why under both editors, keeps everything, and saves once short enough", async () => {
    await show({ desktop: true, window: true });
    type("win", `${full}y`);
    await pass(800 + 60_000);
    expect(sent).toHaveLength(0);
    expect(box("win").value).toHaveLength(10_001);
    expect(says("win", TOO_LONG)).toBe(true);
    expect(says("desk", TOO_LONG)).toBe(true);
    expect(says("win", "Not saved yet")).toBe(false);
    await hidePage();
    expect(left()).toHaveLength(0);
    type("win", full);
    await pass(800);
    expect(stored!.content).toBe(full);
    expect(says("win", TOO_LONG)).toBe(false);
    expect(says("desk", TOO_LONG)).toBe(false);
  });

  it("counts a character outside the basic plane once, as the server does", async () => {
    await show({ desktop: false, window: true });
    const text = "\u{1F600}".repeat(10_000);
    type("win", text);
    await pass(800);
    expect(stored!.content).toBe(text);
  });
});

describe("text the server refuses", () => {
  for (const status of [400, 413]) {
    it(`is not tried again after a ${status} until it changes`, async () => {
      next.push(fails(status));
      await show({ desktop: false, window: true });
      type("win", "refused");
      await pass(800 + 60_000);
      expect(sent).toHaveLength(1);
      expect(box("win").value).toBe("refused");
      expect(says("win", "Not saved yet")).toBe(true);
      await hidePage();
      expect(left()).toHaveLength(0);
      type("win", "accepted");
      await pass(800);
      expect(stored!.content).toBe("accepted");
    });
  }

  it("sends what was typed while the refused save was under way", async () => {
    const answer = held();
    await show({ desktop: false, window: true });
    type("win", "refused");
    await pass(800);
    type("win", "newer");
    await pass(800);
    await act(async () => answer(failed(400)));
    await pass(10);
    expect(stored!.content).toBe("newer");
  });

  it("is not sent again after the keepalive request is refused", async () => {
    leaving.mockResolvedValue({ ok: false, status: 400 });
    await show({ desktop: false, window: true });
    type("win", "leaving");
    await hidePage();
    await pass(60_000);
    expect(left()).toHaveLength(1);
    expect(sent).toHaveLength(0);
  });

  for (const status of [400, 413]) {
    it(`says so under the note when the page lives on after a ${status} to the keepalive request`, async () => {
      leaving.mockResolvedValue({ ok: false, status });
      await show({ desktop: false, window: true });
      type("win", "leaving");
      await hidePage();
      expect(says("win", "Not saved yet")).toBe(true);
    });
  }
});

const leavingAsks = () => {
  const event = new Event("beforeunload", { cancelable: true });
  window.dispatchEvent(event);
  return event.defaultPrevented;
};

describe("closing the page", () => {
  it("asks first while a note is over the limit, and not once it is short enough", async () => {
    await show({ desktop: false, window: true });
    expect(leavingAsks()).toBe(false);
    type("win", "x".repeat(10_001));
    expect(leavingAsks()).toBe(true);
    type("win", "short");
    await pass(800);
    expect(leavingAsks()).toBe(false);
  });

  it("asks for a note the server refuses, and no more once it is deleted", async () => {
    next.push(fails(400));
    await show({ desktop: true, window: false });
    type("desk", "refused");
    await pass(800);
    expect(leavingAsks()).toBe(true);
    await press('#desk [aria-label="Delete note"]');
    await press("button", "Confirm");
    expect(leavingAsks()).toBe(false);
  });
});
