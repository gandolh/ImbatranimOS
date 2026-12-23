// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, useEffect, useRef } from "react";
import { createRoot, type Root } from "react-dom/client";
import { SystemProvider, type SystemHandle } from "@imbatranim/ui";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
Element.prototype.getAnimations ??= () => [];

/** The right-hand side as Monaco holds it: the text, without a byte order mark. */
let text = "";
let changed: () => void = () => {};
let readOnly = false;
/** The line ending of the right side's model, which an edit keeps and only a whole new value changes. */
let eol = "\n";

const eolOf = (value: string) => (value.includes("\r\n") ? "\r\n" : "\n");
const inEol = (value: string, to: string) => value.replace(/\r\n/g, "\n").replaceAll("\n", to);

vi.mock("./monacoSetup", () => ({}));
vi.mock("./lib/useOsMonacoTheme", () => ({ useOsMonacoTheme: () => "vs" }));
vi.mock("@monaco-editor/react", () => ({
  DiffEditor: function FakeDiff({
    modified,
    options,
    onMount,
  }: {
    modified: string;
    options: { readOnly?: boolean };
    onMount: (editor: unknown) => void;
  }) {
    useEffect(() => {
      readOnly = options.readOnly === true;
    });
    const loaded = useRef(false);
    useEffect(() => {
      // As the real one does: a model for the first value, then an edit of that model.
      if (!loaded.current) {
        eol = eolOf(modified);
        // Monaco evens mixed line breaks out as it makes the model.
        text = inEol(modified, eol);
        loaded.current = true;
      } else if (inEol(modified, eol) !== text) {
        text = inEol(modified, eol);
        changed();
      }
    }, [modified]);
    useEffect(() => {
      onMount({
        setModel: () => {},
        getModifiedEditor: () => ({
          getValue: () => text,
          saveViewState: () => null,
          restoreViewState: () => {},
          getModel: () => ({
            setValue: (value: string) => {
              eol = eolOf(value);
              text = value;
              changed();
            },
          }),
          onDidChangeModelContent: (cb: () => void) => (changed = cb),
        }),
      });
    }, [onMount]);
    return null;
  },
}));

const { DiffTool } = await import("./DiffTool");

const NOT_UTF8 = "This file isn't UTF-8 text. You can read it here, but saving would damage it.";
// Not UTF-8, and with a NUL past the 8 KB where one is refused as binary.
const broken = [0x52, 0x65, 0xfe, 0x65, 0x74, 0xe3, ...new Array<number>(8192).fill(0x61), 0x00];

let container: HTMLDivElement;
let root: Root;
let files: Record<string, number[]>;
let upload: ReturnType<typeof vi.fn>;
let notify: ReturnType<typeof vi.fn>;
/** The reads of these paths wait until the test lets them go. */
let held: Record<string, Promise<void>>;
/** What the file dialog answers with, the next time it is asked. */
let pickOpen: () => Promise<{ root: string; path: string }>;

const settle = () => act(async () => new Promise((r) => setTimeout(r, 0)));

async function mount() {
  const system = {
    fs: {
      read: async (_root: string, path: string) => {
        await held[path];
        return new Uint8Array(files[path]).buffer;
      },
      upload,
      recordRecent: vi.fn(),
      pickOpen: () => pickOpen(),
    },
    intents: {
      consume: () => ({ leftRoot: "home", leftPath: "left", rightRoot: "home", rightPath: "right" }),
    },
    notify,
    window: { setTitle: vi.fn(), onCloseRequest: () => () => undefined, isFocused: () => true },
    shortcuts: { register: () => () => undefined, document: () => () => undefined },
    on: () => () => undefined,
  } as unknown as SystemHandle;
  await act(async () => {
    root.render(
      <SystemProvider system={system}>
        <DiffTool windowId="w1" />
      </SystemProvider>,
    );
  });
  await settle();
  await settle();
}

const save = () => [...container.querySelectorAll("button")].find((b) => b.textContent?.trim() === "Save right")!;
const edit = async (next: string) => {
  await act(async () => {
    text = next;
    changed();
  });
};
const ctrlS = async () => {
  await act(async () => {
    window.dispatchEvent(new KeyboardEvent("keydown", { key: "s", ctrlKey: true, cancelable: true }));
  });
  await settle();
};
const leavingAsks = () => {
  const event = new Event("beforeunload", { cancelable: true });
  window.dispatchEvent(event);
  return event.defaultPrevented;
};

beforeEach(() => {
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
  files = { left: [0x61], right: [0x62] };
  upload = vi.fn(async () => ({ version: "v2" }));
  text = "";
  readOnly = false;
  notify = vi.fn();
  held = {};
  pickOpen = async () => ({ root: "home", path: "other" });
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
});

describe("a side that is not UTF-8", () => {
  it("on the right: says so, is read-only, and is never written or asked about", async () => {
    files.right = broken;
    await mount();
    expect(container.textContent).toContain(NOT_UTF8);
    expect(readOnly).toBe(true);
    // Monaco evens out mixed line breaks, which looks like a change.
    await edit("evened out");
    expect(save().disabled).toBe(true);
    expect(leavingAsks()).toBe(false);
    await ctrlS();
    expect(upload).not.toHaveBeenCalled();
  });

  it("on the left: says so, and the right is still editable", async () => {
    files.left = broken;
    await mount();
    expect(container.textContent).toContain(NOT_UTF8);
    expect(readOnly).toBe(false);
    await edit("changed");
    expect(save().disabled).toBe(false);
  });

  it("is on neither side of two UTF-8 files", async () => {
    await mount();
    expect(container.textContent).not.toContain(NOT_UTF8);
  });
});

describe("a byte order mark on the right", () => {
  it("is still at the start after a save", async () => {
    files.right = [0xef, 0xbb, 0xbf, 0x62];
    await mount();
    await edit("c");
    await ctrlS();
    expect([...(upload.mock.calls[0][2] as Uint8Array)]).toEqual([0xef, 0xbb, 0xbf, 0x63]);
    expect(save().disabled).toBe(true);
  });
});

const bytes = (value: string) => [...new TextEncoder().encode(value)];
const button = (label: string) => [...document.querySelectorAll("button")].find((b) => b.textContent?.trim() === label);
const press = async (label: string) => {
  await act(async () => void button(label)!.click());
  await settle();
};
const asked = () => document.body.textContent?.includes("Unsaved changes") === true;
/** Holds the next save until it is let go. */
const holdSave = () => {
  let done!: () => void;
  upload.mockReturnValueOnce(new Promise((resolve) => (done = () => resolve({ version: "v2" }))));
  return async () => {
    done();
    await settle();
  };
};
const saved = (call: number) => {
  const [, path, data] = upload.mock.calls[call] as [string, string, Uint8Array];
  return [path, new TextDecoder().decode(data)];
};

describe("another file chosen as the right side", () => {
  it("comes with its own line breaks, unchanged until something is typed", async () => {
    files.right = bytes("a\nb\n");
    files.other = bytes("c\r\nd\r\n");
    await mount();
    await press("right");
    expect(button("other")).toBeDefined();
    expect(save().disabled).toBe(true);
    await edit(text.replace("d", "e"));
    await ctrlS();
    expect(saved(0)).toEqual(["other", "c\r\ne\r\n"]);
  });

  it("asks before it takes the place of unsaved text, and Cancel keeps the text", async () => {
    files.other = bytes("other");
    await mount();
    await edit("typed");
    await press("right •");
    expect(asked()).toBe(true);
    await press("Cancel");
    expect(text).toBe("typed");
    expect(save().disabled).toBe(false);
    await press("right •");
    await press("Discard");
    expect(text).toBe("other");
    expect(save().disabled).toBe(true);
  });

  it("asks nothing when all is saved, or when the left side is chosen", async () => {
    files.other = bytes("other");
    await mount();
    await edit("typed");
    await press("left");
    expect(asked()).toBe(false);
    expect(text).toBe("typed");
    await ctrlS();
    await press("right");
    expect(asked()).toBe(false);
    expect(text).toBe("other");
  });

  it("keeps its own text when a save of the file before it ends later", async () => {
    files.other = bytes("other");
    await mount();
    await edit("typed");
    const saveEnds = holdSave();
    await ctrlS();
    await press("right •");
    await press("Discard");
    await saveEnds();
    expect(text).toBe("other");
    expect(save().disabled).toBe(true);
    await edit("other, changed");
    await ctrlS();
    expect(saved(0)).toEqual(["right", "typed"]);
    expect(saved(1)).toEqual(["other", "other, changed"]);
  });
});

describe("text typed while a save is under way", () => {
  it("stays, and counts as unsaved", async () => {
    await mount();
    await edit("typed");
    const saveEnds = holdSave();
    await ctrlS();
    await edit("typed more");
    await saveEnds();
    expect(text).toBe("typed more");
    expect(save().disabled).toBe(false);
    await ctrlS();
    expect(saved(1)).toEqual(["right", "typed more"]);
    expect(save().disabled).toBe(true);
  });
});

/** Holds the reads of a path until they are let go, or made to fail. */
const holdRead = (path: string) => {
  let go!: () => void;
  let fail!: (reason: Error) => void;
  held[path] = new Promise<void>((resolve, reject) => {
    go = resolve;
    fail = reject;
  });
  return {
    end: async () => {
      go();
      await settle();
    },
    fail: async () => {
      fail(new Error("gone"));
      await settle();
    },
  };
};
const choose = (path: string) => {
  pickOpen = async () => ({ root: "home", path });
};

describe("a right side that is still being read", () => {
  async function typeDuringTheRead() {
    files.other = bytes("other");
    await mount();
    const read = holdRead("other");
    await press("right");
    await edit("typed meanwhile");
    await read.end();
  }

  it("asks about text typed meanwhile, and Cancel keeps the old file and its text", async () => {
    await typeDuringTheRead();
    expect(asked()).toBe(true);
    expect(document.body.textContent).toContain('"right" has unsaved changes. Choose another file without saving?');
    await press("Cancel");
    expect(text).toBe("typed meanwhile");
    expect(button("right •")).toBeDefined();
    expect(upload).not.toHaveBeenCalled();
  });

  it("shows the new file after Discard", async () => {
    await typeDuringTheRead();
    await press("Discard");
    expect(text).toBe("other");
    expect(button("other")).toBeDefined();
    expect(save().disabled).toBe(true);
  });

  it("asks again when more is typed after Discard was answered at the button", async () => {
    files.other = bytes("other");
    await mount();
    await edit("typed");
    const read = holdRead("other");
    await press("right •");
    await press("Discard");
    await edit("typed, then more");
    await read.end();
    await press("Cancel");
    expect(text).toBe("typed, then more");
  });

  it("asks nothing for mixed line breaks that nobody typed", async () => {
    files.right = bytes("a\r\nb\nc\r\n");
    files.other = bytes("other");
    // The editor comes after the right file is in, as the real one does.
    const left = holdRead("left");
    await mount();
    await left.end();
    await press("right");
    expect(asked()).toBe(false);
    expect(text).toBe("other");
  });
});

describe("two files chosen one after the other", () => {
  beforeEach(() => {
    files.slow = bytes("slow");
    files.fast = bytes("fast");
  });

  async function slowThenFast() {
    await mount();
    const slow = holdRead("slow");
    choose("slow");
    await press("right");
    choose("fast");
    await press("right");
    return slow;
  }

  it("shows the second when the first one's read ends last", async () => {
    const slow = await slowThenFast();
    await slow.end();
    expect(text).toBe("fast");
    expect(button("fast")).toBeDefined();
  });

  it("says nothing when the dropped read fails", async () => {
    const slow = await slowThenFast();
    await slow.fail();
    expect(notify).not.toHaveBeenCalled();
    expect(text).toBe("fast");
  });

  it("stays on Loading files until the last read has ended", async () => {
    holdRead("left");
    holdRead("right");
    await mount();
    choose("fast");
    await press("Choose right file…");
    expect(container.textContent).toContain("Loading files…");
  });

  it("drops the first when the second is chosen while the first one's question is open", async () => {
    await mount();
    const slow = holdRead("slow");
    choose("slow");
    await press("right");
    let chosen!: () => void;
    pickOpen = () => new Promise((resolve) => (chosen = () => resolve({ root: "home", path: "fast" })));
    await press("right");
    await edit("typed");
    await slow.end();
    const late = holdRead("fast");
    await act(async () => chosen());
    await press("Discard");
    expect(text).toBe("typed");
    await late.end();
    await press("Discard");
    expect(text).toBe("fast");
  });
});

// "Maşână ţi câine" and a Windows line break, byte by byte in windows-1250.
const OLD = [0x4d, 0x61, 0xba, 0xe2, 0x6e, 0xe3, 0x20, 0xfe, 0x69, 0x20, 0x63, 0xe2, 0x69, 0x6e, 0x65, 0x0d, 0x0a];
// " și Î": the ș is typed with a comma and written as the cedilla letter the encoding has.
const ADDED = [0x20, 0xba, 0x69, 0x20, 0xce];
const NOTICE = "Saved as UTF-8: this file's old encoding has no “日”.";

describe("an old windows-1250 file on the right", () => {
  const written = (call: number) => [...(upload.mock.calls[call][2] as Uint8Array)];

  it("opens as text and is not written while nothing changed", async () => {
    files.right = OLD;
    await mount();
    expect(text).toBe("Maşână ţi câine\r\n");
    expect(readOnly).toBe(false);
    expect(container.textContent).not.toContain(NOT_UTF8);
    await ctrlS();
    expect(upload).not.toHaveBeenCalled();
  });

  it("is saved with its old bytes and the new ones in the same encoding", async () => {
    files.right = OLD;
    await mount();
    await edit("Maşână ţi câine\r\n și Î");
    await ctrlS();
    expect(written(0)).toEqual([...OLD, ...ADDED]);
    expect(text).toBe("Maşână ţi câine\r\n şi Î");
    expect(save().disabled).toBe(true);
  });

  it("turns into UTF-8 for a character it lacks, says which, and stays UTF-8", async () => {
    files.right = OLD;
    await mount();
    await edit("Maşână日");
    await ctrlS();
    expect(written(0)).toEqual([...new TextEncoder().encode("Maşână日")]);
    expect(notify).toHaveBeenCalledWith(expect.objectContaining({ body: NOTICE }));
    await edit("Maşână ș");
    await ctrlS();
    expect(written(1)).toEqual([...new TextEncoder().encode("Maşână ș")]);
  });
});
