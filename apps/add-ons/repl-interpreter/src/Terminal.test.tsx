// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { SystemProvider, type SystemHandle } from "@imbatranim/ui";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
Element.prototype.getAnimations ??= () => [];
globalThis.ResizeObserver ??= class {
  observe() {}
  disconnect() {}
} as unknown as typeof ResizeObserver;

type LinkHandler = {
  activate: (e: MouseEvent, uri: string, range: unknown) => void;
  hover?: (e: MouseEvent, uri: string, range: unknown) => void;
  leave?: (e: MouseEvent, uri: string, range: unknown) => void;
  allowNonHttpProtocols?: boolean;
};

type CsiHandler = (params: (number | number[])[]) => boolean;

class FakeXTerm {
  static last: FakeXTerm | null = null;
  linkHandler: LinkHandler | null = null;
  line = "see docs here";
  lines = new Map<number, string>();
  buffer = {
    active: {
      type: "normal",
      cursorX: 0,
      cursorY: 0,
      baseY: 0,
      viewportY: 0,
      getLine: (y: number) => {
        const text = this.lines.get(y) ?? this.line;
        return {
          isWrapped: false,
          translateToString: (_trim: boolean, from = 0, to?: number) => text.slice(from, to),
          getCell: (x: number) => ({ getChars: () => text[x] ?? "", getWidth: () => 1 }),
        };
      },
    },
  };
  modes = { bracketedPasteMode: false, mouseTrackingMode: "none", applicationCursorKeysMode: false };
  keyHandler: ((e: KeyboardEvent) => boolean) | null = null;
  scrolledTo: number | null = null;
  pasted: string[] = [];
  options: Record<string, unknown> = {};
  unicode = { activeVersion: "6" };
  cols = 80;
  rows = 24;
  textarea: HTMLTextAreaElement | null = null;
  osc = new Map<number, (payload: string) => boolean>();
  parser = {
    registerOscHandler: (code: number, handler: (payload: string) => boolean) => {
      this.osc.set(code, handler);
      return { dispose: () => this.osc.delete(code) };
    },
    registerCsiHandler: (id: { prefix?: string; intermediates?: string; final: string }, handler: CsiHandler) => {
      const key = `${id.prefix ?? ""}${id.intermediates ?? ""}${id.final}`;
      this.csi.set(key, handler);
      return { dispose: () => this.csi.delete(key) };
    },
    registerEscHandler: () => ({ dispose: () => undefined }),
  };
  csi = new Map<string, CsiHandler>();
  emitCsi(key: string, params: number[]) {
    return this.csi.get(key)?.(params);
  }
  titleListener: ((title: string) => void) | null = null;
  markers: { line: number; isDisposed: boolean; dispose(): void }[] = [];
  constructor(options: { linkHandler?: LinkHandler }) {
    FakeXTerm.last = this;
    this.linkHandler = options.linkHandler ?? null;
  }
  loadAddon() {}
  open(host: HTMLElement) {
    const screen = document.createElement("div");
    screen.className = "xterm-screen";
    screen.getBoundingClientRect = () => ({ left: 0, top: 0, width: 800, height: 240 }) as DOMRect;
    host.appendChild(screen);
    this.textarea = document.createElement("textarea");
    this.textarea.addEventListener("paste", (e) =>
      this.pasted.push(`textarea:${e.clipboardData?.getData("text/plain")}`),
    );
    host.appendChild(this.textarea);
  }
  dataListeners = new Set<(data: string) => void>();
  onData(listener: (data: string) => void) {
    this.dataListeners.add(listener);
    return { dispose: () => this.dataListeners.delete(listener) };
  }
  input(data: string) {
    for (const listener of this.dataListeners) listener(data);
  }
  onRender() {
    return { dispose: () => undefined };
  }
  bellListener: (() => void) | null = null;
  onBell(listener: () => void) {
    this.bellListener = listener;
    return { dispose: () => (this.bellListener = null) };
  }
  onTitleChange(listener: (title: string) => void) {
    this.titleListener = listener;
    return { dispose: () => (this.titleListener = null) };
  }
  registerMarker() {
    const marker = {
      line: this.buffer.active.baseY + this.buffer.active.cursorY,
      isDisposed: false,
      dispose() {
        this.isDisposed = true;
      },
    };
    this.markers.push(marker);
    return marker;
  }
  emitOsc(code: number, payload: string) {
    return this.osc.get(code)?.(payload);
  }
  attachCustomKeyEventHandler(handler: (e: KeyboardEvent) => boolean) {
    this.keyHandler = handler;
  }
  hasSelection() {
    return false;
  }
  scrollToLine(line: number) {
    this.scrolledTo = line;
  }
  scrollToBottom() {
    this.scrolledTo = -1;
  }
  paste(data: string) {
    this.pasted.push(data);
  }
  focus() {}
  getSelection() {
    return "";
  }
  dispose() {}
}

vi.mock("@xterm/xterm", () => ({ Terminal: FakeXTerm }));
vi.mock("@xterm/xterm/css/xterm.css", () => ({}));
vi.mock("@xterm/addon-fit", () => ({
  FitAddon: class {
    fit() {}
  },
}));
vi.mock("@xterm/addon-search", () => ({ SearchAddon: class {} }));
vi.mock("@xterm/addon-unicode11", () => ({ Unicode11Addon: class {} }));
let webLinkCallback: ((e: MouseEvent, uri: string) => void) | null = null;
vi.mock("@xterm/addon-web-links", () => ({
  WebLinksAddon: class {
    constructor(cb: (e: MouseEvent, uri: string) => void) {
      webLinkCallback = cb;
    }
  },
}));
const sendInput = vi.fn();
const sendClose = vi.fn();
let hookArgs: { start?: unknown; onOutput?: (data: string) => void } = {};
vi.mock("./hooks/usePtyConnection", () => ({
  usePtyConnection: (args: typeof hookArgs) => {
    hookArgs = args;
    return { status: { kind: "open" }, sendInput, sendResize: () => {}, sendClose, reconnect: () => {} };
  },
}));

const { Terminal } = await import("./Terminal");
const { screenReaderSwitchSource } = await import("./lib/screenReader");

let container: HTMLDivElement;
let root: Root;
let clipboard = "";

const notify = vi.fn();
const setTitle = vi.fn();
const setProgress = vi.fn();
const requestAttention = vi.fn();
const documented = vi.fn((_docs: { id: string; keys: string }[]) => () => undefined);
let closeGuard: (() => boolean | Promise<boolean>) | null = null;
let focused = false;
let keptState: string | null = null;
const openApp = vi.fn((_appId: string, _payload?: unknown) => "w2");
function makeSystem(): SystemHandle {
  return {
    windowId: "w1",
    notify,
    intents: { consume: () => undefined, openApp },
    window: {
      isFocused: () => focused,
      onCloseRequest: (guard: () => boolean | Promise<boolean>) => {
        closeGuard = guard;
        return () => {
          closeGuard = null;
        };
      },
      savedState: () => keptState,
      saveState: (state: string | null) => {
        keptState = state;
      },
      setTitle,
      setProgress,
      requestAttention,
    },
    shortcuts: { document: documented },
    appearance: { get: () => ({ theme: "light", accent: "blue" }), subscribe: () => () => undefined },
    on: () => () => undefined,
  } as unknown as SystemHandle;
}

const settle = () => act(async () => new Promise((r) => setTimeout(r, 0)));

beforeEach(async () => {
  keptState = null;
  sendInput.mockClear();
  sendClose.mockClear();
  openApp.mockClear();
  setTitle.mockClear();
  setProgress.mockClear();
  requestAttention.mockClear();
  notify.mockClear();
  Object.defineProperty(navigator, "clipboard", {
    configurable: true,
    value: { readText: () => Promise.resolve(clipboard), writeText: () => Promise.resolve() },
  });
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
  await renderTerminal();
});

async function renderTerminal() {
  await act(async () => {
    root.render(
      <SystemProvider system={makeSystem()}>
        <Terminal windowId="w1" />
      </SystemProvider>,
    );
  });
  await settle();
}

afterEach(() => {
  act(() => root.unmount());
  container.remove();
});

const term = () => {
  const t = FakeXTerm.last;
  if (!t) throw new Error("no terminal");
  return t;
};
const pane = () => {
  const host = term().textarea?.parentElement?.parentElement;
  if (!host) throw new Error("no pane");
  return host;
};
const question = () =>
  [...document.querySelectorAll('[role="alertdialog"]:not([data-closed]), [role="dialog"]:not([data-closed])')].find(
    (d) => d.textContent?.includes("Paste") || d.textContent?.includes("Open"),
  );

async function rightClickPaste(text: string) {
  clipboard = text;
  await act(async () => {
    pane().dispatchEvent(new MouseEvent("contextmenu", { bubbles: true, cancelable: true }));
  });
  await settle();
}

function button(label: string): HTMLButtonElement {
  const found = [...document.querySelectorAll("button")].find((b) => b.textContent?.trim() === label);
  if (!found) throw new Error(`button "${label}" not found`);
  return found;
}

describe("the shell's marks and titles", () => {
  it("keeps the folder the shell is in beside its token, for a new shell there when this one has ended", () => {
    const t = term();
    act(() => {
      t.emitOsc(7, "file://vm/srv/early");
    });
    expect(keptState).toBeNull();
    keptState = "token-1";
    act(() => {
      t.emitOsc(7, "file://vm/srv/my%20files");
    });
    expect(keptState).toBe("token-1 /srv/my files");
    act(() => {
      t.emitOsc(7, "file://vm/srv");
    });
    expect(keptState).toBe("token-1 /srv");
  });

  it("follows the shell through a command, and keeps a marker at each prompt", () => {
    const t = term();
    const shown = () => ({ ...pane().dataset });
    act(() => {
      t.emitOsc(133, "A");
      t.emitOsc(7, "file://vm/home/imbatranim/a%0Ab");
      t.emitOsc(133, "B");
      t.emitOsc(133, "C");
    });
    expect(shown()).toMatchObject({ shellPhase: "running", shellCwd: "/home/imbatranim/a\nb" });
    act(() => {
      t.emitOsc(133, "D;2");
      t.emitOsc(133, "A");
    });
    expect(shown()).toMatchObject({ shellPhase: "prompt", shellExit: "2" });
    expect(t.markers).toHaveLength(3);
  });

  it("gives the window the title the shell or a program sets, cleaned", () => {
    act(() => term().titleListener?.("vim\x07 notes.txt"));
    expect(setTitle).toHaveBeenLastCalledWith("vim notes.txt");
    act(() => term().titleListener?.(""));
    expect(setTitle).toHaveBeenLastCalledWith("Terminal");
  });
});

describe("letters shown before the shell answers", () => {
  const shown = () => pane().querySelector("[data-type-ahead]")?.textContent ?? null;

  /** Ten letters answered 100 ms after they were typed, then a new prompt. */
  function onASlowLink() {
    let time = 0;
    const clock = vi.spyOn(performance, "now").mockImplementation(() => time);
    const prompt = "\x1b]133;A\x07$ \x1b]133;B\x07";
    hookArgs.onOutput?.(prompt);
    for (const letter of "abcdefghij") {
      term().input(letter);
      time += 100;
      hookArgs.onOutput?.(letter);
    }
    term().input("\r");
    hookArgs.onOutput?.(`\r\n${prompt}`);
    return clock;
  }

  it("shows a typed letter until its answer comes, and sends the key all the same", () => {
    const clock = onASlowLink();
    term().input("l");
    expect(shown()).toBe("l ");
    expect(sendInput).toHaveBeenLastCalledWith("l");
    hookArgs.onOutput?.("l");
    expect(shown()).toBeNull();
    clock.mockRestore();
  });

  it("shows nothing more once a click moved the cursor", () => {
    const clock = onASlowLink();
    const t = term();
    t.line = "$ abc";
    t.buffer.active.cursorX = 2;
    act(() => {
      t.emitOsc(133, "A");
      t.emitOsc(133, "B");
    });
    t.buffer.active.cursorX = 5;
    const at = { bubbles: true, button: 0, clientX: 25, clientY: 5 };
    act(() => {
      pane().dispatchEvent(new MouseEvent("pointerdown", at));
      pane().dispatchEvent(new MouseEvent("pointerup", at));
    });
    expect(sendInput).toHaveBeenLastCalledWith("\x1b[D".repeat(3));
    t.input("x");
    expect(shown()).toBeNull();
    clock.mockRestore();
  });
});

describe("progress and the bell", () => {
  afterEach(() => {
    vi.useRealTimers();
    focused = false;
  });

  it("puts a program's progress on the taskbar button, and takes it off at the next prompt", () => {
    const t = term();
    act(() => {
      t.emitOsc(9, "4;1;40");
    });
    expect(setProgress).toHaveBeenLastCalledWith({ state: "normal", value: 40 });
    act(() => {
      t.emitOsc(133, "A");
    });
    expect(setProgress).toHaveBeenLastCalledWith({ state: "none" });
  });

  it("takes it off after 15 s with no update", () => {
    vi.useFakeTimers();
    act(() => {
      term().emitOsc(9, "4;3");
    });
    act(() => {
      vi.advanceTimersByTime(15_000);
    });
    expect(setProgress).toHaveBeenLastCalledWith({ state: "none" });
  });

  it("asks for attention on a bell while the window isn't focused, and not while it is", () => {
    act(() => term().bellListener?.());
    expect(requestAttention).toHaveBeenCalledTimes(1);
    focused = true;
    act(() => term().bellListener?.());
    expect(requestAttention).toHaveBeenCalledTimes(1);
  });
});

describe("dark and light mode reports", () => {
  it("answers a program's query through the pty, in the desktop's mode", () => {
    act(() => {
      term().emitCsi("?n", [996]);
    });
    expect(sendInput).toHaveBeenCalledWith("\x1b[?997;2n");
  });
});

describe("opening in a folder", () => {
  it("names no folder for its shell when the launch named none", () => {
    expect(hookArgs.start).toBeNull();
  });

  it("opens a new Terminal in the shell's folder on Ctrl+Shift+N and Alt+Shift+N", () => {
    const t = term();
    act(() => {
      t.emitOsc(7, "file://vm/tmp/build%20dir");
    });
    const press = (init: KeyboardEventInit) =>
      t.keyHandler?.(new KeyboardEvent("keydown", { key: "N", shiftKey: true, ...init }));
    expect(press({ ctrlKey: true })).toBe(false);
    expect(openApp).toHaveBeenLastCalledWith("terminal", { cwd: "/tmp/build dir" });
    press({ altKey: true });
    expect(openApp).toHaveBeenCalledTimes(2);
    expect(documented.mock.calls.at(-1)?.[0].map((d) => d.keys)).toContain("ctrl+shift+n");
  });

  it("opens one in home when the shell reports no folder", () => {
    term().keyHandler?.(new KeyboardEvent("keydown", { key: "N", shiftKey: true, ctrlKey: true }));
    expect(openApp).toHaveBeenLastCalledWith("terminal", undefined);
  });
});

describe("jumping between prompts", () => {
  it("scrolls to the previous and next prompt on Ctrl+Shift+Up and Down, listed as shortcuts", () => {
    const t = term();
    for (const line of [0, 30, 60]) {
      t.buffer.active.cursorY = line;
      act(() => {
        t.emitOsc(133, "A");
      });
    }
    t.buffer.active.viewportY = 45;
    const key = (k: string) => t.keyHandler?.(new KeyboardEvent("keydown", { key: k, ctrlKey: true, shiftKey: true }));
    expect(key("ArrowUp")).toBe(false);
    expect(t.scrolledTo).toBe(30);
    key("ArrowDown");
    expect(t.scrolledTo).toBe(60);
    t.buffer.active.viewportY = 70;
    key("ArrowDown");
    expect(t.scrolledTo).toBe(-1);
    expect(documented.mock.calls.at(-1)?.[0].map((d) => d.keys)).toEqual(
      expect.arrayContaining(["ctrl+shift+up", "ctrl+shift+down"]),
    );
  });
});

describe("a click in the command being typed", () => {
  const typing = () => {
    const t = term();
    t.lines.set(0, "$ echo hi");
    act(() => {
      t.emitOsc(133, "A");
    });
    t.buffer.active.cursorX = 2;
    act(() => {
      t.emitOsc(133, "B");
    });
    t.buffer.active.cursorX = 9;
    return t;
  };
  const click = (x: number, y: number, moveTo = { x, y }) =>
    act(() => {
      pane().dispatchEvent(new MouseEvent("pointerdown", { bubbles: true, clientX: x, clientY: y, button: 0 }));
      pane().dispatchEvent(new MouseEvent("pointerup", { bubbles: true, clientX: moveTo.x, clientY: moveTo.y }));
    });

  it("moves the cursor there with arrow keys", () => {
    typing();
    click(45, 5);
    expect(sendInput).toHaveBeenCalledWith("\x1b[D".repeat(5));
  });

  it("sends the application cursor keys when the program set that mode", () => {
    const t = typing();
    t.modes.applicationCursorKeysMode = true;
    click(45, 5);
    expect(sendInput).toHaveBeenCalledWith("\x1bOD".repeat(5));
  });

  it("does nothing on a drag, under mouse tracking, on the prompt, or while a command runs", () => {
    const t = typing();
    click(45, 5, { x: 85, y: 5 });
    click(5, 5);
    t.modes.mouseTrackingMode = "vt200";
    click(45, 5);
    t.modes.mouseTrackingMode = "none";
    act(() => {
      t.emitOsc(133, "C");
    });
    click(45, 5);
    expect(sendInput).not.toHaveBeenCalled();
  });
});

describe("closing the Terminal's window", () => {
  it("at a prompt, tells the shell and closes at once", async () => {
    act(() => {
      term().emitOsc(133, "A");
    });
    expect(closeGuard).not.toBeNull();
    expect(sendClose).not.toHaveBeenCalled();
    expect(await closeGuard?.()).toBe(true);
    expect(sendClose).toHaveBeenCalledTimes(1);
    expect(document.querySelector('[role="alertdialog"]')).toBeNull();
  });

  it("with no shell marks, closes at once as before", async () => {
    expect(await closeGuard?.()).toBe(true);
  });

  it("asks while a command runs, and keeps the window open on Cancel", async () => {
    act(() => {
      term().emitOsc(133, "A");
      term().emitOsc(133, "C");
    });
    let answer: boolean | undefined;
    await act(async () => {
      void Promise.resolve(closeGuard?.()).then((v) => (answer = v));
    });
    await settle();
    expect(document.body.textContent).toContain("A command is still running.");
    await act(async () => button("Cancel").click());
    await settle();
    expect(answer).toBe(false);
    expect(sendClose).not.toHaveBeenCalled();

    await act(async () => {
      void Promise.resolve(closeGuard?.()).then((v) => (answer = v));
    });
    await settle();
    await act(async () => button("Close").click());
    await settle();
    expect(answer).toBe(true);
    expect(sendClose).toHaveBeenCalledTimes(1);
  });
});

describe("a long command's end", () => {
  afterEach(() => {
    vi.useRealTimers();
    focused = false;
  });

  const run = (seconds: number, end = "D;0") => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(0);
    act(() => {
      term().emitOsc(133, "A");
      term().emitOsc(133, "C");
    });
    vi.setSystemTime(seconds * 1000);
    act(() => {
      term().emitOsc(133, end);
    });
  };

  it("gives one toast after 11 s unfocused, with a Show for this window", () => {
    act(() => term().titleListener?.("~/projects/x"));
    run(11);
    expect(notify).toHaveBeenCalledTimes(1);
    expect(notify).toHaveBeenCalledWith({
      title: "Command finished",
      body: "11 s in ~/projects/x",
      level: "info",
      actions: [{ label: "Show", payload: { showWindow: "w1" } }],
    });
  });

  it("gives nothing after 9 s, or when the window is focused", () => {
    run(9);
    focused = true;
    run(11);
    expect(notify).not.toHaveBeenCalled();
  });

  it("says a failed command's code", () => {
    run(11, "D;2");
    expect(notify).toHaveBeenCalledWith(expect.objectContaining({ title: "Command failed, exit 2", level: "warning" }));
  });

  it("gives nothing with the switch off", () => {
    localStorage.setItem("imbatranim:terminal:notify-long-commands", "off");
    run(11);
    localStorage.clear();
    expect(notify).not.toHaveBeenCalled();
  });
});

describe("the switch for screen readers", () => {
  const KEY = "imbatranim:terminal:screen-reader";
  const flip = async () => {
    const [item] = await screenReaderSwitchSource.search("screen reader", { http: undefined as never });
    act(() => screenReaderSwitchSource.activate(item));
  };
  const open = async (windowId: string) => {
    const another = createRoot(document.createElement("div"));
    await act(async () => {
      another.render(
        <SystemProvider system={makeSystem()}>
          <Terminal windowId={windowId} />
        </SystemProvider>,
      );
    });
    return { term: FakeXTerm.last!, close: () => act(() => another.unmount()) };
  };
  const mode = (term: FakeXTerm) => term.options.screenReaderMode ?? false;
  afterEach(() => localStorage.removeItem(KEY));

  it("reaches every open Terminal at once, a new one from its start, and none that is closed", async () => {
    const first = FakeXTerm.last!;
    const second = await open("w2");
    expect(second.term).not.toBe(first);
    expect([mode(first), mode(second.term)]).toEqual([false, false]);

    await flip();
    expect([mode(first), mode(second.term)]).toEqual([true, true]);

    second.close();
    await flip();
    expect([mode(first), mode(second.term)]).toEqual([false, true]);

    await flip();
    const third = await open("w3");
    expect(mode(third.term)).toBe(true);
    third.close();
  });

  it("follows the switch when another tab turns it", () => {
    const term = FakeXTerm.last!;
    const fromAnotherTab = (newValue: string | null) => {
      if (newValue === null) localStorage.removeItem(KEY);
      else localStorage.setItem(KEY, newValue);
      expect(mode(term)).toBe(newValue === null);
      act(() => {
        window.dispatchEvent(new StorageEvent("storage", { key: KEY, newValue }));
      });
    };
    fromAnotherTab("on");
    expect(mode(term)).toBe(true);
    fromAnotherTab(null);
    expect(mode(term)).toBe(false);
  });
});

describe("pasting into the Terminal", () => {
  it("never sends a right-click paste straight to the shell; a multi-line one asks first", async () => {
    await rightClickPaste("echo one\necho two");
    expect(sendInput).not.toHaveBeenCalled();
    expect(question()?.textContent).toContain("echo one");
    expect(term().pasted).toEqual([]);

    await act(async () => button("Paste").click());
    await settle();
    expect(term().pasted).toEqual(["echo one\necho two"]);
  });

  it("pastes nothing when the question is cancelled", async () => {
    await rightClickPaste("echo one\necho two");
    await act(async () => button("Cancel").click());
    await settle();
    expect(term().pasted).toEqual([]);
    expect(sendInput).not.toHaveBeenCalled();
  });

  it("puts a plain one-line paste straight in, with control bytes made spaces", async () => {
    await rightClickPaste("ls\x03 -la");
    expect(question()).toBeUndefined();
    expect(term().pasted).toEqual(["ls  -la"]);
  });

  it("takes a keyboard paste before xterm's textarea does, so it arrives once and is checked", async () => {
    const event = new Event("paste", { bubbles: true, cancelable: true }) as ClipboardEvent;
    Object.defineProperty(event, "clipboardData", { value: { getData: () => "pwd" } });
    await act(async () => {
      term().textarea?.dispatchEvent(event);
    });
    await settle();
    expect(term().pasted).toEqual(["pwd"]);
  });
});

describe("links in the Terminal", () => {
  const range = { start: { x: 5, y: 1 }, end: { x: 8, y: 1 } };
  const click = new MouseEvent("click", { clientX: 200, clientY: 120 });
  let open: ReturnType<typeof vi.spyOn>;
  let nativeConfirm: ReturnType<typeof vi.spyOn>;

  beforeEach(() => {
    open = vi.spyOn(window, "open").mockReturnValue(null);
    nativeConfirm = vi.spyOn(window, "confirm").mockReturnValue(true);
  });

  afterEach(() => {
    open.mockRestore();
    nativeConfirm.mockRestore();
  });

  const handler = () => {
    const h = term().linkHandler;
    if (!h) throw new Error("no link handler");
    return h;
  };

  it("hands every OSC 8 scheme to its own handler, so a refused one can say why", () => {
    expect(handler().allowNonHttpProtocols).toBe(true);
  });

  it("opens an https OSC 8 link in a new tab, with no window handle and no native confirm", async () => {
    await act(async () => handler().activate(click, "https://example.com", range));
    await settle();
    expect(open).toHaveBeenCalledWith("https://example.com/", "_blank", "noopener,noreferrer");
    expect(nativeConfirm).not.toHaveBeenCalled();
  });

  it("refuses a javascript: or file: target with a toast, and opens nothing", async () => {
    for (const uri of ["javascript:alert(1)", "file:///etc/passwd", "vscode://x"]) {
      await act(async () => handler().activate(click, uri, range));
    }
    await settle();
    expect(open).not.toHaveBeenCalled();
    expect(notify).toHaveBeenCalledTimes(3);
    expect(notify).toHaveBeenCalledWith(expect.objectContaining({ title: "The Terminal opens only web links" }));
  });

  it("sends a plain URL through the same rule", async () => {
    await act(async () => webLinkCallback?.(click, "http://example.org/x"));
    await settle();
    expect(open).toHaveBeenCalledWith("http://example.org/x", "_blank", "noopener,noreferrer");
  });

  it("shows an OSC 8 link's target at the pointer while it is hovered", async () => {
    await act(async () => handler().hover?.(click, "https://example.com/where", range));
    expect(document.querySelector('[role="tooltip"]')?.textContent).toBe("https://example.com/where");
    await act(async () => handler().leave?.(click, "https://example.com/where", range));
    expect(document.querySelector('[role="tooltip"]')).toBeNull();
  });

  it("on a screen with no hover, asks before a link whose text isn't its address, naming the host", async () => {
    const matchMedia = window.matchMedia;
    window.matchMedia = ((q: string) => ({ matches: q !== "(hover: hover)" })) as unknown as typeof window.matchMedia;
    try {
      await act(async () => handler().activate(click, "https://example.com/x", range));
      await settle();
      expect(question()?.textContent).toContain("example.com");
      expect(open).not.toHaveBeenCalled();
      await act(async () => button("Open").click());
      await settle();
      expect(open).toHaveBeenCalledWith("https://example.com/x", "_blank", "noopener,noreferrer");
    } finally {
      window.matchMedia = matchMedia;
    }
  });
});

describe("the extra keys", () => {
  const TOUCH_ONLY = "(hover: none) and (pointer: coarse)";
  const media = window.matchMedia;
  const row = () => document.querySelector('[role="group"][aria-label="Extra keys"]');
  const key = (name: string) => {
    const found = row()?.querySelector<HTMLButtonElement>(`button[aria-label="${name}"]`);
    if (!found) throw new Error(`key "${name}" not found`);
    return found;
  };
  const tap = (name: string) => act(async () => key(name).click());
  const typed = (data: string) => act(() => term().input(data));
  const sent = () => sendInput.mock.calls.map((c) => c[0] as string);

  it("shows no row with a mouse", async () => {
    window.matchMedia = ((q: string) => ({
      matches: q === "(hover: hover)",
      addEventListener() {},
      removeEventListener() {},
    })) as unknown as typeof window.matchMedia;
    try {
      await renderTerminal();
      expect(row()).toBeNull();
    } finally {
      window.matchMedia = media;
    }
  });

  describe("on a touch-only screen", () => {
    beforeEach(async () => {
      window.matchMedia = ((q: string) => ({
        matches: q === TOUCH_ONLY,
        addEventListener() {},
        removeEventListener() {},
      })) as unknown as typeof window.matchMedia;
      await renderTerminal();
    });
    afterEach(() => {
      window.matchMedia = media;
    });

    it("sends each key's bytes through xterm's input, as a keyboard would", async () => {
      for (const name of ["Esc", "Tab", "Left", "Up", "Down", "Right"]) await tap(name);
      expect(sent()).toEqual(["\x1b", "\t", "\x1b[D", "\x1b[A", "\x1b[B", "\x1b[C"]);
    });

    it("sends the application form of an arrow when the program asked for it", async () => {
      term().modes.applicationCursorKeysMode = true;
      await tap("Up");
      expect(sent()).toEqual(["\x1bOA"]);
    });

    it("arms Ctrl for the next typed key, shows it pressed, then lets go", async () => {
      await tap("Ctrl");
      expect(key("Ctrl").getAttribute("aria-pressed")).toBe("true");
      typed("c");
      expect(sent()).toEqual(["\x03"]);
      expect(key("Ctrl").getAttribute("aria-pressed")).toBe("false");
      typed("c");
      expect(sent()).toEqual(["\x03", "c"]);
    });

    it("lets go of an armed Ctrl when the clipboard cannot be read, and says so", async () => {
      Object.defineProperty(navigator, "clipboard", {
        configurable: true,
        value: { readText: () => Promise.reject(new Error("denied")), writeText: () => Promise.resolve() },
      });
      await tap("Ctrl");
      await tap("Paste");
      await settle();
      expect(key("Ctrl").getAttribute("aria-pressed")).toBe("false");
      expect(notify).toHaveBeenCalledWith(expect.objectContaining({ title: "Paste blocked" }));
      typed("c");
      expect(sent()).toEqual(["c"]);
    });

    it("cancels Ctrl on a second tap", async () => {
      await tap("Ctrl");
      await tap("Ctrl");
      typed("c");
      expect(sent()).toEqual(["c"]);
    });

    it("applies Alt to a tapped arrow, and Ctrl with Alt to a typed letter", async () => {
      await tap("Alt");
      await tap("Left");
      await tap("Ctrl");
      await tap("Alt");
      typed("x");
      expect(sent()).toEqual(["\x1b[1;3D", "\x1b\x18"]);
    });

    it("lets the terminal's own reply through untouched and keeps Ctrl armed for the key", async () => {
      await tap("Ctrl");
      typed("\x1b[?1;2c");
      typed("d");
      expect(sent()).toEqual(["\x1b[?1;2c", "\x04"]);
    });

    it("pastes the clipboard as a right-click does, and a paste lets go of Ctrl", async () => {
      clipboard = "ls -la";
      await tap("Ctrl");
      await tap("Paste");
      await settle();
      expect(term().pasted).toEqual(["ls -la"]);
      expect(key("Ctrl").getAttribute("aria-pressed")).toBe("false");
      typed("c");
      expect(sent()).toEqual(["c"]);
    });

    it("keeps the focus where it is when a key is pressed, so the phone's keyboard stays up", () => {
      for (const type of ["pointerdown", "mousedown"]) {
        const event = new MouseEvent(type, { bubbles: true, cancelable: true });
        key("Up").dispatchEvent(event);
        expect(event.defaultPrevented).toBe(true);
      }
    });
  });
});
