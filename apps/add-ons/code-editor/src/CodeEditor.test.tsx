// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, useEffect } from "react";
import { createRoot, type Root } from "react-dom/client";
import { FileConflictError, resetOpenedFilesForTest, SystemProvider, type SystemHandle } from "@imbatranim/ui";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
Element.prototype.getAnimations ??= () => [];

class FakeModel {
  private alt = 1;
  private listeners = new Set<() => void>();
  private value: string;
  private bom: string;
  private eol: string;
  constructor(value: string) {
    // As Monaco does: a byte order mark is kept beside the text, and given back only on request.
    this.bom = value.startsWith("\ufeff") ? "\ufeff" : "";
    this.eol = value.includes("\r\n") ? "\r\n" : "\n";
    this.value = value.slice(this.bom.length).replace(/\r\n/g, "\n");
  }
  getValue(_eol?: number, preserveBOM?: boolean) {
    return (preserveBOM ? this.bom : "") + this.value.replaceAll("\n", this.eol);
  }
  setValue(text: string) {
    this.bom = text.startsWith("\ufeff") ? "\ufeff" : "";
    this.eol = text.includes("\r\n") ? "\r\n" : "\n";
    this.edit(text.slice(this.bom.length));
  }
  getAlternativeVersionId() {
    return this.alt;
  }
  getLineCount() {
    return this.value.split("\n").length;
  }
  getFullModelRange() {
    return {};
  }
  pushEditOperations(_before: unknown, ops: { text: string }[]) {
    this.edit(ops[0].text);
    return null;
  }
  getEOL() {
    return this.eol;
  }
  edit(text: string) {
    this.value = text.replace(/\r\n/g, "\n");
    this.alt++;
    this.listeners.forEach((l) => l());
  }
  onDidChangeContent(cb: () => void) {
    this.listeners.add(cb);
    return { dispose: () => this.listeners.delete(cb) };
  }
  dispose() {}
}

const models: FakeModel[] = [];
let readOnly = false;

vi.mock("./monacoSetup", () => ({}));
vi.mock("./lib/useOsMonacoTheme", () => ({ useOsMonacoTheme: () => "vs" }));
vi.mock("@monaco-editor/react", () => ({
  default: function FakeEditor({
    onMount,
    options,
  }: {
    onMount: (e: unknown, m: unknown) => void;
    options: { readOnly?: boolean };
  }) {
    useEffect(() => {
      readOnly = options.readOnly === true;
    });
    useEffect(() => {
      let model: FakeModel | null = null;
      const editor = {
        getModel: () => model,
        setModel: (next: FakeModel | null) => (model = next),
        saveViewState: () => null,
        restoreViewState: () => {},
        revealLineInCenter: () => {},
        setPosition: () => {},
        focus: () => {},
        getAction: () => null,
      };
      const monaco = {
        Uri: { parse: (s: string) => s },
        editor: {
          createModel: (value: string) => {
            const created = new FakeModel(value);
            models.push(created);
            return created;
          },
        },
      };
      onMount(editor, monaco);
    }, [onMount]);
    return null;
  },
}));

const { CodeEditor } = await import("./CodeEditor");
const { resetTabSessionClaim, saveTabSession } = await import("./lib/tabSession");

const encoder = new TextEncoder();
const decoder = new TextDecoder();

/** Text is written to the disk as UTF-8; bytes stand for a file in another encoding. */
type Disk = { content: string | number[]; version: string };

let container: HTMLDivElement;
let root: Root;
let disk: Disk;
let upload: ReturnType<typeof vi.fn>;
let openApp: ReturnType<typeof vi.fn>;
let notify: ReturnType<typeof vi.fn>;
let requestClose: ReturnType<typeof vi.fn>;

function makeSystem(): SystemHandle {
  return {
    windowId: "w1",
    fs: {
      readWithVersion: async () => ({
        bytes: (typeof disk.content === "string" ? encoder.encode(disk.content) : new Uint8Array(disk.content)).buffer,
        version: disk.version,
      }),
      upload,
      recordRecent: vi.fn(),
      reopenRecent: vi.fn(async () => undefined),
    },
    intents: {
      openApp,
      onIntent: (cb: (payload: unknown) => void) => {
        cb({ root: "home", openPath: "src/app.ts" });
        return () => undefined;
      },
    },
    notify,
    window: {
      setTitle: vi.fn(),
      requestClose,
      onCloseRequest: () => () => undefined,
      isFocused: () => true,
    },
    appearance: { get: () => ({ theme: "dark", accent: "blue" }) },
    shortcuts: { register: () => () => undefined, document: () => () => undefined },
    on: () => () => undefined,
  } as unknown as SystemHandle;
}

const settle = () => act(async () => new Promise((r) => setTimeout(r, 0)));

async function mount() {
  await act(async () => {
    root.render(
      <SystemProvider system={makeSystem()}>
        <CodeEditor windowId="w1" />
      </SystemProvider>,
    );
  });
  await settle();
  await settle();
}

const model = () => models.at(-1)!;

function type(text: string) {
  act(() => model().edit(text));
}

function button(text: string): HTMLButtonElement {
  const found = [...document.querySelectorAll("button")].find((b) => b.textContent?.trim() === text);
  if (!found) throw new Error(`button "${text}" not found`);
  return found;
}

async function click(text: string) {
  await act(async () => {
    button(text).click();
  });
  await settle();
}

const dialogOpen = () =>
  [...document.querySelectorAll('[role="dialog"]:not([data-closed])')].some((d) =>
    d.textContent!.includes("changed on disk since you opened it"),
  );
const uploaded = (call: number) => {
  const [, , bytes, , opts] = upload.mock.calls[call] as [string, string, Uint8Array, string, { expected?: string }];
  return { text: decoder.decode(bytes), expected: opts?.expected };
};

async function saveOverExternalChange() {
  await mount();
  type("const mine = 1");
  disk = { content: "const theirs = 2", version: "v2" };
  upload.mockRejectedValueOnce(new FileConflictError("v2"));
  await click("Save");
}

beforeEach(() => {
  sessionStorage.clear();
  resetTabSessionClaim();
  resetOpenedFilesForTest();
  models.length = 0;
  readOnly = false;
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
  disk = { content: "const theirs = 1", version: "v1" };
  openApp = vi.fn();
  notify = vi.fn();
  requestClose = vi.fn();
  upload = vi.fn(async (_root: string, _path: string, bytes: Uint8Array) => ({
    version: `saved-${decoder.decode(bytes)}`,
  }));
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
});

describe("a save over a file that changed on disk", () => {
  it("sends the version it read, and asks on a conflict", async () => {
    await saveOverExternalChange();
    expect(upload).toHaveBeenCalledTimes(1);
    expect(uploaded(0)).toEqual({ text: "const mine = 1", expected: "v1" });
    expect(dialogOpen()).toBe(true);
  });

  it("Overwrite writes mine without a precondition", async () => {
    await saveOverExternalChange();
    await click("Overwrite");
    expect(upload).toHaveBeenCalledTimes(2);
    expect(uploaded(1)).toEqual({ text: "const mine = 1", expected: undefined });
    expect(dialogOpen()).toBe(false);
    expect(button("Save").disabled).toBe(true);
  });

  it("Reload from disk discards mine as an undoable edit", async () => {
    await saveOverExternalChange();
    await click("Reload from disk");
    expect(upload).toHaveBeenCalledTimes(1);
    expect(model().getValue()).toBe("const theirs = 2");
    expect(button("Save").disabled).toBe(true);

    type("const theirs = 3");
    await click("Save");
    expect(uploaded(1).expected).toBe("v2");
  });

  it("Cancel writes nothing and keeps my text", async () => {
    await saveOverExternalChange();
    await click("Cancel");
    expect(upload).toHaveBeenCalledTimes(1);
    expect(dialogOpen()).toBe(false);
    expect(model().getValue()).toBe("const mine = 1");
    expect(button("Save").disabled).toBe(false);
  });

  it("a save after a save sends the version the first one wrote", async () => {
    await mount();
    type("one");
    await click("Save");
    type("two");
    await click("Save");
    expect(uploaded(1)).toEqual({ text: "two", expected: "saved-one" });
  });
});

describe("opening a file on a phone", () => {
  function screen(width: number, touch: boolean) {
    vi.stubGlobal("matchMedia", (query: string) => ({
      matches:
        (!query.includes("hover: none") || touch) &&
        (!query.includes("pointer: coarse") || touch) &&
        (!query.includes("max-width: 599px") || width < 600),
      addEventListener: () => undefined,
      removeEventListener: () => undefined,
    }));
  }
  afterEach(() => vi.unstubAllGlobals());

  it("hands a text file to Notepad with a note, and closes when that leaves it empty", async () => {
    screen(390, true);
    await mount();
    expect(openApp).toHaveBeenCalledExactlyOnceWith("notepad", { openPath: "src/app.ts", root: "home" });
    expect(notify).toHaveBeenCalledExactlyOnceWith({
      title: "Opened in Notepad",
      body: "Code Editor's editor, Monaco, does not support mobile browsers, so Notepad opened app.ts.",
      level: "info",
    });
    expect(requestClose).toHaveBeenCalledOnce();
    expect(models).toHaveLength(0);
  });

  it("keeps a file over 1 MiB, which Notepad would send straight back", async () => {
    screen(390, true);
    disk = { content: "x".repeat(1024 * 1024 + 1), version: "v1" };
    await mount();
    expect(openApp).not.toHaveBeenCalled();
    expect(requestClose).not.toHaveBeenCalled();
    expect(models).toHaveLength(1);
  });

  it("keeps the tabs of a saved session, and stays open when it has one", async () => {
    screen(390, true);
    saveTabSession("w1", [{ root: "home", path: "src/kept.ts" }]);
    await mount();
    expect(openApp).toHaveBeenCalledExactlyOnceWith("notepad", { openPath: "src/app.ts", root: "home" });
    expect(requestClose).not.toHaveBeenCalled();
    expect(models).toHaveLength(1);
  });

  it.each([
    ["a mouse screen", 390, false],
    ["a touch tablet", 768, true],
  ])("opens a tab on %s", async (_name, width, touch) => {
    screen(width, touch);
    await mount();
    expect(openApp).not.toHaveBeenCalled();
    expect(notify).not.toHaveBeenCalled();
    expect(models).toHaveLength(1);
  });
});

describe("a file that is not UTF-8", () => {
  const NOT_UTF8 = "This file isn't UTF-8 text. You can read it here, but saving would damage it.";
  // Not UTF-8, and with a NUL: a program's file.
  const broken = [0x52, 0x65, 0xfe, 0x65, 0x74, 0xe3, 0x00];

  const ctrlS = async () => {
    await act(async () => {
      window.dispatchEvent(new KeyboardEvent("keydown", { key: "s", ctrlKey: true, cancelable: true }));
    });
    await settle();
  };

  it("is shown read-only under a line that says so, and is never written", async () => {
    disk = { content: broken, version: "v1" };
    await mount();
    expect(container.textContent).toContain(NOT_UTF8);
    expect(readOnly).toBe(true);
    expect(button("Save").disabled).toBe(true);
    await ctrlS();
    expect(upload).not.toHaveBeenCalled();
  });

  it("is not what an empty file or a UTF-8 one is", async () => {
    disk = { content: "", version: "v1" };
    await mount();
    expect(container.textContent).not.toContain(NOT_UTF8);
    expect(readOnly).toBe(false);
  });

  it("is what a reload from disk shows when the file has turned into one", async () => {
    await saveOverExternalChange();
    disk = { content: broken, version: "v3" };
    await click("Reload from disk");
    expect(readOnly).toBe(true);
    expect(container.textContent).toContain(NOT_UTF8);
    expect(button("Save").disabled).toBe(true);
  });
});

describe("a byte order mark", () => {
  const bytes = () => [...(upload.mock.calls.at(-1)![2] as Uint8Array)];

  it("is still at the start after a save", async () => {
    disk = { content: [0xef, 0xbb, 0xbf, 0x61], version: "v1" };
    await mount();
    type("b");
    await click("Save");
    expect(bytes()).toEqual([0xef, 0xbb, 0xbf, 0x62]);
  });

  it("goes and comes with a reload from disk", async () => {
    await saveOverExternalChange();
    disk = { content: [0xef, 0xbb, 0xbf, 0x63], version: "v3" };
    await click("Reload from disk");
    type("d");
    await click("Save");
    expect(bytes()).toEqual([0xef, 0xbb, 0xbf, 0x64]);
  });

  it("takes the disk copy's line breaks with a reload from disk", async () => {
    await saveOverExternalChange();
    disk = { content: [...encoder.encode("a\r\nb")], version: "v3" };
    await click("Reload from disk");
    expect(button("Save").disabled).toBe(true);
    type("a\r\nB");
    await click("Save");
    expect(decoder.decode(new Uint8Array(bytes()))).toBe("a\r\nB");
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
    disk = { content: OLD, version: "v1" };
    await mount();
  };

  it("opens as text and is not written while nothing changed", async () => {
    await open();
    expect(model().getValue()).toBe("Maşână ţi câine\r\n");
    expect(readOnly).toBe(false);
    await act(async () => {
      window.dispatchEvent(new KeyboardEvent("keydown", { key: "s", ctrlKey: true, cancelable: true }));
    });
    await settle();
    expect(upload).not.toHaveBeenCalled();
  });

  it("is saved with its old bytes and the new ones in the same encoding", async () => {
    await open();
    type("Maşână ţi câine\r\n și Î");
    await click("Save");
    expect(written(0)).toEqual([...OLD, ...ADDED]);
    expect(model().getValue()).toBe("Maşână ţi câine\r\n şi Î");
    expect(button("Save").disabled).toBe(true);
  });

  it("turns into UTF-8 for a character it lacks, says which, and stays UTF-8", async () => {
    await open();
    type("Maşână日");
    await click("Save");
    expect(written(0)).toEqual([...encoder.encode("Maşână日")]);
    expect(notify).toHaveBeenCalledWith(expect.objectContaining({ body: NOTICE }));
    type("Maşână ș");
    await click("Save");
    expect(written(1)).toEqual([...encoder.encode("Maşână ș")]);
  });

  it("is what a reload from disk brings, and is saved as one after it", async () => {
    await saveOverExternalChange();
    disk = { content: OLD, version: "v3" };
    await click("Reload from disk");
    upload.mockClear();
    type("ă");
    await click("Save");
    expect(written(0)).toEqual([0xe3]);
  });
});
