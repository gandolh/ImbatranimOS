// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { QueryClientProvider } from "@tanstack/react-query";
import { FileConflictError, queryClient, SystemProvider, type SystemHandle } from "@imbatranim/ui";
import { NoteEditor } from "./NoteEditor";
import { useNotepadStore } from "../store/notepadStore";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
Element.prototype.getAnimations ??= () => [];
globalThis.ResizeObserver ??= class {
  observe() {}
  unobserve() {}
  disconnect() {}
};

type Disk = { content: string; version: string; utf8?: boolean; bytes?: number[] };

let container: HTMLDivElement;
let root: Root;
let disk: Disk;
let readFails: boolean;
let put: ReturnType<typeof vi.fn>;

const conflict = (current: string) =>
  Object.assign(new Error("Request failed with status code 409"), {
    response: { status: 409, data: { statusCode: 409, current } },
  });

let listing: (path: string) => Promise<{ name: string; type: "file" | "directory" }[]>;
let upload: ReturnType<typeof vi.fn>;
let pickSave: ReturnType<typeof vi.fn>;
let notify: ReturnType<typeof vi.fn>;
let pickOpen: ReturnType<typeof vi.fn>;

const failed = (status: number) =>
  Object.assign(new Error(`Request failed with status code ${status}`), {
    response: { status, data: { statusCode: status } },
  });

function makeSystem(): SystemHandle {
  return {
    http: {
      get: async (url: string, opts?: { params?: { path?: string } }) =>
        url === "/files"
          ? { data: await listing(opts?.params?.path ?? ""), status: 200, headers: {} }
          : readFails
            ? Promise.reject(failed(502))
            : { data: { path: "notes.txt", ...disk }, status: 200, headers: {} },
      put,
    },
    fs: {
      readWithVersion: async () => ({ bytes: new Uint8Array(disk.bytes!).buffer, version: disk.version }),
      upload,
      pickSave,
      pickOpen,
      recordRecent: vi.fn(),
      downloadUrl: (root: string, path: string) => `/download/${root}/${path}`,
    },
    notify,
    window: {
      setTitle: vi.fn(),
      onCloseRequest: () => () => undefined,
      isFocused: () => true,
    },
  } as unknown as SystemHandle;
}

const settle = () => act(async () => new Promise((r) => setTimeout(r, 0)));

async function mount(path = "notes.txt", onBack = () => {}) {
  await act(async () => {
    root.render(
      <QueryClientProvider client={queryClient}>
        <SystemProvider system={makeSystem()}>
          <NoteEditor windowId="w1" doc={{ root: "home", path }} onBack={onBack} />
        </SystemProvider>
      </QueryClientProvider>,
    );
  });
  await settle();
}

const textarea = () => container.querySelector("textarea")!;

function type(value: string) {
  const setter = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value")!.set!;
  act(() => {
    setter.call(textarea(), value);
    textarea().dispatchEvent(new Event("input", { bubbles: true }));
  });
}

function button(text: string, which: "first" | "last" = "first"): HTMLButtonElement {
  const all = [...document.querySelectorAll("button")].filter((b) => b.textContent?.trim() === text);
  const found = all.at(which === "first" ? 0 : -1);
  if (!found) throw new Error(`button "${text}" not found`);
  return found;
}

async function click(text: string, which?: "first" | "last") {
  await act(async () => {
    button(text, which).click();
  });
  await settle();
}

const dialogOpen = () =>
  [...document.querySelectorAll('[role="dialog"]:not([data-closed])')].some((d) =>
    d.textContent!.includes("changed on disk since you opened it"),
  );

async function saveOverExternalChange() {
  await mount();
  type("mine");
  disk = { content: "theirs\nterminal", version: "v2" };
  put.mockRejectedValueOnce(conflict("v2"));
  await click("Save");
}

beforeEach(() => {
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
  disk = { content: "theirs", version: "v1" };
  readFails = false;
  listing = async () => [];
  upload = vi.fn(async () => ({ version: "v-new" }));
  pickSave = vi.fn(async () => null);
  pickOpen = vi.fn(async () => null);
  notify = vi.fn();
  put = vi.fn(async (_url: string, body: { path: string; content: string }) => ({
    data: { path: body.path, version: `saved-${body.content}` },
    status: 200,
    headers: {},
  }));
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
  queryClient.clear();
});

describe("a save over a file that changed on disk", () => {
  it("sends the version it read, and asks on a 409", async () => {
    await saveOverExternalChange();
    expect(put).toHaveBeenCalledTimes(1);
    expect(put.mock.calls[0][1]).toMatchObject({ content: "mine", expected: "v1" });
    expect(dialogOpen()).toBe(true);
  });

  it("Overwrite writes mine without a precondition", async () => {
    await saveOverExternalChange();
    await click("Overwrite");
    expect(put).toHaveBeenCalledTimes(2);
    expect(put.mock.calls[1][1]).toMatchObject({ content: "mine", expected: undefined });
    expect(dialogOpen()).toBe(false);
    expect(textarea().value).toBe("mine");
    expect(button("Save").disabled).toBe(true);
  });

  it("Reload from disk discards mine and shows the file as it is now", async () => {
    await saveOverExternalChange();
    await click("Reload from disk");
    expect(put).toHaveBeenCalledTimes(1);
    expect(textarea().value).toBe("theirs\nterminal");
    expect(button("Save").disabled).toBe(true);

    type("theirs\nterminal\nmine");
    await click("Save");
    expect(put.mock.calls[1][1]).toMatchObject({ expected: "v2" });
  });

  it("Cancel writes nothing and keeps my text", async () => {
    await saveOverExternalChange();
    await click("Cancel");
    expect(put).toHaveBeenCalledTimes(1);
    expect(dialogOpen()).toBe(false);
    expect(textarea().value).toBe("mine");
    expect(button("Save").disabled).toBe(false);
  });

  it("a save after a save sends the version the first one wrote", async () => {
    await mount();
    type("one");
    await click("Save");
    type("two");
    await click("Save");
    expect(put.mock.calls[1][1]).toMatchObject({ content: "two", expected: "saved-one" });
  });
});

describe("the first save of a new note", () => {
  it("keeps what is typed while it is under way, as unsaved text of the file it made", async () => {
    pickSave = vi.fn(async () => ({ root: "home", path: "Documents/new.txt" }));
    const answer = { data: { path: "Documents/new.txt", version: "v-first" }, status: 200, headers: {} };
    let written!: () => void;
    put.mockReturnValueOnce(new Promise((resolve) => (written = () => resolve(answer))));
    readFails = true;
    useNotepadStore.getState().setEditor("w1", { root: "home", path: "untitled.txt", isNew: true });
    const system = makeSystem();
    function Opened() {
      return <NoteEditor windowId="w1" doc={useNotepadStore((s) => s.editorMap.w1)} onBack={() => {}} />;
    }
    await act(async () => {
      root.render(
        <QueryClientProvider client={queryClient}>
          <SystemProvider system={system}>
            <Opened />
          </SystemProvider>
        </QueryClientProvider>,
      );
    });
    await settle();
    type("one");
    await click("Save");
    type("one two");
    readFails = false;
    disk = { content: "one", version: "v-first" };
    await act(async () => written());
    await settle();
    expect(textarea().value).toBe("one two");
    expect(button("Save").disabled).toBe(false);
    await click("Save");
    expect(put.mock.calls[1][1]).toMatchObject({
      path: "Documents/new.txt",
      content: "one two",
      expected: "v-first",
    });
  });
});

describe("a new note that is left during its first save", () => {
  it("does not bring the window back from the file opened since", async () => {
    pickSave = vi.fn(async () => ({ root: "home", path: "Documents/new.txt" }));
    const answer = { data: { path: "Documents/new.txt", version: "v-first" }, status: 200, headers: {} };
    let written!: () => void;
    put.mockReturnValueOnce(new Promise((resolve) => (written = () => resolve(answer))));
    useNotepadStore.getState().setEditor("w1", { root: "home", path: "untitled.txt", isNew: true });
    const system = makeSystem();
    function Window() {
      const doc = useNotepadStore((s) => s.editorMap.w1);
      const clear = useNotepadStore((s) => s.clearEditor);
      return doc ? <NoteEditor windowId="w1" doc={doc} onBack={() => clear("w1")} /> : null;
    }
    await act(async () => {
      root.render(
        <QueryClientProvider client={queryClient}>
          <SystemProvider system={system}>
            <Window />
          </SystemProvider>
        </QueryClientProvider>,
      );
    });
    await settle();
    type("one");
    await click("Save");
    await act(async () => container.querySelector<HTMLButtonElement>('[title="Close this file"]')!.click());
    await settle();
    await click("Don't Save");
    await act(async () => useNotepadStore.getState().setEditor("w1", { root: "home", path: "notes.txt" }));
    await settle();
    type("typed in the other");
    await act(async () => written());
    await settle();
    expect(useNotepadStore.getState().editorMap.w1.path).toBe("notes.txt");
    expect(textarea().value).toBe("typed in the other");
  });
});

describe("the arrow that closes the file", () => {
  const onBack = vi.fn();
  const asking = () =>
    [...document.querySelectorAll('[role="dialog"]:not([data-closed])')].some((d) =>
      d.textContent!.includes("Do you want to save changes to"),
    );

  async function pressArrow() {
    await act(async () => {
      container.querySelector<HTMLButtonElement>('[title="Close this file"]')!.click();
    });
    await settle();
  }

  async function typeAndLeave() {
    onBack.mockClear();
    await mount("notes.txt", onBack);
    type("mine");
    await pressArrow();
  }

  it("closes at once when nothing is unsaved", async () => {
    onBack.mockClear();
    await mount("notes.txt", onBack);
    await pressArrow();
    expect(asking()).toBe(false);
    expect(onBack).toHaveBeenCalledTimes(1);
  });

  it("asks about one unsaved letter, and Cancel keeps the text", async () => {
    await typeAndLeave();
    expect(asking()).toBe(true);
    await click("Cancel");
    expect(asking()).toBe(false);
    expect(onBack).not.toHaveBeenCalled();
    expect(textarea().value).toBe("mine");
    expect(put).not.toHaveBeenCalled();
  });

  it("Don't Save closes without writing", async () => {
    await typeAndLeave();
    await click("Don't Save");
    expect(onBack).toHaveBeenCalledTimes(1);
    expect(put).not.toHaveBeenCalled();
  });

  it("Save writes the text, then closes", async () => {
    await typeAndLeave();
    await click("Save", "last");
    expect(put.mock.calls[0][1]).toMatchObject({ content: "mine" });
    expect(onBack).toHaveBeenCalledTimes(1);
  });

  it("a Save that fails leaves the file open with the text in it", async () => {
    put.mockRejectedValueOnce(failed(502));
    await typeAndLeave();
    await click("Save", "last");
    expect(put).toHaveBeenCalledTimes(1);
    expect(onBack).not.toHaveBeenCalled();
    expect(textarea().value).toBe("mine");
    expect(asking()).toBe(false);
  });

  it("Cancel on a file that changed on disk leaves it open", async () => {
    put.mockRejectedValueOnce(conflict("v2"));
    await typeAndLeave();
    await click("Save", "last");
    await click("Cancel");
    expect(onBack).not.toHaveBeenCalled();
    expect(textarea().value).toBe("mine");
  });

  it("a read that fails later does not take the text away", async () => {
    await saveOverExternalChange();
    readFails = true;
    await click("Reload from disk");
    const read = () => queryClient.getQueryState(["notes", "file", "home", "notes.txt"])?.status;
    // The read is tried twice, a second apart, before it counts as failed.
    await act(() => vi.waitFor(() => expect(read()).toBe("error"), { timeout: 5000 }));
    await settle();
    expect(textarea()?.value).toBe("mine");
  });
});

describe("the view a file opens in", () => {
  const pressed = (label: string) => container.querySelector(`[aria-label="${label}"]`)?.getAttribute("aria-checked");

  it("is split for a Markdown file, with the preview beside the editor", async () => {
    disk = { content: "# Title\n\ntext", version: "v1" };
    await mount("README.md");
    expect(pressed("Split view")).toBe("true");
    expect(textarea()).not.toBeNull();
    await vi.waitFor(() => expect(container.querySelector(".md-preview h1")?.textContent).toBe("Title"));
    expect(container.querySelector('[aria-label="Sync scrolling"]')).not.toBeNull();
  });

  it("is the editor alone for a text file, which has no split view", async () => {
    await mount("notes.txt");
    expect(pressed("Edit")).toBe("true");
    expect(container.querySelector('[aria-label="Split view"]')).toBeNull();
    expect(container.querySelector(".md-preview")).toBeNull();
    expect(container.querySelector('[aria-label="Outline"]')).toBeNull();
  });

  it("still previews a text file as Markdown on request", async () => {
    disk = { content: "# Heading", version: "v1" };
    await mount("notes.txt");
    await act(async () => {
      container.querySelector<HTMLButtonElement>('[aria-label="Preview as Markdown"]')!.click();
    });
    await vi.waitFor(() => expect(container.querySelector(".md-preview h1")?.textContent).toBe("Heading"));
  });

  it("lists the headings in the outline rail", async () => {
    disk = { content: "# One\n\n## Two", version: "v1" };
    await mount("README.md");
    await act(async () => {
      container.querySelector<HTMLButtonElement>('[aria-label="Outline"]')!.click();
    });
    const rail = [...container.querySelectorAll("button")].filter((b) =>
      ["One", "Two"].includes(b.textContent?.trim() ?? ""),
    );
    expect(rail).toHaveLength(2);
  });
});

describe("attaching an image to a note", () => {
  async function pasteImage(name = "image.png") {
    const bytes = new Uint8Array([137, 80, 78, 71]).buffer;
    const file = { name, type: "image/png", arrayBuffer: async () => bytes };
    const event = new Event("paste", { bubbles: true, cancelable: true });
    Object.defineProperty(event, "clipboardData", {
      value: { items: [{ type: "image/png", getAsFile: () => file }] },
    });
    await act(async () => {
      textarea().dispatchEvent(event);
    });
    await settle();
  }

  it("writes it into assets/ under a free name and links it, with no dialog", async () => {
    listing = async (path) => {
      if (path === "docs/assets") return [{ name: "image.png", type: "file" }];
      throw failed(404);
    };
    await mount("docs/note.md");
    await pasteImage();
    expect(upload).toHaveBeenCalledTimes(1);
    expect(upload.mock.calls[0].slice(0, 2)).toEqual(["home", "docs/assets/image-2.png"]);
    expect(pickSave).not.toHaveBeenCalled();
    expect(textarea().value).toContain("![image](assets/image-2.png)");
  });

  it("makes assets/ with the first image, and takes the next name when one is taken meanwhile", async () => {
    listing = async () => {
      throw failed(404);
    };
    upload.mockRejectedValueOnce(new FileConflictError("v1"));
    await mount("docs/note.md");
    await pasteImage();
    expect(upload.mock.calls.map((call) => call[1])).toEqual(["docs/assets/image.png", "docs/assets/image-2.png"]);
    expect(textarea().value).toContain("![image](assets/image-2.png)");
  });

  it("asks in the Save dialog when the window may not add to assets/", async () => {
    listing = async (path) => {
      if (path === "docs/assets") throw failed(403);
      return [{ name: "note.md", type: "file" }];
    };
    pickSave.mockResolvedValueOnce({ root: "home", path: "docs/image.png" });
    await mount("docs/note.md");
    await pasteImage();
    expect(pickSave).toHaveBeenCalledWith(
      expect.objectContaining({
        suggestedName: "image.png",
        startIn: { root: "home", path: "docs" },
      }),
    );
    expect(upload.mock.calls.map((call) => call[1])).toEqual(["docs/image.png"]);
    expect(textarea().value).toContain("![image](image.png)");
  });

  it("falls back to the dialog when the write itself is refused", async () => {
    listing = async () => [];
    upload.mockRejectedValueOnce(failed(403));
    await mount("docs/note.md");
    await pasteImage();
    expect(pickSave).toHaveBeenCalledTimes(1);
    expect(upload).toHaveBeenCalledTimes(1);
    expect(textarea().value).not.toContain("![image]");
  });
});

const NOT_UTF8 = "This file isn't UTF-8 text. You can read it here, but saving would damage it.";

const press = (init: KeyboardEventInit, on: EventTarget = window) =>
  act(async () => {
    on.dispatchEvent(new KeyboardEvent("keydown", { bubbles: true, cancelable: true, ...init }));
  });

const leavingAsks = () => {
  const event = new Event("beforeunload", { cancelable: true });
  window.dispatchEvent(event);
  return event.defaultPrevented;
};

/** The format toolbar acts on the press, so that the box keeps its selection. */
const mouseDown = (label: string) =>
  container.querySelector(`[aria-label="${label}"]`)!.dispatchEvent(new MouseEvent("mousedown", { bubbles: true }));

const written = () => (put.mock.calls.at(-1)![1] as { content: string }).content;

describe("a file that is not UTF-8", () => {
  // What a windows-1250 "Rețetă" reads as.
  const broken = {
    content: "Re\ufffdet\ufffd\r\n- [ ] one",
    version: "v1",
    utf8: false,
    // The same with a NUL at the end, which makes it no old text file.
    bytes: [0x52, 0x65, 0xfe, 0x65, 0x74, 0xe3, ...new TextEncoder().encode("\r\n- [ ] one"), 0],
  };

  it("is shown read-only under a line that says so, and Ctrl+S writes nothing", async () => {
    disk = broken;
    await mount();
    expect(container.textContent).toContain(NOT_UTF8);
    expect(textarea().readOnly).toBe(true);
    expect(textarea().value).toBe("Re\ufffdet\ufffd\n- [ ] one\u0000");
    expect(button("Save").disabled).toBe(true);
    await press({ key: "s", ctrlKey: true });
    await settle();
    expect(put).not.toHaveBeenCalled();
    expect(leavingAsks()).toBe(false);
  });

  it("closes with no question", async () => {
    const onBack = vi.fn();
    disk = broken;
    await mount("notes.txt", onBack);
    await act(async () => {
      container.querySelector<HTMLButtonElement>('[title="Close this file"]')!.click();
    });
    expect(onBack).toHaveBeenCalledTimes(1);
  });

  it("finds but does not replace", async () => {
    disk = broken;
    await mount();
    await press({ key: "h", ctrlKey: true }, textarea());
    expect(container.querySelector('[aria-label="Find"]')).not.toBeNull();
    expect(container.querySelector('[aria-label="Replace with"]')).toBeNull();
    expect(container.querySelector<HTMLButtonElement>('[aria-label="Toggle replace"]')!.disabled).toBe(true);
  });

  it("takes no formatting, task tick or pasted image in a Markdown file", async () => {
    listing = async () => [];
    disk = broken;
    await mount("docs/note.md");
    const bold = () => container.querySelector<HTMLButtonElement>('[aria-label="Bold"]')!;
    expect(bold().disabled).toBe(true);
    expect(container.querySelector<HTMLButtonElement>('[aria-label="Insert image"]')!.disabled).toBe(true);
    await press({ key: "b", ctrlKey: true }, textarea());
    await act(async () => {
      await vi.waitFor(() => expect(container.querySelector('input[type="checkbox"]')).not.toBeNull());
      container.querySelector<HTMLInputElement>('input[type="checkbox"]')!.click();
    });
    const event = new Event("paste", { bubbles: true, cancelable: true });
    const file = { name: "a.png", type: "image/png", arrayBuffer: async () => new ArrayBuffer(4) };
    Object.defineProperty(event, "clipboardData", { value: { items: [{ type: "image/png", getAsFile: () => file }] } });
    await act(async () => void textarea().dispatchEvent(event));
    await settle();
    expect(upload).not.toHaveBeenCalled();
    expect(textarea().value).toBe("Re\ufffdet\ufffd\n- [ ] one\u0000");
  });

  it("is not written by an image chosen in a picker that was open while the file changed", async () => {
    disk = { content: "# Title", version: "v1", utf8: true };
    let choose!: (choice: { root: string; path: string }) => void;
    pickOpen = vi.fn(() => new Promise((resolve) => (choose = resolve)));
    await mount("docs/note.md");
    await act(async () => void mouseDown("Insert image"));
    disk = { ...broken, version: "v2" };
    await act(async () => void (await queryClient.invalidateQueries()));
    await settle();
    await act(async () => choose({ root: "home", path: "docs/a.png" }));
    await settle();
    expect(button("Save").disabled).toBe(true);
    await press({ key: "s", ctrlKey: true });
    await settle();
    expect(put).not.toHaveBeenCalled();
    expect(leavingAsks()).toBe(false);
  });

  it("is what a reload from disk shows when the file has turned into one", async () => {
    await saveOverExternalChange();
    disk = { ...broken, version: "v3" };
    await click("Reload from disk");
    expect(textarea().readOnly).toBe(true);
    expect(container.textContent).toContain(NOT_UTF8);
  });
});

describe("the line endings and the byte order mark", () => {
  async function save(on: string, typed: string) {
    disk = { content: on, version: "v1", utf8: true };
    await mount("run.bat");
    expect(button("Save").disabled).toBe(true);
    type(typed);
    await click("Save");
    return written();
  }

  it("keeps Windows line breaks", async () => {
    expect(await save("@echo off\r\necho a\r\n", "@echo off\necho b\n")).toBe("@echo off\r\necho b\r\n");
    expect(textarea().value).toBe("@echo off\necho b\n");
    expect(button("Save").disabled).toBe(true);
  });

  it("writes Windows ones when most are", async () => {
    expect(await save("a\r\nb\r\nc\nd", "a\nb\nc\nD")).toBe("a\r\nb\r\nc\r\nD");
  });

  it("writes Unix ones when most are", async () => {
    expect(await save("a\nb\nc\r\nd", "a\nb\nc\nD")).toBe("a\nb\nc\nD");
  });

  it("keeps a byte order mark and Romanian letters", async () => {
    expect(await save("\ufeffșir\r\n", "șiruri\n")).toBe("\ufeffșiruri\r\n");
  });

  it("keeps the byte order mark out of the box, so a letter typed at the start goes after it", async () => {
    disk = { content: "\ufeffa", version: "v1", utf8: true };
    await mount("run.bat");
    expect(textarea().value).toBe("a");
    type("x" + textarea().value);
    await click("Save");
    expect(written()).toBe("\ufeffxa");
  });

  it("puts a heading on the first line after the byte order mark", async () => {
    disk = { content: "\ufeffTitle", version: "v1", utf8: true };
    await mount("docs/note.md");
    act(() => textarea().setSelectionRange(0, 0));
    await act(async () => void mouseDown("Heading 1"));
    await click("Save");
    expect(written()).toBe("\ufeff# Title");
  });

  it("follows a file whose line breaks changed on disk", async () => {
    disk = { content: "a\r\nb", version: "v1", utf8: true };
    await mount("run.bat");
    disk = { content: "a\nb", version: "v2", utf8: true };
    await act(async () => void (await queryClient.invalidateQueries()));
    await settle();
    type("a\nB");
    await click("Save");
    expect(put.mock.calls[0][1]).toMatchObject({ content: "a\nB", expected: "v2" });
  });
});

// "Maşână ţi câine" and a Windows line break, byte by byte in windows-1250.
const OLD = [0x4d, 0x61, 0xba, 0xe2, 0x6e, 0xe3, 0x20, 0xfe, 0x69, 0x20, 0x63, 0xe2, 0x69, 0x6e, 0x65, 0x0d, 0x0a];
// " și Î": the ș is typed with a comma and written as the cedilla letter the encoding has.
const ADDED = [0x20, 0xba, 0x69, 0x20, 0xce];
const NOTICE = "Saved as UTF-8: this file's old encoding has no “日”.";

describe("an old windows-1250 file", () => {
  const written = (call: number) => [...(upload.mock.calls[call][2] as Uint8Array)];
  const open = async () => {
    disk = { content: "Ma\ufffd", version: "v1", utf8: false, bytes: OLD };
    await mount();
  };
  const ctrlS = async () => {
    await act(async () => {
      window.dispatchEvent(new KeyboardEvent("keydown", { key: "s", ctrlKey: true, cancelable: true }));
    });
    await settle();
  };

  it("opens as text and is not written while nothing changed", async () => {
    await open();
    expect(textarea().value).toBe("Maşână ţi câine\n");
    expect(textarea().readOnly).toBe(false);
    await ctrlS();
    expect(upload).not.toHaveBeenCalled();
    expect(put).not.toHaveBeenCalled();
  });

  it("is saved with its old bytes and the new ones in the same encoding", async () => {
    await open();
    type("Maşână ţi câine\n și Î");
    await click("Save");
    expect(written(0)).toEqual([...OLD, ...ADDED]);
    expect(upload.mock.calls[0][4]).toEqual({ expected: "v1" });
    expect(put).not.toHaveBeenCalled();
    expect(textarea().value).toBe("Maşână ţi câine\n şi Î");
    expect(button("Save").disabled).toBe(true);
    type("Maşână ţi câine\n şi Î!");
    await click("Save");
    expect(written(1)).toEqual([...OLD, ...ADDED, 0x21]);
    expect(upload.mock.calls[1][4]).toEqual({ expected: "v-new" });
  });

  it("turns into UTF-8 for a character it lacks, and says which", async () => {
    await open();
    type("Maşână ţi câine\n日");
    await click("Save");
    expect(written(0)).toEqual([...new TextEncoder().encode("Maşână ţi câine\r\n日")]);
    expect(notify).toHaveBeenCalledWith(expect.objectContaining({ body: NOTICE }));
    type("Maşână ţi câine\n日 ș");
    await click("Save");
    expect(put.mock.calls[0][1]).toMatchObject({ content: "Maşână ţi câine\r\n日 ș" });
  });
});

describe("text typed while an old file is turned into UTF-8", () => {
  it("is saved as UTF-8 too", async () => {
    disk = { content: "Ma\ufffd", version: "v1", utf8: false, bytes: OLD };
    let done!: () => void;
    upload.mockReturnValueOnce(new Promise((resolve) => (done = () => resolve({ version: "v-utf" }))));
    await mount();
    type("日");
    await click("Save");
    type("日 ș");
    await act(async () => done());
    await settle();
    await click("Save");
    expect(upload).toHaveBeenCalledTimes(1);
    expect(put.mock.calls[0][1]).toMatchObject({ content: "日 ș", expected: "v-utf" });
  });
});

describe("a picture chosen while the first save of a new note runs", () => {
  it("goes in assets beside the note, with a link from there", async () => {
    pickSave = vi.fn(async () => ({ root: "home", path: "Documents/new.md" }));
    const answer = { data: { path: "Documents/new.md", version: "v-first" }, status: 200, headers: {} };
    let written!: () => void;
    put.mockReturnValueOnce(new Promise((resolve) => (written = () => resolve(answer))));
    let choose!: (choice: { root: string; path: string }) => void;
    pickOpen = vi.fn(() => new Promise((resolve) => (choose = resolve)));
    useNotepadStore.getState().setEditor("w1", { root: "home", path: "untitled.md", isNew: true });
    readFails = true;
    const system = makeSystem();
    system.fs.read = async () => new Uint8Array([137, 80, 78, 71]).buffer;
    function Opened() {
      return <NoteEditor windowId="w1" doc={useNotepadStore((s) => s.editorMap.w1)} onBack={() => {}} />;
    }
    await act(async () => {
      root.render(
        <QueryClientProvider client={queryClient}>
          <SystemProvider system={system}>
            <Opened />
          </SystemProvider>
        </QueryClientProvider>,
      );
    });
    await settle();
    type("# Title");
    await click("Save");
    await act(async () => void mouseDown("Insert image"));
    readFails = false;
    disk = { content: "# Title", version: "v-first" };
    await act(async () => written());
    await settle();
    await act(async () => choose({ root: "notes", path: "a.png" }));
    await settle();
    expect(upload.mock.calls[0].slice(0, 2)).toEqual(["home", "Documents/assets/a.png"]);
    expect(textarea().value).toContain("![a](assets/a.png)");
  });
});
