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

import { useWindowStore, type WindowInstance } from "../../store/windowStore";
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

describe("Taskbar while the phone's keyboard is up", () => {
  it("hides itself, and shows again once the field loses focus", async () => {
    const touchOnly = window.matchMedia;
    window.matchMedia = ((query: string) => ({ matches: true, media: query })) as unknown as typeof window.matchMedia;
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
