// @vitest-environment jsdom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { fileClipboard, SystemProvider, type SystemHandle } from "@imbatranim/ui";
import { FileManager } from "./FileManager";
import type { FsEntry } from "./types";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
Element.prototype.getAnimations ??= () => [];
globalThis.ResizeObserver ??= class {
  observe() {}
  unobserve() {}
  disconnect() {}
};
Object.defineProperty(HTMLElement.prototype, "offsetHeight", { configurable: true, get: () => 400 });
Object.defineProperty(HTMLElement.prototype, "offsetWidth", { configurable: true, get: () => 600 });

const ENTRIES: FsEntry[] = [
  { name: "a.txt", path: "a.txt", type: "file", size: 3, modifiedAt: "2026-11-03T10:00:00Z" },
  { name: "b.txt", path: "b.txt", type: "file", size: 3, modifiedAt: "2026-11-03T10:00:00Z" },
];

const LISTING = {
  format: "zip",
  entries: [
    {
      name: "top.txt",
      size: 4,
      compressedSize: 4,
      directory: false,
      modified: null,
      nameRepaired: false,
    },
    {
      name: "docs/a.md",
      size: 2,
      compressedSize: 2,
      directory: false,
      modified: null,
      nameRepaired: false,
    },
  ],
  refused: [],
  encrypted: false,
  truncated: false,
};

type FakeOpts = {
  intent?: unknown;
  post?: ReturnType<typeof vi.fn>;
  get?: ReturnType<typeof vi.fn>;
  read?: SystemHandle["fs"]["read"];
  pickDirectory?: SystemHandle["fs"]["pickDirectory"];
  openApp?: SystemHandle["intents"]["openApp"];
  openerName?: (appId: string) => string | null;
  fileIconUrl?: SystemHandle["appearance"]["fileIconUrl"];
  staleTime?: number;
  /** Tries after a failed read, without the wait between them. */
  retry?: number;
  on?: SystemHandle["on"];
  window?: Partial<SystemHandle["window"]>;
};

const answer = async (url: string) => ({
  data: url === "/files" ? ENTRIES : url === "/archive/list" ? LISTING : [],
  status: 200,
  headers: {},
});

function fakeSystem(opts: FakeOpts = {}): SystemHandle {
  const noop = () => {};
  const unsubscribe = () => noop;
  return {
    protocolVersion: 2,
    appId: "file-manager",
    windowId: "w1",
    fs: {
      read: opts.read ?? vi.fn(),
      readWithVersion: vi.fn(),
      upload: vi.fn(),
      downloadUrl: () => "",
      pickOpen: vi.fn(),
      pickSave: vi.fn(),
      pickDirectory: opts.pickDirectory ?? vi.fn(),
      recordRecent: noop,
      removeRecent: noop,
      reopenRecent: async () => undefined,
    },
    http: {
      get: opts.get ?? vi.fn(answer),
      post: opts.post ?? vi.fn(),
      put: vi.fn(),
      patch: vi.fn(),
      delete: vi.fn(),
    } as unknown as SystemHandle["http"],
    window: {
      setTitle: noop,
      requestClose: noop,
      focus: noop,
      hide: noop,
      show: noop,
      isFocused: () => true,
      isVisible: () => true,
      onCloseRequest: unsubscribe,
      ...opts.window,
    },
    intents: {
      openApp: opts.openApp ?? (() => ""),
      consume: () => opts.intent as never,
      onIntent: unsubscribe,
      associations: {
        resolveOpener: () => ({ appId: "notepad", reason: "declared" }),
        candidatesFor: () => [],
        allCandidates: () => [],
        keyFor: (name: string) => name.split(".").pop() ?? name,
        openerName: opts.openerName ?? (() => null),
        setDefault: noop,
      },
    },
    shortcuts: { register: unsubscribe, document: unsubscribe },
    appearance: { get: () => ({ theme: "light", accent: "#000" }), fileIconUrl: opts.fileIconUrl },
    schedule: { claim: async () => true },
    notify: () => "",
    on: opts.on ?? unsubscribe,
  };
}

let container: HTMLDivElement;
let root: Root;

async function renderFileManager(opts: FakeOpts = {}) {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: opts.retry ?? false, retryDelay: 0, staleTime: opts.staleTime } },
  });
  await act(async () => {
    root.render(
      <QueryClientProvider client={client}>
        <SystemProvider system={fakeSystem(opts)}>
          <FileManager windowId="w1" />
        </SystemProvider>
      </QueryClientProvider>,
    );
  });
  await act(async () => {
    await new Promise((r) => setTimeout(r, 0));
  });
}

function rightClick(el: Element) {
  act(() => {
    el.dispatchEvent(new MouseEvent("contextmenu", { bubbles: true, cancelable: true, clientX: 40, clientY: 300 }));
  });
}

const menuLabels = () => [...document.querySelectorAll('[role="menuitem"]')].map((i) => i.textContent?.trim() ?? "");

beforeEach(() => {
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
});

describe("File Manager listing", () => {
  it("fills the pane: the scroll area is a size container and the listing is 100cqh tall", async () => {
    await renderFileManager();
    const listing = container.querySelector("[data-fm-listing]");
    expect(listing).not.toBeNull();
    expect(listing!.className).toContain("min-h-[100cqh]");
    const scrollRoot = listing!.closest('[class*="[container-type:size]"]');
    expect(scrollRoot).not.toBeNull();
  });

  it("opens the background menu from the empty space below the rows", async () => {
    await renderFileManager();
    expect(container.textContent).toContain("b.txt");
    const listing = container.querySelector("[data-fm-listing]")!;
    rightClick(listing);
    const labels = menuLabels();
    expect(labels).toEqual(expect.arrayContaining(["New", "Upload…"]));
    expect(labels.some((l) => l.startsWith("Paste"))).toBe(true);
    expect(labels).not.toContain("Rename");
  });

  it("hides the rows under a failed re-read, keeps the tree's folders, and drops the error on the next good read", async () => {
    const docs: FsEntry = { name: "docs", path: "docs", type: "directory", size: 0, modifiedAt: "" };
    let failing = false;
    let failures = 0;
    const get = vi.fn(async (url: string) => {
      if (url !== "/files") return answer(url);
      if (failing) {
        failures += 1;
        throw new Error("status 401");
      }
      return { data: [docs, ...ENTRIES], status: 200, headers: {} };
    });
    let toFront = () => {};
    const on = ((event: string, handler: () => void) => {
      if (event === "focus") toFront = handler;
      return () => {};
    }) as SystemHandle["on"];
    const settle = () => act(async () => new Promise((r) => setTimeout(r, 30)));
    await renderFileManager({ get, on, retry: 1 });
    const rows = () => [...container.querySelectorAll("[data-fm-listing] tbody tr")].length;
    const error = "Could not load this folder.";
    const treeHasDocs = () =>
      [...container.querySelectorAll("button")].some(
        (b) => b.textContent === "docs" && !b.closest("[data-fm-listing]"),
      );
    expect([rows(), treeHasDocs()]).toEqual([3, true]);

    failing = true;
    act(() => toFront());
    await settle();
    expect(failures).toBe(2);
    expect(container.textContent).toContain(error);
    expect(container.querySelector("[data-fm-listing]")).toBeNull();
    expect(treeHasDocs()).toBe(true);

    failing = false;
    act(() => toFront());
    await settle();
    expect(container.textContent).not.toContain(error);
    expect(rows()).toBe(3);
  });

  it("opens a row's own menu from the row", async () => {
    await renderFileManager();
    const row = [...container.querySelectorAll("tr")].find((tr) => tr.textContent?.includes("a.txt"))!;
    rightClick(row);
    const labels = menuLabels();
    expect(labels).toContain("Rename");
    expect(labels).not.toContain("New");
  });
});

/** The browser's store: this Node has a `localStorage` of its own that is undefined without a file for it. */
function fakeStorage(): Storage {
  const values = new Map<string, string>();
  return {
    getItem: (key: string) => values.get(key) ?? null,
    setItem: (key: string, value: string) => void values.set(key, value),
    removeItem: (key: string) => void values.delete(key),
    clear: () => values.clear(),
  } as unknown as Storage;
}

describe("a File Manager window after a reload", () => {
  const DOCS: FsEntry = { name: "docs", path: "docs", type: "directory", size: 0, modifiedAt: "" };
  let state: string | null;
  const kept = { savedState: () => state, saveState: (value: string | null) => void (state = value) };
  const listed: { root: string; path: string }[] = [];
  const get = vi.fn(async (url: string, config?: { params?: { root: string; path: string } }) => {
    if (url !== "/files" || !config?.params) return answer(url);
    listed.push(config.params);
    if (config.params.path === "gone") throw new Error("status 404");
    return { data: config.params.path === "" ? [DOCS] : [], status: 200, headers: {} };
  });
  const again = async () => {
    act(() => root.unmount());
    root = createRoot(container);
    listed.length = 0;
    await renderFileManager({ get, window: kept });
  };
  beforeEach(() => {
    state = null;
    listed.length = 0;
    vi.stubGlobal("localStorage", fakeStorage());
  });
  afterEach(() => vi.unstubAllGlobals());

  it("is in its folder and its view, whatever view another window chose since", async () => {
    await renderFileManager({ get, window: kept });
    const row = [...container.querySelectorAll("tr")].find((tr) => tr.textContent?.includes("docs"))!;
    await act(async () => void row.dispatchEvent(new MouseEvent("dblclick", { bubbles: true })));
    act(() => container.querySelector<HTMLElement>('[aria-label="Switch to icons view"]')!.click());
    localStorage.clear();
    await again();
    expect(listed).toContainEqual(expect.objectContaining({ root: "home", path: "docs" }));
    expect(container.querySelector('[aria-label="Switch to details view"]')).not.toBeNull();
  });

  it("says what it always says of a folder that is gone", async () => {
    state = '{"root":"home","path":"gone","view":"details"}';
    await renderFileManager({ get, window: kept });
    expect(listed.filter((l) => l.path === "gone")).toHaveLength(1);
    expect(container.textContent).toContain("Could not load this folder.");
  });

  it.each(['{"root":"home","path":"../other","view":"x"}', '{"root":"etc","path":"","view":4}', "{"])(
    "opens at Home from %s",
    async (bad) => {
      state = bad;
      await renderFileManager({ get, window: kept });
      expect(new Set(listed.map((l) => `${l.root}:${l.path}`))).toEqual(new Set(["home:"]));
    },
  );
});

describe("File Manager's New", () => {
  const wait = (ms = 150) => act(async () => new Promise((r) => setTimeout(r, ms)));
  const buttonNamed = (label: string) =>
    [...document.querySelectorAll<HTMLButtonElement>("button")].find((b) => b.textContent?.trim() === label);
  const field = () => document.querySelector<HTMLInputElement>('[role="dialog"] input')!;
  const typeAndPress = async (value: string, button: string) => {
    act(() => {
      const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!;
      setter.call(field(), value);
      field().dispatchEvent(new Event("input", { bubbles: true }));
    });
    await act(async () => {
      [...document.querySelectorAll<HTMLButtonElement>('[role="dialog"] button')]
        .find((b) => b.textContent === button)!
        .click();
      await new Promise((r) => setTimeout(r, 50));
    });
  };

  it("asks for a folder's name with the shared prompt, from the toolbar", async () => {
    const post = vi.fn(async () => ({ data: {} }));
    await renderFileManager({ post });
    act(() => buttonNamed("New Folder")!.click());
    await wait();
    expect(document.querySelector('[role="dialog"]')?.textContent).toContain("New folder");
    expect(field().value).toBe("New folder");
    expect([field().selectionStart, field().selectionEnd]).toEqual([0, 10]);
    await typeAndPress("Projects", "Create");
    expect(post).toHaveBeenCalledWith("/files/directory", { root: "home", path: "Projects" });
  });

  it("copies a ~/Templates file from the New submenu and opens the copy", async () => {
    const get = vi.fn(async (url: string, config?: { params?: { path?: string } }) =>
      url === "/files" && config?.params?.path === "Templates"
        ? { data: [{ name: "Invoice.docx", path: "Templates/Invoice.docx", type: "file", size: 1, modifiedAt: "" }] }
        : answer(url),
    );
    const post = vi.fn(async () => ({ data: {} }));
    const openApp = vi.fn(() => "w2");
    await renderFileManager({ get, post, openApp });
    rightClick(container.querySelector("[data-fm-listing]")!);
    await wait();
    const newRow = [...document.querySelectorAll<HTMLElement>('[role="menuitem"]')].find(
      (r) => r.textContent?.trim() === "New",
    )!;
    act(() => newRow.focus());
    act(() => {
      newRow.dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowRight", bubbles: true }));
    });
    await wait();
    act(() =>
      [...document.querySelectorAll<HTMLElement>('[role="menuitem"]')]
        .find((r) => r.textContent?.trim() === "Invoice")!
        .click(),
    );
    await wait();
    expect(field().value).toBe("Invoice.docx");
    await typeAndPress("March.docx", "Create");
    expect(post).toHaveBeenCalledWith("/files/copy", {
      root: "home",
      from: "Templates/Invoice.docx",
      to: "March.docx",
    });
    expect(openApp).toHaveBeenCalledWith("notepad", { openPath: "March.docx", root: "home" });
  });
});

describe("File Manager inside an archive", () => {
  const open = { intent: { openPath: "pics.zip", root: "home" } };
  const button = (label: string) =>
    [...document.querySelectorAll("button")].find((b) => b.textContent?.includes(label));

  it("shows the archive as a read-only folder and says why writes are off", async () => {
    await renderFileManager(open);
    expect(container.textContent).toContain("Read-only: inside pics.zip");
    expect(container.textContent).toContain("top.txt");
    expect(container.textContent).toContain("docs");
    expect(container.textContent).not.toContain("b.txt");
    const newFolder = button("New Folder") as HTMLButtonElement;
    expect(newFolder.disabled).toBe(true);
    expect(newFolder.title).toContain("read-only");
  });

  it("offers only Extract on a row, not Rename or Delete", async () => {
    await renderFileManager(open);
    const row = [...container.querySelectorAll("tr")].find((tr) => tr.textContent?.includes("top.txt"))!;
    rightClick(row);
    const labels = menuLabels();
    expect(labels).toContain("Extract…");
    expect(labels).toContain("Extract all…");
    expect(labels).not.toContain("Rename");
    expect(labels).not.toContain("Delete");
  });

  it("asks where, then starts the extraction of everything", async () => {
    const post = vi.fn(async () => ({ data: { id: "j1" } }));
    await renderFileManager({ ...open, post });
    await act(async () => {
      button("Extract all")!.click();
    });
    expect(document.body.textContent).toContain("named after the archive");
    await act(async () => {
      [...document.querySelectorAll("button")]
        .filter((b) => b.textContent === "Extract")
        .at(-1)!
        .click();
    });
    expect(post).toHaveBeenCalledWith("/archive/extract-job", {
      root: "home",
      path: "pics.zip",
      dest: undefined,
      entries: undefined,
    });
  });
});

describe("File Manager extracting a lone compressed file", () => {
  const open = { intent: { openPath: "docs/notes.txt.gz", root: "home" } };
  const button = (label: string) =>
    [...document.querySelectorAll("button")].filter((b) => b.textContent === label).at(-1);

  it("says it unpacks beside the file, without the suffix", async () => {
    const post = vi.fn(async () => ({ data: { id: "j1" } }));
    await renderFileManager({ ...open, post });
    expect(document.body.textContent).toContain("notes.txt from notes.txt.gz");
    expect(document.querySelector('[data-testid="extract-dest"]')!.textContent).toContain("Beside it, as notes.txt.");
    await act(async () => {
      button("Extract")!.click();
    });
    expect(post).toHaveBeenCalledWith("/archive/extract-job", {
      root: "home",
      path: "docs/notes.txt.gz",
      dest: undefined,
      entries: undefined,
    });
  });

  it("Choose folder… opens in the archive's folder", async () => {
    const pickDirectory = vi.fn(async () => ({ root: "home", path: "elsewhere" }));
    await renderFileManager({ ...open, pickDirectory });
    await act(async () => {
      button("Choose folder…")!.click();
    });
    expect(pickDirectory).toHaveBeenCalledWith({
      title: "Extract to",
      startIn: { root: "home", path: "docs" },
    });
    expect(document.querySelector('[data-testid="extract-dest"]')!.textContent).toContain("elsewhere");
  });
});

describe("File Manager dropping many files", () => {
  it("sends each file and lists the folder once when all have settled, naming the one that failed", async () => {
    const get = vi.fn(answer);
    const post = vi.fn(async (url: string, form: FormData) => {
      if (url !== "/files/upload") return { data: {}, status: 200, headers: {} };
      if (form.get("path") === "two.txt") throw new Error("disk full");
      return { data: {}, status: 200, headers: {} };
    });
    await renderFileManager({ get, post });
    const listings = () => get.mock.calls.filter(([url]) => url === "/files").length;
    const before = listings();
    const input = container.querySelector<HTMLInputElement>('input[type="file"]')!;
    const files = ["one.txt", "two.txt", "three.txt"].map((n) => new File(["x"], n, { type: "text/plain" }));
    Object.defineProperty(input, "files", { configurable: true, value: files });
    await act(async () => {
      input.dispatchEvent(new Event("change", { bubbles: true }));
      await new Promise((r) => setTimeout(r, 20));
    });
    expect(post.mock.calls.filter(([url]) => url === "/files/upload")).toHaveLength(3);
    expect(listings() - before).toBe(1);
    expect(container.textContent).toContain("Could not upload 1 file: two.txt.");
  });
});

describe("the clipboard two windows of Files share", () => {
  const settle = () => act(async () => new Promise((r) => setTimeout(r, 20)));
  type Sent = { root: string; from: string; to: string; numbered?: boolean };
  let post: ReturnType<typeof vi.fn<(url: string, body: Sent) => Promise<unknown>>>;
  let get: ReturnType<typeof vi.fn<typeof answer>>;
  let one: HTMLElement;
  let two: HTMLElement;

  /** The first window shows the home folder, the second one `docs`, or the folder given. */
  async function open(second: { navigatePath: string; root: string } = { navigatePath: "docs", root: "home" }) {
    const windows = [fakeSystem({ get, post }), fakeSystem({ get, post, intent: second })];
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    await act(async () =>
      root.render(
        <QueryClientProvider client={client}>
          {windows.map((system, i) => (
            <section key={i}>
              <SystemProvider system={system}>
                <FileManager windowId={`w${i}`} />
              </SystemProvider>
            </section>
          ))}
        </QueryClientProvider>,
      ),
    );
    await settle();
    [one, two] = container.querySelectorAll<HTMLElement>("section");
  }

  const listing = (win: HTMLElement) => win.querySelector<HTMLElement>("[data-fm-listing]")!;
  const entry = (win: HTMLElement, name: string) =>
    [...listing(win).querySelectorAll<HTMLElement>("*")].find(
      (el) => el.childElementCount === 0 && el.textContent === name,
    )!;
  const key = async (el: HTMLElement, letter: string) => {
    act(() => void el.dispatchEvent(new KeyboardEvent("keydown", { key: letter, ctrlKey: true, bubbles: true })));
    await settle();
  };
  const take = async (win: HTMLElement, name: string, letter: "c" | "x") => {
    act(() => entry(win, name).click());
    await key(entry(win, name), letter);
  };
  const pasteButton = (win: HTMLElement) =>
    [...win.querySelectorAll("button")].find((b) => b.textContent?.startsWith("Paste"));
  const sent = () => post.mock.calls.map(([url, { from, to, numbered }]) => [url, from, to, numbered]);

  beforeEach(() => {
    fileClipboard.clear();
    post = vi.fn(async () => ({ data: {}, status: 201, headers: {} }));
    get = vi.fn(answer);
  });

  it("copies in one and pastes in the other; in its own folder a copy gets a number, each time", async () => {
    await open();
    await take(one, "a.txt", "c");
    expect(pasteButton(two)?.textContent).toBe("Paste (copy: a.txt)");
    await key(listing(two), "v");
    await key(listing(one), "v");
    await key(listing(one), "v");
    expect(sent()).toEqual([
      ["/files/copy", "a.txt", "docs/a.txt", undefined],
      ["/files/copy", "a.txt", "a.txt", true],
      ["/files/copy", "a.txt", "a.txt", true],
    ]);
    expect(container.textContent).not.toContain("already here");
  });

  it("cuts in one and pastes in the other, once: a second paste has nothing", async () => {
    await open();
    await take(one, "a.txt", "x");
    get.mockClear();
    await key(listing(two), "v");
    const read = (get.mock.calls as unknown as [string, { params: { path: string } }][])
      .filter(([url]) => url === "/files")
      .map(([, { params }]) => params.path);
    expect(read).toEqual(expect.arrayContaining(["", "docs"]));
    await key(listing(two), "v");
    await key(listing(one), "v");
    expect(sent()).toEqual([["/files/move", "a.txt", "docs/a.txt", undefined]]);
    expect(pasteButton(one)).toBeUndefined();
    expect(pasteButton(two)).toBeUndefined();
  });

  it("cut and paste in one folder does nothing and says so", async () => {
    await open();
    await take(one, "a.txt", "x");
    await key(listing(one), "v");
    expect(sent()).toEqual([]);
    expect(one.textContent).toContain("“a.txt” is already here.");
    expect(pasteButton(one)?.textContent).toBe("Paste (move: a.txt)");
  });

  it("names a cut file that is gone, and keeps it on the clipboard", async () => {
    post.mockRejectedValue(new Error("Source not found"));
    await open();
    await take(one, "a.txt", "x");
    await key(listing(two), "v");
    expect(two.textContent).toContain("Could not move “a.txt”.");
    expect(fileClipboard.get()).toEqual({ root: "home", mode: "cut", entries: [{ name: "a.txt", path: "a.txt" }] });
  });

  it.each([
    ["c", "copy"],
    ["x", "move"],
  ] as const)("says that the name is taken, with Ctrl+%s, a %s", async (letter, mode) => {
    post.mockRejectedValue({ response: { data: { message: "Destination already exists" } } });
    await open();
    await take(one, "a.txt", letter);
    await key(listing(two), "v");
    expect(two.textContent).toContain('"a.txt" already exists here.');
    expect(fileClipboard.get()?.entries).toEqual([{ name: "a.txt", path: "a.txt" }]);
    expect(pasteButton(two)?.textContent).toBe(`Paste (${mode}: a.txt)`);
  });

  it("can't be pasted in Notes, and a window that goes there and back still has it", async () => {
    await open({ navigatePath: "", root: "notes" });
    await take(one, "a.txt", "c");
    expect(pasteButton(two)?.disabled).toBe(true);
    await key(listing(two), "v");
    expect(sent()).toEqual([]);
    const place = (name: string) => [...one.querySelectorAll("button")].find((b) => b.textContent?.trim() === name)!;
    act(() => place("Notes").click());
    await settle();
    expect(pasteButton(one)?.disabled).toBe(true);
    act(() => place("Home").click());
    await settle();
    expect(pasteButton(one)?.disabled).toBe(false);
  });
});

describe("File Manager uploading over files that are there", () => {
  const NOTES = { intent: { navigatePath: "", root: "notes" } };
  const dialog = () => document.querySelector('[role="alertdialog"], [role="dialog"]');
  const button = (name: string) =>
    [...document.querySelectorAll("button")].find(
      (b) => b.textContent?.trim() === name || b.getAttribute("aria-label") === name,
    );
  const settle = () => new Promise((r) => setTimeout(r, 20));

  async function choose(names: string[]) {
    const input = container.querySelector<HTMLInputElement>('input[type="file"]')!;
    const files = names.map((n) => new File(["x"], n, { type: "text/plain" }));
    Object.defineProperty(input, "files", { configurable: true, value: files });
    await act(async () => {
      input.dispatchEvent(new Event("change", { bubbles: true }));
      await settle();
    });
  }

  async function press(name: string) {
    await act(async () => {
      button(name)!.click();
      await settle();
    });
  }

  it.each<[string, FakeOpts, string[], string]>([
    ["one file", {}, ["a.txt"], '"a.txt" already exists here. The old one goes to the Trash.'],
    [
      "two files",
      {},
      ["a.txt", "b.txt", "c.txt"],
      "2 files already exist here. The old ones go to the Trash: a.txt, b.txt.",
    ],
    ["one file in Notes", NOTES, ["a.txt"], '"a.txt" already exists here. Uploading replaces it.'],
    ["two files in Notes", NOTES, ["a.txt", "b.txt"], "2 files already exist here and will be replaced: a.txt, b.txt."],
  ])("says where the old one goes: %s", async (_what, opts, names, words) => {
    await renderFileManager({ ...opts, post: vi.fn(async () => ({ data: {}, status: 201, headers: {} })) });
    await choose(names);
    expect(dialog()?.textContent).toContain(words);
    await press("Cancel");
  });

  it("asks for the Trash with every file, also for a name it did not see, and reads the Trash again", async () => {
    const get = vi.fn(answer);
    const post = vi.fn(async (_url: string, _form: FormData) => ({ data: {}, status: 201, headers: {} }));
    await renderFileManager({ get, post, staleTime: 30_000 });
    const looks = () => get.mock.calls.filter(([url]) => url === "/files/trash").length;
    await press("Trash");
    expect(looks()).toBe(1);
    await press("Close");
    await choose(["a.txt", "new.txt"]);
    await press("Replace");
    expect(post.mock.calls.map(([url, form]) => [url, form.get("path"), form.get("replaced")])).toEqual([
      ["/files/upload", "a.txt", "trash"],
      ["/files/upload", "new.txt", "trash"],
    ]);
    await press("Trash");
    expect(looks()).toBe(2);
  });
});

describe("File Manager on a phone and by touch", () => {
  const PHONE = "(max-width: 599px)";
  const TOUCH_ONLY = "(hover: none) and (pointer: coarse)";
  const DOCUMENTS: FsEntry = {
    name: "Documents",
    path: "Documents",
    type: "directory",
    size: 4096,
    modifiedAt: "2026-11-02T10:00:00Z",
  };
  const withFolder = vi.fn(async (url: string, cfg?: { params?: { path?: string } }) => ({
    data: url !== "/files" ? [] : cfg?.params?.path ? ENTRIES : [DOCUMENTS, ...ENTRIES],
    status: 200,
    headers: {},
  }));
  const wait = (ms: number) => act(async () => new Promise((r) => setTimeout(r, ms)));

  function emulate(...matching: string[]) {
    window.matchMedia = ((query: string) => ({
      matches: matching.includes(query),
      media: query,
      addEventListener: () => {},
      removeEventListener: () => {},
    })) as unknown as typeof window.matchMedia;
  }

  afterEach(() => {
    delete (window as { matchMedia?: unknown }).matchMedia;
  });

  const rowOf = (name: string) =>
    [...container.querySelectorAll("tr")].find((tr) => tr.textContent?.includes(name)) as HTMLTableRowElement;
  const status = () =>
    [...container.querySelectorAll("span")].find((s) => /^\d+ items?/.test(s.textContent ?? ""))?.textContent ?? "";
  const toolbarButton = (name: string) =>
    [...container.querySelectorAll<HTMLButtonElement>("button")].find(
      (b) => b.getAttribute("aria-label") === name || b.textContent?.trim() === name,
    );

  function click(el: Element, detail = 1) {
    act(() => {
      el.dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true, detail }));
    });
  }

  it("under 600 px keeps the places out of the window and opens them in a sheet from Places", async () => {
    emulate(PHONE);
    await renderFileManager({ get: withFolder });
    expect(rowOf("Documents")).toBeDefined();
    expect(container.querySelector('[aria-label="Expand"]')).toBeNull();
    act(() => toolbarButton("Places")!.click());
    await wait(50);
    const sheet = document.querySelector('[role="dialog"]')!;
    expect(sheet.textContent).toContain("Places");
    const folder = [...sheet.querySelectorAll("button")].find((b) => b.textContent === "Documents")!;
    act(() => folder.click());
    await wait(50);
    expect(withFolder).toHaveBeenCalledWith("/files", { params: { root: "home", path: "Documents" } });
  });

  it("under 600 px shows a row's size and date on a second line under its name", async () => {
    emulate(PHONE);
    await renderFileManager();
    const nameCell = [...rowOf("a.txt").cells].find((td) => td.textContent?.includes("a.txt"))!;
    expect(nameCell.textContent).toContain("3 B · Nov 3, 2026");
  });

  it("under 600 px keeps Places, Home, New Folder and Upload, and folds the rest into More", async () => {
    emulate(PHONE);
    await renderFileManager();
    for (const name of ["Places", "Home", "New Folder", "Upload"]) expect(toolbarButton(name)).toBeDefined();
    expect(toolbarButton("Refresh")).toBeUndefined();
    act(() => toolbarButton("More")!.click());
    await wait(20);
    const moreLabels = [...document.querySelectorAll('[role^="menuitem"]')].map((i) => i.textContent?.trim());
    expect(moreLabels).toEqual(expect.arrayContaining(["Trash", "Refresh", "Show hidden files", "Icons view"]));
  });

  it("with a mouse, a click selects a row and does not open it", async () => {
    const openApp = vi.fn(() => "w2");
    await renderFileManager({ openApp });
    click(rowOf("a.txt"));
    expect(openApp).not.toHaveBeenCalled();
    expect(status()).toContain("1 selected");
  });

  it("on a touch-only screen a tap opens a row, and the second tap of a double tap opens nothing", async () => {
    emulate(TOUCH_ONLY);
    const openApp = vi.fn(() => "w2");
    await renderFileManager({ openApp });
    click(rowOf("a.txt"));
    expect(openApp).toHaveBeenCalledExactlyOnceWith("notepad", { openPath: "a.txt", root: "home" });
    click(rowOf("b.txt"), 2);
    act(() => {
      rowOf("b.txt").dispatchEvent(new MouseEvent("dblclick", { bubbles: true }));
    });
    expect(openApp).toHaveBeenCalledTimes(1);
  });

  it("on a touch-only screen a long press selects the row and opens its menu", async () => {
    emulate(TOUCH_ONLY);
    await renderFileManager();
    const press = new MouseEvent("pointerdown", { bubbles: true, cancelable: true, clientX: 40, clientY: 60 });
    Object.defineProperty(press, "pointerType", { value: "touch" });
    act(() => {
      rowOf("b.txt").cells[1].dispatchEvent(press);
    });
    await wait(550);
    expect(menuLabels()).toEqual(expect.arrayContaining(["Rename", "Copy", "Cut", "Delete"]));
    expect(status()).toContain("1 selected");
  });
});

describe("File Manager opening a launcher", () => {
  const LAUNCHERS: Record<string, string> = {
    "Desktop/notepad.desktop": "[Desktop Entry]\nType=Application\nName=Notepad\nX-Imbatranim-App=notepad\n",
    "Desktop/firefox.desktop": "[Desktop Entry]\nType=Application\nName=Firefox\nExec=firefox %u\n",
  };
  const entries: FsEntry[] = Object.keys(LAUNCHERS).map((path) => ({
    name: path.slice("Desktop/".length),
    path,
    type: "file",
    size: 60,
    modifiedAt: "2026-12-04T10:00:00Z",
  }));
  const get = vi.fn(async (url: string, cfg?: { params?: { path?: string } }) => ({
    data: url === "/files" ? entries : url === "/files/content" ? { content: LAUNCHERS[cfg?.params?.path ?? ""] } : [],
    status: 200,
    headers: {},
  }));

  async function open(name: string, opts: FakeOpts) {
    await renderFileManager({ get, ...opts });
    const row = [...container.querySelectorAll("tr")].find((tr) => tr.textContent?.includes(name));
    await act(async () => {
      row?.dispatchEvent(new MouseEvent("dblclick", { bubbles: true }));
      await new Promise((r) => setTimeout(r, 0));
    });
  }

  it("opens the app a launcher names, not a text editor", async () => {
    const openApp = vi.fn(() => "w2");
    await open("notepad.desktop", { openApp, openerName: (id) => (id === "notepad" ? "Notepad" : null) });
    expect(openApp).toHaveBeenCalledExactlyOnceWith("notepad");
  });

  it("opens any other desktop entry as text, as before", async () => {
    const openApp = vi.fn(() => "w2");
    await open("firefox.desktop", { openApp, openerName: () => "Notepad" });
    expect(openApp).toHaveBeenCalledExactlyOnceWith("notepad", { openPath: "Desktop/firefox.desktop", root: "home" });
  });

  it("opens a launcher as text when its app is not installed", async () => {
    const openApp = vi.fn(() => "w2");
    await open("notepad.desktop", { openApp, openerName: () => null });
    expect(openApp).toHaveBeenCalledExactlyOnceWith("notepad", { openPath: "Desktop/notepad.desktop", root: "home" });
  });
});

describe("File Manager previewing a text file", () => {
  /** What the server answers for a file, and how the pane shows it. */
  async function preview(
    answered: { content: string; utf8?: boolean },
    read: SystemHandle["fs"]["read"],
    name = "b.txt",
  ) {
    const files = [{ ...ENTRIES[0], name, path: name }];
    const get = vi.fn(async (url: string) => ({
      data: url === "/files/content" ? answered : files,
      status: 200,
      headers: {},
    }));
    await renderFileManager({ get, read });
    act(() => void container.querySelector<HTMLElement>('[aria-label="Show preview pane"]')!.click());
    act(() => void container.querySelector<HTMLElement>(`[data-entry-path="${name}"]`)!.click());
    await vi.waitFor(async () => {
      await act(() => new Promise((r) => setTimeout(r, 0)));
      expect(container.querySelector("pre")).not.toBeNull();
    });
    const requests = get.mock.calls.filter(([url]) => url === "/files/content").length;
    return { shown: container.querySelector("pre")?.textContent, requests };
  }

  // "Şedinţă" in windows-1250.
  const old = Uint8Array.from([0xaa, 0x65, 0x64, 0x69, 0x6e, 0xfe, 0xe3]).buffer;
  const lossy = { content: "\uFFFDedin\uFFFD\uFFFD", utf8: false };

  it("reads an old one from its bytes", async () => {
    const read = vi.fn(async () => old);
    expect(await preview(lossy, read)).toEqual({ shown: "Şedinţă", requests: 1 });
    expect(read).toHaveBeenCalledExactlyOnceWith("home", "b.txt");
  });

  it.each([
    ["a server that says so", true],
    ["an older server that doesn't say", undefined],
  ])("reads a UTF-8 one once, from %s", async (_server, utf8) => {
    const read = vi.fn(async () => old);
    expect(await preview({ content: "Ședință", utf8 }, read)).toEqual({ shown: "Ședință", requests: 1 });
    expect(read).not.toHaveBeenCalled();
  });

  it.each(["film.srt", "film.vtt", "FILM.SRT"])("shows the text of a subtitle file, %s", async (name) => {
    const content = "00:01.000 --> 00:02.500\nBună ziua.";
    expect(await preview({ content }, async () => old, name)).toEqual({ shown: content, requests: 1 });
  });

  it("shows the server's text when the bytes can't be read", async () => {
    const shown = await preview(lossy, async () => Promise.reject(new Error("gone")));
    expect(shown).toEqual({ shown: lossy.content, requests: 1 });
  });
});

describe("under an icon theme", () => {
  const asked = () => [...container.querySelectorAll("img")].map((img) => img.getAttribute("src")).sort();
  const fileIconUrl = (names: readonly string[], size: number) => `/icon/${size}/${names[0]}`;
  const press = (label: string) =>
    act(() => void container.querySelector<HTMLElement>(`[aria-label="${label}"]`)!.click());

  it("the list and the preview ask the theme once each, in the size they draw", async () => {
    const files = [...ENTRIES, { ...ENTRIES[0], name: "one.pdf", path: "one.pdf" }];
    const get = vi.fn(async (url: string) => ({ data: url === "/files" ? files : [], status: 200, headers: {} }));
    await renderFileManager({ fileIconUrl, get });
    expect(asked()).toEqual(["/icon/16/application-pdf", "/icon/16/text-plain"]);
    press("Show preview pane");
    act(() => void container.querySelector<HTMLElement>('[data-entry-path="one.pdf"]')!.click());
    await act(() => new Promise((r) => setTimeout(r, 200)));
    expect(asked()).toEqual(["/icon/16/application-pdf", "/icon/16/text-plain", "/icon/40/application-pdf"]);
  });

  it("the grid asks in the grid's size", async () => {
    await renderFileManager({ fileIconUrl });
    press("Switch to icons view");
    expect(asked()).toEqual(["/icon/32/text-plain"]);
  });
});

describe("a folder that changed while another window was in front", () => {
  const DOCS: FsEntry = { name: "docs", path: "docs", type: "directory", size: 4096, modifiedAt: "" };
  const DEEP: FsEntry = { name: "deep", path: "docs/deep", type: "directory", size: 4096, modifiedAt: "" };
  const NEW: FsEntry = { name: "new.txt", path: "new.txt", type: "file", size: 1, modifiedAt: "2026-11-03T10:00:00Z" };
  const DESKTOP = { queries: { retry: false, staleTime: 30_000 } };

  let folders: Record<string, FsEntry[]>;
  let client: QueryClient;
  let toFront: Record<string, () => void>;
  let get: ReturnType<typeof vi.fn<(url: string, config?: { params?: { path?: string } }) => Promise<unknown>>>;

  const listed = (path = "") =>
    get.mock.calls.filter(([url, config]) => url === "/files" && (config?.params?.path ?? "") === path).length;
  /** Lets every answer that is ready arrive and be drawn. */
  const quiet = async () => {
    for (let i = 0; i < 5; i++) await act(async () => new Promise((r) => setTimeout(r)));
  };
  /** The windows with these ids, over the one store of lists that the desktop's windows share. */
  const windows = async (...ids: string[]) => {
    act(() =>
      root.render(
        <QueryClientProvider client={client}>
          {ids.map((id) => (
            <section key={id} data-window={id}>
              <SystemProvider system={systems[id]}>
                <FileManager windowId={id} />
              </SystemProvider>
            </section>
          ))}
        </QueryClientProvider>,
      ),
    );
    await quiet();
  };
  let systems: Record<string, SystemHandle>;
  const system = (id: string, intent?: unknown) =>
    fakeSystem({
      get,
      intent,
      on: ((event: string, changed: () => void) => {
        if (event === "focus") toFront[id] = changed;
        return () => {};
      }) as SystemHandle["on"],
    });
  const rows = (id: string) =>
    [...container.querySelectorAll<HTMLElement>(`[data-window="${id}"] tr[data-entry-path]`)].map(
      (row) => row.dataset.entryPath,
    );
  const row = (id: string, path: string) =>
    container.querySelector<HTMLElement>(`[data-window="${id}"] tr[data-entry-path="${path}"]`)!;
  const selected = (id: string) =>
    [...container.querySelectorAll<HTMLElement>(`[data-window="${id}"] tr.bg-primary-container`)].map(
      (el) => el.dataset.entryPath,
    );

  beforeEach(() => {
    folders = { "": [DOCS, ...ENTRIES], docs: [DEEP], "docs/deep": [] };
    client = new QueryClient({ defaultOptions: DESKTOP });
    toFront = { one: () => {}, two: () => {} };
    get = vi.fn(async (url, config) => ({
      data: url === "/files" ? folders[config?.params?.path ?? ""] : url === "/archive/list" ? LISTING : [],
      status: 200,
      headers: {},
    }));
    systems = { one: system("one"), two: system("two") };
  });

  it("is read again when its window comes to the front, once", async () => {
    await windows("one");
    expect([rows("one"), listed()]).toEqual([["docs", "a.txt", "b.txt"], 1]);
    folders[""] = [...folders[""], NEW];
    act(() => toFront.one());
    await quiet();
    expect([rows("one"), listed()]).toEqual([["docs", "a.txt", "b.txt", "new.txt"], 2]);
  });

  it("is read again for a second window that opens on it", async () => {
    await windows("one");
    folders[""] = [...folders[""], NEW];
    await windows("one", "two");
    expect([rows("two"), listed()]).toEqual([["docs", "a.txt", "b.txt", "new.txt"], 2]);
  });

  it("keeps the selected rows when the answer comes, the same list or a longer one", async () => {
    await windows("one");
    act(() => row("one", "b.txt").click());
    expect(selected("one")).toEqual(["b.txt"]);
    act(() => toFront.one());
    await quiet();
    expect(selected("one")).toEqual(["b.txt"]);
    folders[""] = [NEW, ...folders[""]];
    act(() => toFront.one());
    await quiet();
    expect([rows("one").length, selected("one")]).toEqual([4, ["b.txt"]]);
  });

  it("is not asked for twice when the window comes to the front while the list is being read", async () => {
    await windows("one");
    const answers: (() => void)[] = [];
    get.mockImplementation((_url, config) => {
      const data = folders[config?.params?.path ?? ""];
      return new Promise((resolve) => answers.push(() => resolve({ data, status: 200, headers: {} })));
    });
    act(() => toFront.one());
    act(() => toFront.one());
    await quiet();
    expect([listed(), answers.length]).toEqual([2, 1]);
    answers[0]();
    await quiet();
    expect(rows("one")).toEqual(["docs", "a.txt", "b.txt"]);
  });

  it("is asked for once when it is opened, and not by a click on a row", async () => {
    await windows("one");
    act(() => row("one", "a.txt").click());
    act(() => row("one", "docs").click());
    await quiet();
    expect([listed(), listed("docs")]).toEqual([1, 0]);
    act(() => void row("one", "docs").dispatchEvent(new MouseEvent("dblclick", { bubbles: true })));
    await quiet();
    expect([rows("one"), listed(), listed("docs")]).toEqual([["docs/deep"], 1, 1]);
  });

  it("is asked for once when a window opens deep inside the tree", async () => {
    systems.one = system("one", { navigatePath: "docs/deep", root: "home" });
    await windows("one");
    expect([listed(), listed("docs"), listed("docs/deep")]).toEqual([1, 1, 1]);
  });

  it("asks for nothing when a window that shows an archive comes to the front", async () => {
    systems.one = system("one", { openPath: "old.zip", root: "home" });
    await windows("one");
    expect(container.textContent).toContain("top.txt");
    const before = get.mock.calls.length;
    act(() => toFront.one());
    await quiet();
    expect(get.mock.calls.length).toBe(before);
  });
});
