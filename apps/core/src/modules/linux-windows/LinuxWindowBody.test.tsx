// @vitest-environment jsdom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { useWindowStore, type WindowInstance } from "../../shared/store/windowStore";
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
