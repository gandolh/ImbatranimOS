// @vitest-environment jsdom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const { focusIntoWindowSoon, openApp } = vi.hoisted(() => ({
  focusIntoWindowSoon: vi.fn(),
  openApp: vi.fn<(appId: string) => string>(),
}));
vi.mock("../window/focusIntoWindow", () => ({ focusIntoWindowSoon }));
vi.mock("../../intents/openApp", () => ({ openApp }));
vi.mock("../../../manifest", () => ({ APP_REGISTRY: [] }));
vi.mock("./Tray", () => ({ Tray: () => null }));
vi.mock("./WorkspacePips", () => ({ WorkspacePips: () => null }));
vi.mock("../brand/Logo", () => ({ Logo: () => null }));
vi.mock("./StartMenu", () => ({
  StartMenu: ({ onOpenApp }: { onOpenApp: (appId: string) => void }) => (
    <button onClick={() => onOpenApp("notepad")}>Start: Notepad</button>
  ),
}));

import { topVisibleWindowId, useWindowStore, type WindowInstance } from "../../store/windowStore";
import { Taskbar } from "./Taskbar";
import { startKeyboardWatch } from "../../lib/keyboardUp";
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

function win(id: string, z: number, over: Partial<WindowInstance> = {}): WindowInstance {
  return {
    id,
    appId: "notepad",
    title: `Window ${id}`,
    workspaceId: 1,
    isVisible: true,
    isMaximized: false,
    position: { x: 0, y: 0 },
    size: { width: 400, height: 300 },
    zIndex: z,
    ...over,
  };
}

let container: HTMLDivElement;
let root: Root;

const click = (label: string) => {
  const button = [...container.querySelectorAll("button")].find(
    (b) => b.title === label || b.getAttribute("aria-label") === label || b.textContent?.trim() === label,
  );
  if (!button) throw new Error(`No button "${label}" in: ${container.textContent}`);
  act(() => {
    button.dispatchEvent(new MouseEvent("click", { bubbles: true }));
  });
};

/** What waits for the page to be idle. It is idle when a test says so. */
const idle: (() => void)[] = [];
vi.stubGlobal("requestIdleCallback", (task: () => void) => idle.push(task));

beforeEach(() => {
  vi.clearAllMocks();
  useWindowStore.setState({
    windows: [win("a", 1), win("b", 2), win("c", 3, { isVisible: false })],
    activeWorkspace: 1,
    nextZIndex: 4,
  });
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
  act(() => root.render(<Taskbar />));
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
});

const top = () =>
  useWindowStore
    .getState()
    .windows.filter((w) => w.isVisible)
    .sort((x, y) => y.zIndex - x.zIndex)[0]?.id;

describe("Taskbar activation", () => {
  it("raises a background window and moves focus into it", () => {
    click("Window a");
    expect(top()).toBe("a");
    expect(focusIntoWindowSoon).toHaveBeenCalledExactlyOnceWith("a");
  });

  it("restores a minimised window and moves focus into it", () => {
    click("Window c");
    const c = useWindowStore.getState().windows.find((w) => w.id === "c");
    expect(c?.isVisible).toBe(true);
    expect(top()).toBe("c");
    expect(focusIntoWindowSoon).toHaveBeenCalledExactlyOnceWith("c");
  });

  it("minimises the focused window and leaves focus where it is", () => {
    click("Window b");
    const b = useWindowStore.getState().windows.find((w) => w.id === "b");
    expect(b?.isVisible).toBe(false);
    expect(focusIntoWindowSoon).not.toHaveBeenCalled();
  });

  it("launches from Start through openApp, which moves the keyboard itself", async () => {
    openApp.mockReturnValue("a");
    click("Start");
    await act(async () => {
      for (let i = 0; i < 5; i++) await new Promise((r) => setTimeout(r, 0));
    });
    click("Start: Notepad");
    expect(openApp).toHaveBeenCalledExactlyOnceWith("notepad");
    expect(focusIntoWindowSoon).not.toHaveBeenCalled();
  });
});

describe("a task button's progress and request for attention", () => {
  const button = (id: string) => container.querySelector<HTMLButtonElement>(`button[title="Window ${id}"]`);
  const bar = (id: string) => button(id)?.querySelector<HTMLElement>("[data-testid=task-progress] > span") ?? null;

  it("draws each progress state as its bar, and none for none", () => {
    const set = (state: "normal" | "error" | "indeterminate" | "paused" | null, value?: number) =>
      act(() => useWindowStore.getState().setWindowProgress("a", state ? { state, value } : null));

    set("normal", 40);
    expect(bar("a")?.className).toContain("bg-primary");
    expect(bar("a")?.style.width).toBe("40%");
    expect(button("a")?.getAttribute("aria-label")).toBe("Window a, 40% done");

    set("error", 40);
    expect(bar("a")?.className).toContain("bg-error");
    set("paused", 70);
    expect(bar("a")?.className).toContain("bg-on-surface-variant");
    expect(bar("a")?.style.width).toBe("70%");
    set("indeterminate");
    expect(bar("a")?.className).toContain("animate-[task-sweep");
    expect(bar("a")?.className).toContain("motion-reduce:bg-[repeating-linear-gradient");

    set(null);
    expect(bar("a")).toBeNull();
  });

  it("clamps a value to 0-100", () => {
    act(() => useWindowStore.getState().setWindowProgress("a", { state: "normal", value: 140 }));
    expect(bar("a")?.style.width).toBe("100%");
  });

  it("fills a window's button when it asks for attention, until it is focused", () => {
    act(() => useWindowStore.getState().requestAttention("a"));
    expect(button("a")?.hasAttribute("data-attention")).toBe(true);
    expect(button("a")?.className).toContain("bg-primary-container");
    expect(button("a")?.getAttribute("aria-label")).toBe("Window a, wants attention");

    click("Window a, wants attention");
    expect(useWindowStore.getState().windows.find((w) => w.id === "a")?.attention).toBe(false);
    expect(button("a")?.hasAttribute("data-attention")).toBe(false);
  });

  it("ignores the focused window's request", () => {
    act(() => useWindowStore.getState().requestAttention("b"));
    expect(useWindowStore.getState().windows.find((w) => w.id === "b")?.attention).toBeFalsy();
  });

  it("answers the request of a window that comes on top any other way", () => {
    act(() => useWindowStore.getState().requestAttention("a"));
    act(() => useWindowStore.getState().hideWindow("b"));
    expect(useWindowStore.getState().windows.find((w) => w.id === "a")?.attention).toBe(false);
  });
});

describe("a window with a dialog", () => {
  const buttons = () => [...container.querySelectorAll<HTMLElement>("[data-task-id]")].map((b) => b.dataset.taskId);
  const focused = () => container.querySelector("[data-task-id] .opacity-100")?.closest<HTMLElement>("[data-task-id]");
  beforeEach(() => {
    act(() =>
      useWindowStore.setState({
        windows: [
          win("a", 1),
          win("save", 2, { parentId: "a", modal: true, focusedAt: 2 }),
          win("b", 3),
          win("c", 4, { isVisible: false }),
        ],
        nextZIndex: 5,
      }),
    );
  });

  it("has one button, whose press brings the dialog on top with the keyboard, and then minimises both", () => {
    expect(buttons()).toEqual(["a", "b", "c"]);
    click("Window a");
    expect(topVisibleWindowId()).toBe("save");
    expect(focusIntoWindowSoon).toHaveBeenCalledExactlyOnceWith("save");
    expect(focused()?.dataset.taskId).toBe("a");

    const shown = () =>
      useWindowStore
        .getState()
        .windows.filter((w) => w.isVisible)
        .map((w) => w.id);
    click("Window a");
    expect(shown()).toEqual(["b"]);
    click("Window a");
    expect(shown()).toEqual(["a", "save", "b"]);
    expect(topVisibleWindowId()).toBe("save");
  });

  it("shows the dialog's request for attention on its button", () => {
    act(() => useWindowStore.getState().requestAttention("save"));
    const wants = container.querySelector<HTMLElement>("[data-attention]");
    expect(wants?.dataset.taskId).toBe("a");
    expect(wants?.getAttribute("aria-label")).toBe("Window a, wants attention");
  });
});

describe("Taskbar while the phone's keyboard is up", () => {
  it("hides itself, and shows again once the field loses focus", async () => {
    const touchOnly = window.matchMedia;
    window.matchMedia = ((query: string) => ({
      matches: true,
      media: query,
      addEventListener: () => undefined,
      removeEventListener: () => undefined,
    })) as unknown as typeof window.matchMedia;
    const height = window.innerHeight;
    const stop = startKeyboardWatch();
    const field = document.createElement("input");
    document.body.append(field);
    const bar = () => container.querySelector<HTMLElement>("[data-testid=taskbar]")!;
    try {
      field.focus();
      await act(async () => {
        await new Promise((r) => setTimeout(r, 5));
        Object.defineProperty(window, "innerHeight", { value: height - 300, configurable: true });
        window.dispatchEvent(new Event("resize"));
      });
      expect(bar().className).toContain("hidden");
      expect(bar().className).not.toContain(" flex ");

      await act(async () => {
        field.blur();
        await new Promise((r) => setTimeout(r, 5));
      });
      expect(bar().className).toContain(" flex ");
    } finally {
      stop();
      field.remove();
      Object.defineProperty(window, "innerHeight", { value: height, configurable: true });
      window.matchMedia = touchOnly;
    }
  });
});

describe("a touch-only screen takes the touch sizes", () => {
  // jsdom evaluates no media query, so this checks the `touch:` variant (a touch-only screen of any width) is on each
  // taskbar button; the walk at 768x1024 and 1024x768 measures the result.
  it("raises Start, Search and every task button to 48 px high, Search to 44 wide", () => {
    const named = (label: string) => container.querySelector<HTMLButtonElement>(`button[aria-label="${label}"]`)!;
    expect(named("Start").className).toContain("touch:h-[48px]");
    expect(named("Search").className).toContain("touch:h-[48px]");
    expect(named("Search").className).toContain("touch:w-[44px]");
    for (const b of container.querySelectorAll("button[data-task-id]")) expect(b.className).toContain("touch:h-[48px]");
    expect(container.querySelectorAll("button[data-task-id]").length).toBeGreaterThan(0);
  });
});

describe("the task strip keeps the focused task in view", () => {
  // jsdom lays nothing out, so the strip and its tasks report a phone's sizes: a 61 px strip holding four 48 px tasks.
  const TASK = 48;
  const STRIP = 61;
  let scrolled: { left?: number }[];
  let restore: (() => void)[];

  beforeEach(() => {
    scrolled = [];
    restore = [];
    const stub = <K extends keyof HTMLElement>(key: K, get: (el: HTMLElement) => unknown) => {
      const original = Object.getOwnPropertyDescriptor(HTMLElement.prototype, key);
      Object.defineProperty(HTMLElement.prototype, key, {
        configurable: true,
        get(this: HTMLElement) {
          return get(this);
        },
      });
      restore.push(() => {
        if (original) Object.defineProperty(HTMLElement.prototype, key, original);
      });
    };
    const isStrip = (el: HTMLElement) => el.hasAttribute("data-task-strip");
    const tasks = (el: HTMLElement) => el.querySelectorAll("[data-task-id]").length;
    stub("clientWidth", (el) => (isStrip(el) ? STRIP : 0));
    stub("scrollWidth", (el) => (isStrip(el) ? tasks(el) * TASK : 0));
    stub("offsetWidth", (el) => (el.dataset.taskId ? TASK : 0));
    const rect = HTMLElement.prototype.getBoundingClientRect;
    HTMLElement.prototype.getBoundingClientRect = function (this: HTMLElement) {
      const strip = this.parentElement;
      const index = strip && this.dataset.taskId ? [...strip.children].indexOf(this) : 0;
      return { left: index * TASK, width: this.dataset.taskId ? TASK : 0 } as DOMRect;
    };
    restore.push(() => (HTMLElement.prototype.getBoundingClientRect = rect));
    HTMLElement.prototype.scrollTo = function (this: HTMLElement, options?: ScrollToOptions | number) {
      if (typeof options === "object") scrolled.push({ left: options.left });
    } as typeof HTMLElement.prototype.scrollTo;
    restore.push(() => delete (HTMLElement.prototype as { scrollTo?: unknown }).scrollTo);
  });

  afterEach(() => restore.forEach((undo) => undo()));

  it("scrolls the fourth window's task into the strip's view when that window takes focus", () => {
    act(() => root.unmount());
    useWindowStore.setState({
      windows: [win("a", 4), win("b", 1), win("c", 2), win("d", 3)],
      activeWorkspace: 1,
      nextZIndex: 5,
    });
    root = createRoot(container);
    act(() => root.render(<Taskbar />));
    expect(scrolled).toEqual([]);

    click("Window d");
    expect(top()).toBe("d");
    expect(scrolled.at(-1)).toEqual({ left: 4 * TASK - STRIP });
  });

  it("fades the end with tasks past it", () => {
    const strip = container.querySelector<HTMLElement>("[data-task-strip]");
    expect(strip?.className).toContain(
      "[mask-image:linear-gradient(to_right,black_max(calc(100%-16px),85%),transparent)]",
    );
  });
});

describe("the task strip and the windows button", () => {
  const stripOrButton = () => ({
    strip: container.querySelector("[data-task-strip]") !== null,
    button: container.querySelector("[data-windows-button]") !== null,
  });

  const draw = (matches: Record<string, boolean>) => {
    act(() => root.unmount());
    window.matchMedia = ((query: string) => ({
      matches: matches[query] ?? false,
      addEventListener: () => undefined,
      removeEventListener: () => undefined,
    })) as unknown as typeof window.matchMedia;
    root = createRoot(container);
    act(() => root.render(<Taskbar />));
  };

  afterEach(() => {
    delete (window as { matchMedia?: unknown }).matchMedia;
  });

  const TOUCH = "(hover: none) and (pointer: coarse)";
  const NARROW = "(max-width: 599px)";

  it("swaps the strip for the button on a screen that is touch-only and narrow", () => {
    draw({ [TOUCH]: true, [NARROW]: true });
    expect(stripOrButton()).toEqual({ strip: false, button: true });
  });

  it("keeps the strip on a touch tablet and on a narrow window with a mouse", () => {
    draw({ [TOUCH]: true });
    expect(stripOrButton()).toEqual({ strip: true, button: false });
    draw({ [NARROW]: true });
    expect(stripOrButton()).toEqual({ strip: true, button: false });
  });
});

describe("the taskbar and a full-screen window", () => {
  const bar = () => container.querySelector<HTMLElement>("[data-testid=taskbar]")!;
  const hidden = () => bar().classList.contains("hidden");
  const store = () => useWindowStore.getState();

  afterEach(() => {
    delete (window as { matchMedia?: unknown }).matchMedia;
  });

  it("is away while one is on top, and back while another window is", () => {
    act(() => store().setFullScreen("b", true));
    expect(hidden()).toBe(true);
    act(() => store().focusWindow("a"));
    expect(hidden()).toBe(false);
    act(() => store().focusWindow("b"));
    expect(hidden()).toBe(true);
    act(() => store().setFullScreen("b", false));
    expect(hidden()).toBe(false);
  });

  it("stays on a touch-only screen, which has no key to leave with", () => {
    window.matchMedia = ((query: string) => ({
      matches: query.includes("pointer: coarse"),
      addEventListener: () => undefined,
      removeEventListener: () => undefined,
    })) as never;
    act(() => root.unmount());
    root = createRoot(container);
    act(() => root.render(<Taskbar />));
    act(() => store().setFullScreen("b", true));
    expect(hidden()).toBe(false);
  });

  it("takes a window out of full screen from its menu's Restore, and changes nothing else of it", () => {
    act(() => store().setFullScreen("b", true));
    act(() => store().focusWindow("a"));
    act(() => {
      container
        .querySelector("[data-task-id=b]")!
        .dispatchEvent(new MouseEvent("contextmenu", { bubbles: true, cancelable: true }));
    });
    const row = [...document.querySelectorAll<HTMLElement>("[role=menuitem]")].find((r) => r.textContent === "Restore");
    act(() => row!.click());
    const b = store().windows.find((w) => w.id === "b")!;
    expect([b.fullScreen ?? false, b.isMaximized]).toEqual([false, false]);
  });
});

describe("Start's code", () => {
  it("is asked for once the page is idle, with no pointer or focus near the button, so the first press draws Start", async () => {
    let asked = 0;
    idle.length = 0;
    vi.resetModules();
    vi.doMock("./StartMenu", () => {
      asked += 1;
      return { StartMenu: () => <p>Start is open</p> };
    });
    const { Taskbar: FreshTaskbar } = await import("./Taskbar");
    act(() => root.render(<FreshTaskbar />));
    await vi.dynamicImportSettled();
    expect(asked).toBe(0);

    for (const task of idle) task();
    await vi.dynamicImportSettled();
    expect(asked).toBe(1);

    click("Start");
    expect(container.textContent).toContain("Start is open");
  });
});
