// @vitest-environment jsdom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { useWindowStore, type WindowInstance } from "../../shared/store/windowStore";
import { forgetLaunches, launchOf, served, startLaunch, watchPresses } from "./launches";
import { LinuxWindowBody } from "./LinuxWindowBody";
import { setLinuxSender, useLinuxWindowsStore } from "./linuxWindowsStore";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let host: HTMLElement;
let root: Root;
let sent: { type: string }[];

const win = (id: string, over: Partial<WindowInstance> = {}): WindowInstance => ({
  id,
  appId: "linux:gimp",
  title: id,
  workspaceId: 1,
  isVisible: true,
  isMaximized: false,
  position: { x: 40, y: 40 },
  size: { width: 600, height: 400 },
  zIndex: 1,
  ...over,
});

const pointer = (type: string, x: number, y: number) =>
  Object.assign(new MouseEvent(type, { bubbles: true, cancelable: true, button: 0, clientX: x, clientY: y }), {
    pointerId: 1,
    pointerType: "mouse",
  });
const cover = () => host.querySelector<HTMLElement>("[data-dialog-cover]");
const place = () => useWindowStore.getState().windows[0]?.position;

function show(decorations: "server" | "client", dialog: Partial<WindowInstance>) {
  useWindowStore.setState({ windows: [win("app"), win("save", { zIndex: 2, ...dialog })], nextZIndex: 3 });
  useLinuxWindowsStore.getState().add({
    toplevel: 5,
    windowId: "app",
    pid: 0,
    parent: null,
    modal: false,
    title: "GIMP",
    appId: "gimp",
    width: 600,
    height: 400,
    scale: 1,
    geometry: { x: 0, y: 0, width: 600, height: 400 },
    decorations,
    min: { width: 0, height: 0 },
    max: { width: 0, height: 0 },
  });
  act(() => root.render(<LinuxWindowBody windowId="app" />));
}

function drag(el: Element, from: [number, number], to: [number, number]) {
  act(() => {
    el.dispatchEvent(pointer("pointerdown", ...from));
    el.dispatchEvent(pointer("pointermove", ...to));
    el.dispatchEvent(pointer("pointerup", ...to));
    el.dispatchEvent(pointer("pointermove", 500, 500));
  });
}

beforeEach(() => {
  vi.stubGlobal(
    "ResizeObserver",
    class {
      observe() {}
      disconnect() {}
    },
  );
  HTMLElement.prototype.setPointerCapture = () => undefined;
  HTMLElement.prototype.hasPointerCapture = () => false;
  vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(null);
  sent = [];
  setLinuxSender((m) => sent.push(m as { type: string }));
  useLinuxWindowsStore.getState().clear();
  host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
});

afterEach(() => {
  act(() => root.unmount());
  host.remove();
  setLinuxSender(null);
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("a Linux window's body under a modal dialog", () => {
  it("lets no press through to the app, and is open again when the dialog isn't modal", () => {
    show("server", { parentId: "app", modal: true });
    const pressed = () => sent.filter((m) => m.type.startsWith("pointer")).length;
    drag(cover()!, [300, 200], [320, 220]);
    expect(pressed()).toBe(0);
    expect(place()).toEqual({ x: 40, y: 40 });

    act(() => useWindowStore.getState().linkDialogs([{ id: "save", parentId: "app", modal: false }]));
    expect(cover()).toBeNull();
    drag(host.querySelector("[data-linux-window]")!, [300, 200], [320, 220]);
    expect(pressed()).toBeGreaterThan(0);
  });

  it("still moves an app that draws its own title bar, by its top and nowhere else", () => {
    show("client", { parentId: "app", modal: true });
    drag(cover()!, [300, 60], [350, 90]);
    expect(place()).toEqual({ x: 40, y: 40 });
    drag(cover()!, [300, 20], [301, 21]);
    expect(place()).toEqual({ x: 40, y: 40 });
    drag(cover()!, [300, 20], [350, 45]);
    expect(place()).toEqual({ x: 90, y: 65 });
    expect(useWindowStore.getState().windows[1]?.position).toEqual({ x: 40, y: 40 });
  });
});

describe("the keyboard when a Linux window opens", () => {
  /** The owner's own field, in another window, holds the keyboard while GIMP opens on top. */
  function opens(before: () => void): string {
    const field = document.createElement("input");
    const own = document.createElement("div");
    own.dataset.windowId = "notes";
    own.append(field);
    document.body.append(own);
    let now = 1_000;
    vi.spyOn(performance, "now").mockImplementation(() => (now += 1));
    const frames: FrameRequestCallback[] = [];
    vi.stubGlobal("requestAnimationFrame", (f: FrameRequestCallback) => frames.push(f));
    const stop = watchPresses();
    field.focus();
    before();
    useWindowStore.setState({
      windows: [win("notes", { appId: "notepad" }), win("app", { zIndex: 2 })],
      nextZIndex: 3,
    });
    act(() =>
      root.render(
        <div data-window-id="app">
          <div data-window-content>
            <LinuxWindowBody windowId="app" />
          </div>
        </div>,
      ),
    );
    for (let frame = frames.shift(); frame; frame = frames.shift()) frame(0);
    stop();
    const holder = document.activeElement?.closest("[data-window-id]")?.getAttribute("data-window-id") ?? "none";
    own.remove();
    forgetLaunches();
    return holder;
  }
  const start = () => startLaunch("linux:gimp");
  const comes = () => served(launchOf({ launch: "", appId: "gimp", pid: 9 })!, "app", 9);
  const types = () => document.activeElement!.dispatchEvent(new KeyboardEvent("keydown", { key: "a", bubbles: true }));

  it("goes to an app the owner started and waited for", () => {
    expect(opens(() => (types(), start(), comes()))).toBe("app");
  });

  it("stays where the owner has typed since the start", () => {
    expect(opens(() => (start(), types(), comes()))).toBe("notes");
  });

  it("stays where it is for a window nobody started from the desktop", () => {
    expect(opens(() => undefined)).toBe("notes");
  });
});

describe("what an app is told of its size", () => {
  it("says full screen with the new size, and that it ended with the old one", () => {
    const size = { width: 600, height: 400 };
    vi.spyOn(HTMLElement.prototype, "clientWidth", "get").mockImplementation(() => size.width);
    vi.spyOn(HTMLElement.prototype, "clientHeight", "get").mockImplementation(() => size.height);
    show("server", {});
    const told = () => sent.filter((m) => m.type === "configure");
    expect(told()).toEqual([]);

    Object.assign(size, { width: 1600, height: 1000 });
    act(() => useWindowStore.getState().setFullScreen("app", true));
    const configure = { type: "configure", toplevel: 5, maximized: false };
    expect(told()).toEqual([{ ...configure, width: 1600, height: 1000, fullscreen: true }]);

    Object.assign(size, { width: 600, height: 400 });
    act(() => useWindowStore.getState().setFullScreen("app", false));
    expect(told()[1]).toEqual({ ...configure, width: 600, height: 400, fullscreen: false });
  });
});

describe("how soon an app hears of a new size", () => {
  const size = { width: 600, height: 400 };
  let changed: () => void;
  beforeEach(() => {
    vi.useFakeTimers({
      toFake: ["setTimeout", "clearTimeout", "requestAnimationFrame", "cancelAnimationFrame", "performance"],
    });
    Object.assign(size, { width: 600, height: 400 });
    vi.spyOn(HTMLElement.prototype, "clientWidth", "get").mockImplementation(() => size.width);
    vi.spyOn(HTMLElement.prototype, "clientHeight", "get").mockImplementation(() => size.height);
    const observers: { seen: () => void; on: boolean }[] = [];
    vi.stubGlobal(
      "ResizeObserver",
      class {
        own: { seen: () => void; on: boolean };
        constructor(seen: () => void) {
          this.own = { seen, on: true };
          observers.push(this.own);
        }
        observe() {}
        disconnect() {
          this.own.on = false;
        }
      },
    );
    changed = () => observers.filter((o) => o.on).forEach((o) => o.seen());
    show("server", {});
    // A whole number of the browser's pictures, so that the next one is 16 ms away.
    vi.advanceTimersByTime(64 * 16);
  });
  afterEach(() => {
    act(() => root.unmount());
    vi.useRealTimers();
    root = createRoot(host);
  });

  const widths = () => sent.filter((m) => m.type === "configure").map((m) => (m as unknown as { width: number }).width);
  /** The browser tells of a new size once in each picture it draws, 16 ms apart. */
  const becomes = (width: number) => {
    size.width = width;
    changed();
  };
  const lets = (type: "pointerup" | "pointercancel") => window.dispatchEvent(pointer(type, 0, 0));

  it("sends the first change with the browser's next picture", () => {
    becomes(610);
    expect(widths()).toEqual([]);
    vi.advanceTimersByTime(16);
    expect(widths()).toEqual([610]);
  });

  it("sends one size every 33 ms while the edge moves, the one it has by then, and the last one", () => {
    const start = performance.now();
    const at: number[] = [];
    setLinuxSender((m) => {
      sent.push(m as { type: string });
      at.push(performance.now() - start);
    });
    for (let i = 1; i <= 12; i++) {
      becomes(600 + i);
      vi.advanceTimersByTime(16);
    }
    vi.advanceTimersByTime(1000);
    expect(at).toEqual([16, 49, 82, 115, 148, 181]);
    expect(widths()).toEqual([601, 604, 606, 608, 610, 612]);
  });

  it("sends the last size at once when the pointer lets go, and only once", () => {
    for (const type of ["pointerup", "pointercancel"] as const) {
      becomes(size.width + 10);
      vi.advanceTimersByTime(16);
      becomes(size.width + 7);
      const before = widths().length;
      // The end of a drag lays its last move out, after the window has heard of it.
      window.addEventListener(type, () => becomes(size.width + 5), { once: true });
      lets(type);
      vi.advanceTimersByTime(1);
      expect(widths().slice(before)).toEqual([size.width]);
      vi.advanceTimersByTime(1000);
      expect(widths().length).toBe(before + 1);
    }
  });

  it("sends nothing when the pointer lets go and the size is the one the app has", () => {
    lets("pointerup");
    becomes(610);
    vi.advanceTimersByTime(16);
    lets("pointerup");
    vi.advanceTimersByTime(1000);
    expect(widths()).toEqual([610]);
  });

  it("sends a window maximised in the middle of a drag once, at once, with its new size", () => {
    becomes(610);
    vi.advanceTimersByTime(16);
    becomes(617);
    Object.assign(size, { width: 1600, height: 1000 });
    act(() => useWindowStore.getState().maximizeWindow("app"));
    const told = () => sent.filter((m) => m.type === "configure").slice(1);
    const configure = { type: "configure", toplevel: 5, fullscreen: false };
    expect(told()).toEqual([{ ...configure, width: 1600, height: 1000, maximized: true }]);
    vi.advanceTimersByTime(1000);
    expect(told().length).toBe(1);
  });
});

describe("an app that resizes itself by its own edge, on a half", () => {
  const { innerWidth, innerHeight } = window;
  beforeEach(() => {
    window.innerWidth = 1600;
    window.innerHeight = 1000;
    vi.stubGlobal("requestAnimationFrame", () => 1);
    vi.stubGlobal("cancelAnimationFrame", () => undefined);
    useWindowStore.setState({ snapSplits: {}, activeWorkspace: 1 });
  });
  afterEach(() => {
    window.innerWidth = innerWidth;
    window.innerHeight = innerHeight;
  });

  /** The app asks for `action` during a press, and the pointer goes on to `to`. */
  function asks(action: "resize" | "move", edges: string, from: [number, number], to: [number, number]) {
    const el = host.querySelector("[data-linux-window]")!;
    act(() => {
      el.dispatchEvent(pointer("pointerdown", ...from));
      el.dispatchEvent(pointer("pointermove", ...from));
    });
    act(() => useLinuxWindowsStore.getState().setRequest({ windowId: "app", action, edges }));
    act(() => {
      el.dispatchEvent(pointer("pointermove", ...to));
      el.dispatchEvent(pointer("pointerup", ...to));
    });
  }
  const boxes = () =>
    useWindowStore.getState().windows.map((w) => [w.position.x, w.position.y, w.size.width, w.size.height]);
  const halves = (min: { width: number; height: number }) => {
    show("client", { appId: "notepad" });
    act(() => {
      useLinuxWindowsStore.getState().update("app", { min });
      useWindowStore.getState().snapWindow("app", "right");
      useWindowStore.getState().snapWindow("save", "left");
    });
  };

  it("moves the line, and stops at the app's own minimum with its frame", () => {
    halves({ width: 640, height: 300 });
    asks("resize", "w", [801, 400], [881, 400]);
    expect(boxes()).toEqual([
      [880, 0, 720, 956],
      [0, 0, 880, 956],
    ]);
    asks("resize", "w", [881, 400], [1500, 400]);
    expect(boxes()[0]).toEqual([958, 0, 642, 956]);
  });

  it("leaves its half by an outer edge or its title bar, and the other window its place", () => {
    halves({ width: 0, height: 0 });
    asks("resize", "s", [1200, 955], [1200, 755]);
    expect([useWindowStore.getState().windows[0]?.snapState, boxes()]).toEqual([
      undefined,
      [
        [800, 0, 800, 756],
        [0, 0, 800, 956],
      ],
    ]);
    act(() => useWindowStore.getState().snapWindow("app", "right"));
    asks("move", "", [1200, 10], [1100, 60]);
    expect(useWindowStore.getState().windows[0]?.snapState).toBeUndefined();
    expect(boxes()[0]?.slice(0, 2)).toEqual([700, 50]);
  });
});
