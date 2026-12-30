// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { LinuxWindowsConnection } from "./connection";
import { useLinuxWindowsStore } from "./linuxWindowsStore";
import { useWindowStore, type WindowInstance } from "../../shared/store/windowStore";

class FakeSocket {
  static last: FakeSocket | null = null;
  static OPEN = 1;
  readyState = 1;
  binaryType = "arraybuffer";
  sent: unknown[] = [];
  onopen: (() => void) | null = null;
  onmessage: ((ev: { data: string }) => void) | null = null;
  onclose: ((ev: { code: number }) => void) | null = null;
  url: string;
  constructor(url: string) {
    this.url = url;
    FakeSocket.last = this;
  }
  send(data: string) {
    this.sent.push(JSON.parse(data));
  }
  close() {}
  /** The backend's side: one message to the tab. */
  say(message: object) {
    this.onmessage?.({ data: JSON.stringify(message) });
  }
}

const GEOMETRY = { x: 0, y: 0, width: 600, height: 400 };
const created = (toplevel: number, app = "foot") => ({
  type: "toplevel_created",
  toplevel,
  title: app,
  app_id: app,
  width: 600,
  height: 400,
  scale: 1,
  geometry: GEOMETRY,
  decorations: "server",
  min_width: 0,
  min_height: 0,
  max_width: 0,
  max_height: 0,
});

let connection: LinuxWindowsConnection;

function openTab(): FakeSocket {
  useWindowStore.getState().restoreLayout();
  connection = new LinuxWindowsConnection();
  connection.start();
  const ws = FakeSocket.last!;
  ws.onopen?.();
  return ws;
}

function reload(): FakeSocket {
  useWindowStore.getState().persistLayout();
  connection.stop();
  useWindowStore.setState({ windows: [], nextZIndex: 1, activeWorkspace: 1, snapSplits: {} });
  useLinuxWindowsStore.getState().clear();
  return openTab();
}

const linuxWindows = (): WindowInstance[] =>
  useWindowStore.getState().windows.filter((w) => w.appId.startsWith("linux:"));

beforeEach(() => {
  vi.stubGlobal("WebSocket", FakeSocket);
  vi.stubGlobal("requestAnimationFrame", () => 0);
  sessionStorage.clear();
  localStorage.clear();
  window.innerWidth = 1600;
  window.innerHeight = 1000;
  useWindowStore.setState({ windows: [], nextZIndex: 1, activeWorkspace: 1 });
  useLinuxWindowsStore.getState().clear();
});

afterEach(() => {
  connection?.stop();
  vi.unstubAllGlobals();
});

describe("Linux windows after a reload", () => {
  it("come back where they were while their app still runs", () => {
    const ws = openTab();
    ws.say({ type: "session", resumed: false });
    ws.say(created(5));
    const [win] = linuxWindows();
    const store = useWindowStore.getState();
    store.updatePosition(win.id, { x: 410, y: 120 });
    store.updateSize(win.id, { width: 820, height: 530 });
    store.moveWindowToWorkspace(win.id, 3);

    const again = reload();
    expect(linuxWindows()).toEqual([]);
    again.say({ type: "session", resumed: true });
    again.say(created(5));
    again.say({ type: "cursor", name: "default" });

    const [back] = linuxWindows();
    expect(back.position).toEqual({ x: 410, y: 120 });
    expect(back.size).toEqual({ width: 820, height: 530 });
    expect(back.workspaceId).toBe(3);
    expect(back.isMaximized).toBe(false);
  });

  it("come back maximized when they were", () => {
    const ws = openTab();
    ws.say({ type: "session", resumed: false });
    ws.say(created(2, "firefox"));
    const [win] = linuxWindows();
    useWindowStore.getState().maximizeWindow(win.id);

    const again = reload();
    again.say({ type: "session", resumed: true });
    again.say(created(2, "firefox"));
    expect(linuxWindows()[0].isMaximized).toBe(true);
  });

  it("come back full screen when they were, and leave it for the place they had", () => {
    const ws = openTab();
    ws.say({ type: "session", resumed: false });
    ws.say(created(2, "mpv"));
    const [win] = linuxWindows();
    useWindowStore.getState().updatePosition(win.id, { x: 410, y: 120 });
    ws.say({ type: "request", toplevel: 2, action: "fullscreen" });

    const again = reload();
    again.say({ type: "session", resumed: true });
    again.say(created(2, "mpv"));
    expect(linuxWindows()[0].fullScreen).toBe(true);
    again.say({ type: "request", toplevel: 2, action: "unfullscreen" });
    const [back] = linuxWindows();
    expect([back.fullScreen ?? false, back.isMaximized, back.position]).toEqual([false, false, { x: 410, y: 120 }]);
  });

  it("come back on their half, with the line where it was", () => {
    const ws = openTab();
    ws.say({ type: "session", resumed: false });
    ws.say(created(2));
    const store = () => useWindowStore.getState();
    store().snapWindow(linuxWindows()[0].id, "left");
    store().setSnapSplit(1, { x: 0.3, left: 0.5, right: 0.5 });

    const again = reload();
    again.say({ type: "session", resumed: true });
    again.say(created(2));
    again.say({ type: "cursor", name: "default" });
    const [back] = linuxWindows();
    expect([back.snapState, back.position, back.size]).toEqual(["left", { x: 0, y: 0 }, { width: 480, height: 956 }]);
    store().setSnapSplit(1, { x: 0.4, left: 0.5, right: 0.5 });
    expect(linuxWindows()[0].size.width).toBe(640);
  });

  it("leave no line behind when their app stopped meanwhile", () => {
    const ws = openTab();
    ws.say({ type: "session", resumed: false });
    ws.say(created(2));
    useWindowStore.getState().snapWindow(linuxWindows()[0].id, "left");
    useWindowStore.getState().setSnapSplit(1, { x: 0.3, left: 0.5, right: 0.5 });

    const again = reload();
    again.say({ type: "session", resumed: true });
    again.say({ type: "cursor", name: "default" });
    expect(useWindowStore.getState().snapSplits).toEqual({});
  });

  it("keep their places across two reloads in a row", () => {
    const ws = openTab();
    ws.say({ type: "session", resumed: false });
    ws.say(created(5));
    useWindowStore.getState().updatePosition(linuxWindows()[0].id, { x: 300, y: 200 });
    reload();
    const third = reload();
    third.say({ type: "session", resumed: true });
    third.say(created(5));
    expect(linuxWindows()[0].position).toEqual({ x: 300, y: 200 });
  });

  it("open nothing for an app that stopped, and drop its place", () => {
    const ws = openTab();
    ws.say({ type: "session", resumed: false });
    ws.say(created(5));
    useWindowStore.getState().updatePosition(linuxWindows()[0].id, { x: 410, y: 120 });

    const again = reload();
    again.say({ type: "session", resumed: true });
    again.say({ type: "cursor", name: "default" });
    expect(linuxWindows()).toEqual([]);

    again.say(created(6));
    expect(linuxWindows()[0].position).not.toEqual({ x: 410, y: 120 });
    useWindowStore.getState().persistLayout();
    const saved = JSON.parse(sessionStorage.getItem("imbatranimos:window-layout")!) as {
      linux?: { toplevel: number };
    }[];
    expect(saved.map((p) => p.linux?.toplevel)).toEqual([6]);
  });

  it("give a new session no old places, even under the same ids", () => {
    const ws = openTab();
    ws.say({ type: "session", resumed: false });
    ws.say(created(1));
    useWindowStore.getState().updatePosition(linuxWindows()[0].id, { x: 410, y: 120 });

    const again = reload();
    again.say({ type: "session", resumed: false });
    again.say(created(1));
    expect(linuxWindows()[0].position).not.toEqual({ x: 410, y: 120 });
  });

  it("come back where they were after the socket drops and reconnects", () => {
    const ws = openTab();
    ws.say({ type: "session", resumed: false });
    ws.say(created(5));
    useWindowStore.getState().updatePosition(linuxWindows()[0].id, { x: 250, y: 90 });

    vi.useFakeTimers();
    ws.onclose?.({ code: 1006 });
    expect(linuxWindows()).toEqual([]);
    vi.advanceTimersByTime(1000);
    vi.useRealTimers();
    const again = FakeSocket.last!;
    expect(again).not.toBe(ws);
    again.onopen?.();
    again.say({ type: "session", resumed: true });
    again.say(created(5));
    expect(linuxWindows()[0].position).toEqual({ x: 250, y: 90 });
  });
});

describe("a maximised Linux window", () => {
  const maximisedAtItsOwnPlace = () => {
    const ws = openTab();
    ws.say({ type: "session", resumed: false });
    ws.say(created(5));
    const { id } = linuxWindows()[0];
    useWindowStore.getState().updatePosition(id, { x: 260, y: 98 });
    useWindowStore.getState().updateSize(id, { width: 760, height: 560 });
    useWindowStore.getState().maximizeWindow(id);
    return ws;
  };
  const restored = () => {
    useWindowStore.getState().restoreWindow(linuxWindows()[0].id);
    const { isMaximized, position, size } = linuxWindows()[0];
    return { isMaximized, position, size };
  };
  const OWN = { isMaximized: false, position: { x: 260, y: 98 }, size: { width: 760, height: 560 } };

  it("goes back to its own place and size after the socket drops and comes back", () => {
    const ws = maximisedAtItsOwnPlace();
    vi.useFakeTimers();
    ws.onclose?.({ code: 1006 });
    vi.advanceTimersByTime(1000);
    vi.useRealTimers();
    const again = FakeSocket.last;
    expect(again).not.toBe(ws);
    again?.onopen?.();
    again?.say({ type: "session", resumed: true });
    again?.say(created(5));
    expect(restored()).toEqual(OWN);
  });

  it("goes back to them after a reload", () => {
    maximisedAtItsOwnPlace();
    const again = reload();
    again.say({ type: "session", resumed: true });
    again.say(created(5));
    expect(restored()).toEqual(OWN);
  });
});

describe("a Linux app opened again", () => {
  const start = () => {
    const ws = openTab();
    ws.say({ type: "session", resumed: false });
    return ws;
  };
  const put = (x: number, y: number) => {
    const { id } = linuxWindows()[0];
    useWindowStore.getState().updatePosition(id, { x, y });
    useWindowStore.getState().updateSize(id, { width: 900, height: 640 });
    return id;
  };

  it("opens where its window was closed, at its own size", () => {
    const ws = start();
    ws.say(created(5));
    const id = put(410, 120);
    useWindowStore.getState().closeWindow(id);
    expect(ws.sent).toContainEqual({ type: "close", toplevel: 5 });
    expect(linuxWindows()).toHaveLength(1);
    ws.say({ type: "toplevel_destroyed", toplevel: 5 });
    expect(linuxWindows()).toEqual([]);

    ws.say(created(6));
    expect(linuxWindows()[0]).toMatchObject({ position: { x: 410, y: 120 }, size: { width: 602, height: 432 } });
    ws.say(created(7, "gimp"));
    expect(linuxWindows()[1].position).toEqual({ x: 499, y: 262 });
  });

  it("opens there as well when the app closed its window itself", () => {
    const ws = start();
    ws.say(created(5));
    put(410, 120);
    ws.say({ type: "toplevel_destroyed", toplevel: 5 });
    ws.say(created(6));
    expect(linuxWindows()[0].position).toEqual({ x: 410, y: 120 });
  });

  it("closed maximised: opens floating at its place, since the size is the app's", () => {
    const ws = start();
    ws.say(created(5));
    useWindowStore.getState().maximizeWindow(put(410, 120));
    ws.say({ type: "toplevel_destroyed", toplevel: 5 });
    ws.say(created(6));
    expect(linuxWindows()[0]).toMatchObject({
      isMaximized: false,
      position: { x: 410, y: 120 },
      size: { width: 602, height: 432 },
    });
  });

  it("after a reload is where this tab had it, not where the app was last closed", () => {
    const ws = start();
    ws.say(created(4));
    put(700, 300);
    ws.say({ type: "toplevel_destroyed", toplevel: 4 });
    ws.say(created(5));
    put(410, 120);

    const again = reload();
    again.say({ type: "session", resumed: true });
    again.say(created(5));
    expect(linuxWindows()[0]).toMatchObject({ position: { x: 410, y: 120 }, size: { width: 900, height: 640 } });
  });

  it("does not take a dropped socket for a close", () => {
    const ws = start();
    ws.say(created(4));
    put(700, 300);
    ws.say({ type: "toplevel_destroyed", toplevel: 4 });
    ws.say(created(5));
    put(410, 120);
    ws.onclose?.({ code: 1006 });
    expect(linuxWindows()).toEqual([]);

    connection.stop();
    const again = openTab();
    again.say({ type: "session", resumed: false });
    again.say(created(1));
    expect(linuxWindows()[0].position).toEqual({ x: 700, y: 300 });
  });
});
