// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi, type Mock } from "vitest";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { QueryClientProvider } from "@tanstack/react-query";
import { queryClient, SystemProvider, type DraftInput, type DraftOf, type SystemHandle } from "@imbatranim/ui";
import { Notepad } from "./Notepad";
import { useNotepadStore } from "./store/notepadStore";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
Element.prototype.getAnimations ??= () => [];
globalThis.ResizeObserver ??= class {
  observe() {}
  unobserve() {}
  disconnect() {}
};

type Kept = { text: string; version: string | null; name: string | null; holder: string };

/** The machine: its files with their versions, the app's recent files and the drafts, by path or id. */
let files: Map<string, { content: string; version: string }>;
let recent: Set<string>;
let drafts: Map<string, Kept>;
let windows: Set<string>;
/** What each window's `saveState` keeps. */
let states: Map<string, string | null>;
let puts: { path: string; content: string; expected?: string }[];
let intent: { root: string; openPath: string } | undefined;
let pickSave: Mock<() => Promise<{ root: string; path: string } | null>>;
let closeGuard: () => boolean | Promise<boolean>;
let container: HTMLDivElement;
let root: Root;
let nextWindow = 0;

const failed = (status: number, data: object = {}) =>
  Object.assign(new Error(`status ${status}`), { response: { status, data } });
const ok = (data: unknown) => ({ data, status: 200, headers: {} });
const nameOf = (of: DraftOf) => ("id" in of ? of.id : of.path);

/** One window's handle. A copy reads only what it was given: the file it was opened with, or a recent file it asked for. */
function systemFor(windowId: string): SystemHandle {
  const given = new Set(intent ? [intent.openPath] : []);
  const read = (path: string) => {
    if (!given.has(path)) throw failed(403);
    const file = files.get(path);
    if (!file) throw failed(404);
    return file;
  };
  return {
    windowId,
    http: {
      get: async (url: string, opts?: { params?: { path: string } }) => {
        if (url === "/files") throw failed(403);
        return ok({ path: opts!.params!.path, ...read(opts!.params!.path) });
      },
      put: async (_url: string, body: { path: string; content: string; expected?: string }) => {
        puts.push(body);
        const now = files.get(body.path);
        if (body.expected !== undefined && now?.version !== body.expected) {
          throw failed(409, { current: now?.version ?? null });
        }
        const file = { content: body.content, version: `saved-${puts.length}` };
        files.set(body.path, file);
        return ok({ path: body.path, version: file.version });
      },
    },
    fs: {
      pickSave: async () => {
        const choice = await pickSave();
        if (choice) given.add(choice.path);
        return choice;
      },
      downloadUrl: () => "",
      recordRecent: (_root: string, path: string) => void recent.add(path),
      reopenRecent: async (_root: string, path: string) => void (recent.has(path) && given.add(path)),
    },
    drafts: {
      save: async (of: DraftOf, { text, version, name }: DraftInput) =>
        void drafts.set(nameOf(of), { text, version: version ?? null, name: name ?? null, holder: windowId }),
      load: async (of: DraftOf, opts?: { left?: boolean }) => {
        let draft = drafts.get(nameOf(of));
        if (!draft && opts?.left) {
          const left = [...drafts].find(([id, kept]) => id.length === 32 && !windows.has(kept.holder));
          if (left) drafts.delete(left[0]);
          draft = left?.[1];
          if (draft) drafts.set(nameOf(of), draft);
        }
        if (draft) draft.holder = windowId;
        return draft ? { ...draft, savedAt: "" } : null;
      },
      drop: async (of: DraftOf) => void drafts.delete(nameOf(of)),
    },
    notify: vi.fn(),
    intents: {
      consume: () => {
        const once = intent;
        intent = undefined;
        return once;
      },
      openApp: () => "",
    },
    window: {
      setTitle: vi.fn(),
      requestClose: vi.fn(),
      onCloseRequest: (guard: typeof closeGuard) => {
        closeGuard = guard;
        return () => undefined;
      },
      isFocused: () => true,
      savedState: () => states.get(windowId) ?? null,
      saveState: (value: string | null) => void states.set(windowId, value),
    },
  } as unknown as SystemHandle;
}

const settle = () => act(async () => new Promise((r) => setTimeout(r, 0)));

/** Opens a window, with a kept state for one that comes back after a reload. Returns its id. */
async function open(state?: string | null): Promise<string> {
  const windowId = `w${++nextWindow}`;
  windows.add(windowId);
  if (state !== undefined) states.set(windowId, state);
  const system = systemFor(windowId);
  await act(async () => {
    root.render(
      <QueryClientProvider client={queryClient}>
        <SystemProvider key={windowId} system={system}>
          <Notepad windowId={windowId} />
        </SystemProvider>
      </QueryClientProvider>,
    );
  });
  await settle();
  await settle();
  return windowId;
}

/** The tab ends without a word, and its windows with it. What the page had written is all that is left. */
function killTab(windowId: string) {
  act(() => root.unmount());
  root = createRoot(container);
  windows.delete(windowId);
  queryClient.clear();
  useNotepadStore.setState({ editorMap: {} });
}

const reload = (windowId: string) => {
  killTab(windowId);
  return open(states.get(windowId) ?? null);
};

const box = () => container.querySelector("textarea");
const shown = () => container.textContent ?? "";

function type(value: string) {
  const el = box()!;
  const setter = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value")!.set!;
  act(() => {
    setter.call(el, value);
    el.dispatchEvent(new Event("input", { bubbles: true }));
  });
}
function hidePage() {
  vi.spyOn(document, "visibilityState", "get").mockReturnValue("hidden");
  act(() => void document.dispatchEvent(new Event("visibilitychange")));
  vi.restoreAllMocks();
}
async function click(label: string) {
  const button = [...document.querySelectorAll("button")].findLast((b) => b.textContent?.trim() === label);
  if (!button) throw new Error(`no button "${label}"`);
  await act(async () => button.click());
  await settle();
}
async function newNote() {
  const id = await open();
  act(() => {
    useNotepadStore
      .getState()
      .setEditor(id, { root: "home", path: "untitled.txt", isNew: true, draftId: id.slice(1).padStart(32, "0") });
  });
  await settle();
  return id;
}

beforeEach(() => {
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
  files = new Map([["Documents/plan.txt", { content: "one\ntwo\nthree\nfour", version: "v1" }]]);
  recent = new Set();
  drafts = new Map();
  windows = new Set();
  states = new Map();
  puts = [];
  pickSave = vi.fn(async () => null);
  intent = { root: "home", openPath: "Documents/plan.txt" };
});
afterEach(() => {
  act(() => root.unmount());
  container.remove();
  queryClient.clear();
  useNotepadStore.setState({ editorMap: {} });
});

describe("a window after a reload", () => {
  it("has its note again, with the cursor on its line", async () => {
    const id = await open();
    act(() => {
      box()!.setSelectionRange(9, 9);
      box()!.dispatchEvent(new KeyboardEvent("keyup", { bubbles: true }));
    });
    await reload(id);
    expect(box()?.value).toBe("one\ntwo\nthree\nfour");
    expect(shown()).toContain("Ln 3,");
    // "three" starts after "one\n" and "two\n".
    expect(box()?.selectionStart).toBe(8);
  });

  it("says that a file which is gone could not be opened, and does not come back to it", async () => {
    const id = await open();
    files.clear();
    const again = await reload(id);
    // The read is tried once more after a second.
    await vi.waitFor(() => act(async () => expect(shown()).toContain("Could not open this file.")), 4000);
    await click("Back");
    await reload(again);
    expect(shown()).toContain("Nothing open");
  });

  it.each([
    ["no JSON", "{"],
    ["a way out of the home", '{"root":"home","path":"../other/plan.txt","line":1}'],
    ["an unknown root", '{"root":"etc","path":"passwd","line":1}'],
    ["a draft id that is none", '{"root":"home","path":"a.txt","line":1,"draft":"../x"}'],
  ])("opens empty from a state with %s", async (_what, state) => {
    intent = undefined;
    await open(state);
    expect(shown()).toContain("Nothing open");
  });

  it("keeps nothing of a note whose path is too long for the state", async () => {
    const path = `${"long/".repeat(110)}a.txt`;
    files.set(path, { content: "x", version: "v1" });
    intent = { root: "home", openPath: path };
    const id = await open();
    expect(box()?.value).toBe("x");
    expect(states.get(id) ?? null).toBeNull();
  });
});

describe("a new note that was never saved", () => {
  it("comes back in its window as unsaved text", async () => {
    intent = undefined;
    const id = await newNote();
    type("an hour of notes");
    hidePage();
    await reload(id);
    expect(box()?.value).toBe("an hour of notes");
    expect(shown()).toContain("untitled.txt •");
    expect(puts).toEqual([]);
  });

  it("comes back in the next empty window when its tab is gone for good, and only there", async () => {
    intent = undefined;
    const id = await newNote();
    type("an hour of notes");
    hidePage();
    killTab(id);
    await open();
    expect(box()?.value).toBe("an hour of notes");
    await open();
    expect(shown()).toContain("Nothing open");
  });

  it("is not taken by a window that was open and empty before a reload", async () => {
    intent = undefined;
    const empty = await open();
    drafts.set("f".repeat(32), { text: "another window's", version: null, name: null, holder: "gone" });
    await reload(empty);
    expect(shown()).toContain("Nothing open");
  });

  it("loses its draft when it gets a file, and comes back from the file", async () => {
    intent = undefined;
    const id = await newNote();
    type("kept");
    hidePage();
    pickSave.mockResolvedValue({ root: "home", path: "kept.txt" });
    await click("Save");
    expect([...drafts]).toEqual([]);
    expect(files.get("kept.txt")?.content).toBe("kept");
    await reload(id);
    expect(box()?.value).toBe("kept");
    expect(shown()).not.toContain("•");
  });
});

describe("unsaved text of a file", () => {
  async function draftOfPlan() {
    const id = await open();
    type("my plan");
    hidePage();
    killTab(id);
    intent = { root: "home", openPath: "Documents/plan.txt" };
  }

  it("is found by another window that opens the file, marked unsaved, and the file is as it was", async () => {
    await draftOfPlan();
    await open();
    expect(box()?.value).toBe("my plan");
    expect(shown()).toContain("plan.txt •");
    expect(files.get("Documents/plan.txt")?.content).toBe("one\ntwo\nthree\nfour");
    await click("Save");
    expect(files.get("Documents/plan.txt")?.content).toBe("my plan");
    expect([...drafts]).toEqual([]);
  });

  it("asks when it is saved over a file that changed while the draft waited", async () => {
    await draftOfPlan();
    files.set("Documents/plan.txt", { content: "from the Terminal", version: "v2" });
    await open();
    expect(box()?.value).toBe("my plan");
    await click("Save");
    expect(puts.at(-1)?.expected).toBe("v1");
    expect(document.body.textContent).toContain("changed on disk since you opened it");
    expect(files.get("Documents/plan.txt")?.content).toBe("from the Terminal");
  });

  it("is shown for a file that is gone", async () => {
    await draftOfPlan();
    files.clear();
    await open();
    await vi.waitFor(() => act(async () => expect(box()?.value).toBe("my plan")), 4000);
  });

  it("goes when the note is closed without saving, and when the text is as it was again", async () => {
    await open();
    type("my plan");
    hidePage();
    expect(drafts.size).toBe(1);
    type("one\ntwo\nthree\nfour");
    expect(drafts.size).toBe(0);
    type("my plan");
    hidePage();
    expect(drafts.size).toBe(1);
    act(() => container.querySelector<HTMLButtonElement>('button[title="Close this file"]')!.click());
    await click("Don't Save");
    expect(drafts.size).toBe(0);
    expect(shown()).toContain("Nothing open");
  });

  it("is not written again by a window that only shows it", async () => {
    await draftOfPlan();
    await open();
    drafts.get("Documents/plan.txt")!.text = "typed on in the first window";
    hidePage();
    expect(drafts.get("Documents/plan.txt")?.text).toBe("typed on in the first window");
  });

  it("still asks before the window closes", async () => {
    await draftOfPlan();
    await open();
    let closed: unknown = "waiting";
    act(() => void Promise.resolve(closeGuard()).then((answer) => (closed = answer)));
    await settle();
    expect(closed).toBe("waiting");
    await click("Don't Save");
    expect(closed).toBe(true);
  });
});
