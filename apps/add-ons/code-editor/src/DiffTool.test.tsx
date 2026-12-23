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
        text = modified;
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
// "Rețetă" in windows-1250.
const broken = [0x52, 0x65, 0xfe, 0x65, 0x74, 0xe3];

let container: HTMLDivElement;
let root: Root;
let files: Record<string, number[]>;
let upload: ReturnType<typeof vi.fn>;

const settle = () => act(async () => new Promise((r) => setTimeout(r, 0)));

async function mount() {
  const system = {
    fs: {
      read: async (_root: string, path: string) => new Uint8Array(files[path]).buffer,
      upload,
      recordRecent: vi.fn(),
      pickOpen: async () => ({ root: "home", path: "other" }),
    },
    intents: {
      consume: () => ({ leftRoot: "home", leftPath: "left", rightRoot: "home", rightPath: "right" }),
    },
    notify: vi.fn(),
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

describe("another file chosen as the right side", () => {
  it("comes with its own line breaks, unchanged until something is typed", async () => {
    files.right = [...new TextEncoder().encode("a\nb\n")];
    files.other = [...new TextEncoder().encode("c\r\nd\r\n")];
    await mount();
    const choose = [...container.querySelectorAll("button")].find((b) => b.textContent?.trim() === "right")!;
    await act(async () => void choose.click());
    await settle();
    expect(choose.textContent?.trim()).toBe("other");
    expect(save().disabled).toBe(true);
    await edit(text.replace("d", "e"));
    await ctrlS();
    expect(new TextDecoder().decode(upload.mock.calls[0][2] as Uint8Array)).toBe("c\r\ne\r\n");
  });
});
