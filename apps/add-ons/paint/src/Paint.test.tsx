// @vitest-environment jsdom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { SystemProvider, type SystemHandle } from "@imbatranim/ui";
import { Paint } from "./Paint";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
Element.prototype.getAnimations ??= () => [];

const noop = () => {};
const unsubscribe = () => noop;
const system = {
  protocolVersion: 2,
  appId: "paint",
  windowId: "w1",
  fs: { downloadUrl: () => "", upload: vi.fn() },
  window: { setTitle: noop, onCloseRequest: unsubscribe },
  intents: { consume: () => undefined as never },
  shortcuts: { register: unsubscribe, document: unsubscribe },
  notify: () => "",
  on: unsubscribe,
} as unknown as SystemHandle;

let container: HTMLDivElement;
let root: Root;
let observed: ResizeObserverCallback[] = [];

function mockWindow(phone: boolean, width: number, height: number) {
  window.matchMedia = ((query: string) => ({
    matches: query === "(max-width: 599px)" ? phone : false,
    addEventListener: noop,
    removeEventListener: noop,
  })) as unknown as typeof window.matchMedia;
  Object.defineProperty(HTMLElement.prototype, "clientWidth", { configurable: true, get: () => width });
  Object.defineProperty(HTMLElement.prototype, "clientHeight", { configurable: true, get: () => height });
}

beforeEach(() => {
  observed = [];
  globalThis.ResizeObserver = class {
    constructor(cb: ResizeObserverCallback) {
      observed.push(cb);
    }
    observe() {}
    unobserve() {}
    disconnect() {}
  } as unknown as typeof ResizeObserver;
  HTMLCanvasElement.prototype.getContext = (() => ({
    fillRect: noop,
  })) as unknown as typeof HTMLCanvasElement.prototype.getContext;
  container = document.createElement("div");
  document.body.append(container);
  root = createRoot(container);
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
});

async function render() {
  await act(async () => {
    root.render(
      <SystemProvider system={system}>
        <Paint windowId="w1" />
      </SystemProvider>,
    );
  });
  await act(async () => observed.forEach((cb) => cb([], {} as ResizeObserver)));
}

const swatches = () => container.querySelectorAll('button[aria-label^="Colour #"]');
const canvasWidth = () => container.querySelector("canvas")?.style.width;

describe("Paint on a small window", () => {
  it("opens an 800x600 canvas zoomed to fit a phone's window", async () => {
    // The scroller is 313 x 500; minus the 24 px padding that leaves 289 x 476: 289 / 800 = 0.36125 -> 36%.
    mockWindow(true, 313, 500);
    await render();
    expect(canvasWidth()).toBe("288px");
    expect(container.querySelector("canvas")?.style.height).toBe("216px");
  });

  it("offers Fit in the zoom menu, selected at first, on a window narrower than the canvas", async () => {
    // 426 x 276 after the padding: 276 / 600 = 0.46 decides -> 368 px.
    mockWindow(false, 450, 300);
    await render();
    expect(canvasWidth()).toBe("368px");
    expect(container.querySelector('[aria-label="Zoom"]')?.textContent).toContain("Fit");
  });

  it("keeps 100% where the canvas already fits", async () => {
    mockWindow(false, 1000, 800);
    await render();
    expect(canvasWidth()).toBe("800px");
  });

  it("folds the nine colours into one swatch button under 600 px", async () => {
    mockWindow(true, 313, 500);
    await render();
    expect(swatches()).toHaveLength(0);
    expect(container.querySelector('button[aria-label="Colours"]')).not.toBeNull();
  });

  it("shows the whole swatch row from 600 px up", async () => {
    mockWindow(false, 800, 500);
    await render();
    expect(swatches()).toHaveLength(9);
    expect(container.querySelector('button[aria-label="Colours"]')).toBeNull();
  });
});
