// @vitest-environment jsdom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("../window/focusIntoWindow", () => ({ focusIntoWindowSoon: vi.fn() }));
vi.mock("../../../manifest", () => ({ APP_REGISTRY: [] }));

import { useWindowStore, type WindowInstance } from "../../store/windowStore";
import { WindowsButton } from "./WindowsButton";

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

beforeAll(async () => {
  await import("./WindowsSheet");
});

const button = () => host.querySelector<HTMLButtonElement>("[data-windows-button]");

beforeEach(() => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  useWindowStore.setState({
    windows: [win("a", 1), win("b", 2), win("c", 3, { isVisible: false }), win("w2", 4, { workspaceId: 2 })],
    activeWorkspace: 1,
    nextZIndex: 5,
  });
  host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
});

afterEach(() => {
  act(() => root.unmount());
  document.body.querySelectorAll("[data-windows-layer]").forEach((n) => n.remove());
  host.remove();
});

async function mount() {
  await act(async () => {
    root.render(<WindowsButton />);
  });
}

/**
 * Waits for `check` to pass. It gives up between two `act`s and never inside one, as `vi.waitFor` can: an `act` that is
 * still open holds back the render of the next test.
 */
async function eventually(check: () => void) {
  const end = performance.now() + 3_000;
  for (;;) {
    await act(async () => {
      await new Promise((r) => setTimeout(r, 0));
    });
    try {
      check();
      return;
    } catch (err) {
      if (performance.now() > end) throw err;
    }
  }
}

describe("the windows button", () => {
  it("counts the active workspace's windows, minimised ones included", async () => {
    await mount();
    expect(button()?.textContent).toBe("3");
    expect(button()?.getAttribute("aria-label")).toBe("Windows, 3 open");
    act(() => useWindowStore.getState().closeWindow("a"));
    expect(button()?.textContent).toBe("2");
  });

  it("counts no dialog, and shows the request of one for its window", async () => {
    act(() =>
      useWindowStore.setState((s) => ({
        windows: [{ ...s.windows[0]!, id: "save", parentId: "a", zIndex: 0 }, ...s.windows],
      })),
    );
    await mount();
    expect(button()?.textContent).toBe("3");
    act(() => useWindowStore.getState().requestAttention("save"));
    expect(button()?.getAttribute("aria-label")).toBe("Windows, 3 open, one wants attention");
  });

  it("shows 0 with no windows and still opens the sheet, which says so", async () => {
    useWindowStore.setState({ windows: [] });
    await mount();
    expect(button()?.textContent).toBe("0");
    await act(async () => {
      button()?.dispatchEvent(new MouseEvent("click", { bubbles: true }));
    });
    await eventually(() => {
      expect(document.body.textContent).toContain("No windows are open.");
    });
  });

  it("carries the attention marker while another window than the focused one asks for it", async () => {
    await mount();
    expect(button()?.hasAttribute("data-attention")).toBe(false);
    act(() => useWindowStore.getState().requestAttention("a"));
    expect(button()?.hasAttribute("data-attention")).toBe(true);
    expect(button()?.getAttribute("aria-label")).toBe("Windows, 3 open, one wants attention");
    act(() => useWindowStore.getState().focusWindow("a"));
    expect(button()?.hasAttribute("data-attention")).toBe(false);
  });
});
