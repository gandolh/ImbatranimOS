// @vitest-environment jsdom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi, type Mock } from "vitest";

const { focusIntoWindowSoon } = vi.hoisted(() => ({ focusIntoWindowSoon: vi.fn() }));
vi.mock("../window/focusIntoWindow", () => ({ focusIntoWindowSoon }));
vi.mock("../../../manifest", () => ({ APP_REGISTRY: [] }));

import { useWindowStore, type WindowInstance } from "../../store/windowStore";
import { WindowsSheet } from "./WindowsSheet";

Element.prototype.getAnimations ??= () => [];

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

let host: HTMLElement;
let root: Root;
let onOpenChange: Mock<(open: boolean) => void>;

const rows = () => [...document.body.querySelectorAll<HTMLElement>("[data-window-row]")];
const rowIds = () => rows().map((r) => r.dataset.windowRow);
const press = (el: Element | null | undefined) => {
  if (!el) throw new Error("nothing to press");
  act(() => {
    el.dispatchEvent(new MouseEvent("click", { bubbles: true }));
  });
};

async function show() {
  await act(async () => {
    root.render(<WindowsSheet open onOpenChange={onOpenChange} layer={{ current: host }} />);
  });
}

beforeEach(() => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  vi.clearAllMocks();
  onOpenChange = vi.fn<(open: boolean) => void>();
  useWindowStore.setState({
    windows: [win("a", 1), win("b", 3), win("c", 2, { isVisible: false }), win("w2", 9, { workspaceId: 2 })],
    activeWorkspace: 1,
    nextZIndex: 10,
    closeGuards: {},
  });
  host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
});

afterEach(() => {
  act(() => root.unmount());
  host.remove();
});

describe("the windows sheet", () => {
  it("lists the active workspace's windows, the most recently focused first, minimised ones marked", async () => {
    await show();
    expect(rowIds()).toEqual(["b", "c", "a"]);
    expect(rows()[1]?.textContent).toContain("minimised");
    expect(rows()[0]?.textContent).not.toContain("minimised");
  });

  it("says a window's progress in its row", async () => {
    act(() => useWindowStore.getState().setWindowProgress("a", { state: "normal", value: 40 }));
    await show();
    expect(rows()[2]?.textContent).toContain("40% done");
  });

  it("a tap on a row restores a minimised window, raises it, moves focus into it and closes the sheet", async () => {
    await show();
    press(rows()[1]?.querySelector("button"));
    const c = useWindowStore.getState().windows.find((w) => w.id === "c");
    expect(c?.isVisible).toBe(true);
    expect(c?.zIndex).toBe(10);
    expect(onOpenChange).toHaveBeenCalledExactlyOnceWith(false);
    expect(focusIntoWindowSoon).toHaveBeenCalledExactlyOnceWith("c");
  });

  it("closes a window through its own close path, so a guard that says no keeps it", async () => {
    await show();
    useWindowStore.getState().registerCloseGuard("a", () => false);
    press(document.body.querySelector('[aria-label="Close Window a"]'));
    expect(useWindowStore.getState().windows.some((w) => w.id === "a")).toBe(true);

    press(document.body.querySelector('[aria-label="Close Window b"]'));
    expect(useWindowStore.getState().windows.some((w) => w.id === "b")).toBe(false);
    expect(rowIds()).toEqual(["c", "a"]);
    expect(onOpenChange).not.toHaveBeenCalled();
  });

  it("closes the sheet when a window asks before it closes, so the question is not under the backdrop", async () => {
    await show();
    useWindowStore.getState().registerCloseGuard("a", () => new Promise<boolean>(() => undefined));
    press(document.body.querySelector('[aria-label="Close Window a"]'));
    expect(useWindowStore.getState().pendingCloses.has("a")).toBe(true);
    expect(onOpenChange).toHaveBeenCalledExactlyOnceWith(false);
  });

  it("says so when no window is open", async () => {
    useWindowStore.setState({ windows: [] });
    await show();
    expect(rows()).toEqual([]);
    expect(document.body.textContent).toContain("No windows are open.");
  });
});
