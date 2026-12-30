// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { buildWaylandUrl, LinuxWindowsConnection } from "./connection";
import { useLinuxWindowsStore } from "./linuxWindowsStore";
import { PAGE_ID } from "../../shared/lib/desktopLayout";
import { readWindowPlace } from "../../shared/store/windowPlaces";
import { topVisibleWindowId, useWindowStore, type WorkspaceId } from "../../shared/store/windowStore";
import { dropLaunch, forgetLaunches, LAUNCH_WAIT_MS, startLaunch } from "./launches";
import { streamStats, useStreamStatsSwitch } from "./streamStats";
import { useNotificationStore } from "../../shared/store/notificationStore";
import { useAuthStore } from "../auth/store/authStore";

class FakeSocket {
  static all: FakeSocket[] = [];
  static OPEN = 1;
  readyState = 1;
  binaryType = "arraybuffer";
  sent: { type: string; toplevel?: number }[] = [];
  closed = false;
  onopen: (() => void) | null = null;
  onmessage: ((ev: { data: string | ArrayBuffer }) => void) | null = null;
  onclose: ((ev: { code: number }) => void) | null = null;
  url: string;
  constructor(url: string) {
    this.url = url;
    FakeSocket.all.push(this);
  }
  send(data: string) {
    this.sent.push(JSON.parse(data) as { type: string; toplevel?: number });
  }
  close() {
    this.closed = true;
  }
  say(message: object) {
    this.onmessage?.({ data: JSON.stringify(message) });
  }
}

class BrokenDecoder {
  static isConfigSupported = vi.fn(async () => ({ supported: true }));
  state = "unconfigured";
  readonly onError: (e: unknown) => void;
  constructor(init: { error: (e: unknown) => void }) {
    this.onError = init.error;
  }
  configure() {
    this.state = "configured";
  }
  decode() {
    queueMicrotask(() => {
      this.state = "closed";
      this.onError(new Error("EncodingError"));
    });
  }
  close() {
    this.state = "closed";
  }
}

const created = (toplevel: number) => ({
  type: "toplevel_created",
  toplevel,
  pid: 700 + toplevel,
  parent: null as number | null,
  modal: false,
  title: "firefox",
  app_id: "firefox",
  width: 800,
  height: 600,
  scale: 1,
  geometry: { x: 0, y: 0, width: 800, height: 600 },
  decorations: "server",
  min_width: 0,
  min_height: 0,
  max_width: 0,
  max_height: 0,
});

function vp8Keyframe(toplevel: number): ArrayBuffer {
  const data = [0x10, 0, 0];
  const buf = new ArrayBuffer(15 + 21 + data.length);
  const v = new DataView(buf);
  v.setUint8(0, 2);
  v.setUint32(1, toplevel, true);
  v.setUint32(5, 800, true);
  v.setUint32(9, 600, true);
  v.setUint16(13, 1, true);
  v.setUint32(23, 640, true);
  v.setUint32(27, 360, true);
  v.setUint8(31, 4);
  v.setUint32(32, data.length, true);
  new Uint8Array(buf, 36).set(data);
  return buf;
}

const linuxWindows = () => useWindowStore.getState().windows.filter((w) => w.appId.startsWith("linux:"));

let connection: LinuxWindowsConnection;

/** `vi.waitFor` gives a second, and a busy machine can take longer. */
const SOON = { timeout: 10_000 };
const WITH_WAITS = { timeout: 25_000 };

beforeEach(() => {
  FakeSocket.all = [];
  vi.stubGlobal("WebSocket", FakeSocket);
  vi.stubGlobal("VideoDecoder", BrokenDecoder);
  vi.stubGlobal(
    "EncodedVideoChunk",
    class {
      constructor(init: object) {
        Object.assign(this, init);
      }
    },
  );
  vi.stubGlobal("requestAnimationFrame", () => 0);
  vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(null);
  sessionStorage.clear();
  useWindowStore.setState({ windows: [], nextZIndex: 1, activeWorkspace: 1 });
  useLinuxWindowsStore.getState().clear();
});

afterEach(() => {
  connection?.stop();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

describe("the socket's URL", () => {
  const size = { width: 1280, height: 720, ratio: 1.5 };

  it("sits beside the page's API, and names no codecs for a tab that decodes none", () => {
    vi.stubEnv("VITE_API_URL", "");
    const query = "?session=s%2Fone&width=1280&height=720&ratio=1.5";
    expect(buildWaylandUrl("s/one", size)).toBe(`ws://${window.location.host}/api/wayland${query}`);
    expect(buildWaylandUrl("s/one", size, [])).toBe(`ws://${window.location.host}/api/wayland${query}`);
  });

  it("names the codecs the tab decodes, comma-separated, last", () => {
    vi.stubEnv("VITE_API_URL", "");
    const url = new URL(buildWaylandUrl("abc", size, ["vp8"]));
    expect(url.searchParams.get("codecs")).toBe("vp8");
    expect(url.search).toBe("?session=abc&width=1280&height=720&ratio=1.5&codecs=vp8");
    expect(new URL(buildWaylandUrl("abc", size, ["vp8", "vp9"])).searchParams.get("codecs")).toBe("vp8,vp9");
  });

  it("follows an API on another host, wss for https, with or without codecs", () => {
    vi.stubEnv("VITE_API_URL", "https://api.example.test/base/");
    expect(buildWaylandUrl("abc", size)).toBe(
      "wss://api.example.test/base/wayland?session=abc&width=1280&height=720&ratio=1.5",
    );
    expect(buildWaylandUrl("abc", size, ["vp8"])).toBe(
      "wss://api.example.test/base/wayland?session=abc&width=1280&height=720&ratio=1.5&codecs=vp8",
    );
    vi.stubEnv("VITE_API_URL", "http://api.example.test");
    expect(buildWaylandUrl("abc", size, ["vp8"])).toMatch(/^ws:\/\/api\.example\.test\/wayland\?/);
  });
});

describe("a tab's hold on its desktop", WITH_WAITS, () => {
  it("names the page to the server, and is known in the tab from the server's word until the socket goes", async () => {
    useLinuxWindowsStore.setState({ connected: null });
    connection = new LinuxWindowsConnection();
    connection.start();
    await vi.waitFor(() => expect(FakeSocket.all).toHaveLength(1));
    const ws = FakeSocket.all[0];
    const connected = () => useLinuxWindowsStore.getState().connected;
    expect(new URL(ws.url).searchParams.get("tab")).toBe(PAGE_ID);
    ws.onopen?.();
    expect(connected()).toBeNull();
    ws.say({ type: "session", resumed: false });
    expect(connected()).toBe(true);
    ws.onclose?.({ code: 4503 });
    expect(connected()).toBe(false);
  });
});

describe("the notifications of a desktop", WITH_WAITS, () => {
  const bell = () => useNotificationStore.getState().notifications.map((n) => n.title);
  const note = (number: number, summary: string) => ({
    ...{ type: "notification", id: number, app: "sh", summary, body: "", hasDefault: false, number },
  });
  const taken = (socket: FakeSocket) => socket.sent.filter((m) => m.type.startsWith("notifications_"));

  it("are asked for on every socket once it has the desktop, and are in the bell once", async () => {
    useNotificationStore.setState({ notifications: [], toasts: [] });
    connection.start();
    await vi.waitFor(() => expect(FakeSocket.all).toHaveLength(1), SOON);
    const first = FakeSocket.all[0];
    first.onopen?.();
    expect(taken(first)).toEqual([]);
    first.say({ type: "session", resumed: true });
    expect(taken(first)).toEqual([{ type: "notifications_ready" }]);
    first.say({ type: "kept_notifications", items: [{ ...note(7, "while away"), age: 4_000 }] });
    first.say(note(8, "live"));
    expect(bell()).toEqual(["sh: live", "sh: while away"]);
    expect(useNotificationStore.getState().toasts).toHaveLength(1);

    first.onclose?.({ code: 1006 });
    await vi.waitFor(() => expect(FakeSocket.all).toHaveLength(2), SOON);
    const second = FakeSocket.all[1];
    second.onopen?.();
    second.say({ type: "session", resumed: false });
    second.say({ type: "kept_notifications", items: [{ ...note(8, "live"), age: 9_000 }] });
    expect(bell()).toEqual(["sh: live", "sh: while away"]);
    expect(taken(second)).toEqual([{ type: "notifications_ready" }, { type: "notifications_taken", numbers: [8] }]);
  });

  it("leave the bell when their app took them back while the connection was away", async () => {
    useNotificationStore.setState({ notifications: [], toasts: [] });
    connection = new LinuxWindowsConnection();
    connection.start();
    await vi.waitFor(() => expect(FakeSocket.all).toHaveLength(1), SOON);
    const first = FakeSocket.all[0];
    first.onopen?.();
    first.say({ type: "session", resumed: false });
    first.say(note(8, "live"));
    first.onclose?.({ code: 1006 });
    await vi.waitFor(() => expect(FakeSocket.all).toHaveLength(2), SOON);
    const second = FakeSocket.all[1];
    second.onopen?.();
    second.say({ type: "session", resumed: true });
    expect(taken(second)).toEqual([{ type: "notifications_ready", shown: [8] }]);
    second.say({ type: "notification_close", id: 8 });
    expect(bell()).toEqual([]);
  });
});

describe("a tab whose VP8 decoder keeps failing", WITH_WAITS, () => {
  it("connects again without VP8, and its windows come back where they were", async () => {
    connection = new LinuxWindowsConnection();
    connection.start();
    await vi.waitFor(() => expect(FakeSocket.all).toHaveLength(1), SOON);
    const first = FakeSocket.all[0]!;
    expect(new URL(first.url).searchParams.get("codecs")).toBe("vp8,copy");
    first.onopen?.();
    first.say({ type: "session", resumed: false });
    first.say(created(5));
    useWindowStore.getState().updatePosition(linuxWindows()[0]!.id, { x: 330, y: 140 });

    for (let i = 0; i < 3; i++) first.onmessage?.({ data: vp8Keyframe(5) });
    await vi.waitFor(() => expect(FakeSocket.all).toHaveLength(2), SOON);
    expect(first.sent.filter((m) => m.type === "keyframe")).toEqual([
      { type: "keyframe", toplevel: 5 },
      { type: "keyframe", toplevel: 5 },
    ]);
    expect(first.closed).toBe(true);
    const second = FakeSocket.all[1]!;
    expect(new URL(second.url).searchParams.get("codecs")).toBe("copy");

    second.onopen?.();
    second.say({ type: "session", resumed: true });
    second.say(created(5));
    expect(linuxWindows()[0]?.position).toEqual({ x: 330, y: 140 });

    vi.useFakeTimers();
    second.onclose?.({ code: 1006 });
    vi.advanceTimersByTime(1000);
    vi.useRealTimers();
    expect(FakeSocket.all).toHaveLength(3);
    expect(new URL(FakeSocket.all[2]!.url).searchParams.get("codecs")).toBe("copy");
  });
});

describe("a Linux app that asks for attention", WITH_WAITS, () => {
  it("marks its window's taskbar button and raises nothing, until the window is focused", async () => {
    connection = new LinuxWindowsConnection();
    connection.start();
    await vi.waitFor(() => expect(FakeSocket.all).toHaveLength(1), SOON);
    const socket = FakeSocket.all[0]!;
    socket.onopen?.();
    socket.say({ type: "session", resumed: false });
    socket.say(created(5));
    socket.say(created(6));
    const [first, second] = linuxWindows();
    const top = () => [...useWindowStore.getState().windows].sort((a, b) => b.zIndex - a.zIndex)[0]?.id;
    expect(top()).toBe(second!.id);

    socket.say({ type: "request", toplevel: 5, action: "attention" });
    const state = () => useWindowStore.getState().windows.find((w) => w.id === first!.id);
    expect(state()?.attention).toBe(true);
    expect(top()).toBe(second!.id);

    useWindowStore.getState().focusWindow(first!.id);
    expect(state()?.attention).toBe(false);
  });
});

async function connected(): Promise<FakeSocket> {
  connection = new LinuxWindowsConnection();
  connection.start();
  await vi.waitFor(() => expect(FakeSocket.all).toHaveLength(1), SOON);
  const socket = FakeSocket.all[0]!;
  socket.onopen?.();
  socket.say({ type: "session", resumed: false });
  return socket;
}

describe("a Linux app's new window", WITH_WAITS, () => {
  const { innerWidth, innerHeight } = window;
  afterEach(() => {
    window.innerWidth = innerWidth;
    window.innerHeight = innerHeight;
    document.documentElement.removeAttribute("data-os-theme");
  });

  it.each([
    ["classic", 632],
    ["apricot", 642],
  ])("is as tall as the app's picture, our title bar and the border in the %s look", async (look, height) => {
    window.innerWidth = 1600;
    window.innerHeight = 1000;
    document.documentElement.setAttribute("data-os-theme", look);
    const socket = await connected();
    socket.say(created(5));
    socket.say({ ...created(6), app_id: "mousepad", decorations: "client" });
    expect(linuxWindows().map((w) => w.size)).toEqual([
      { width: 802, height },
      { width: 802, height: 602 },
    ]);
    document.documentElement.setAttribute("data-os-theme", look === "classic" ? "apricot" : "classic");
    socket.say({ ...created(5), type: "toplevel_updated", title: "another page" });
    expect(linuxWindows()[0]!.size).toEqual({ width: 802, height });
  });

  it.each([
    ["gives no name opens in the middle, not where another one was", "", { x: 399, y: 162 }],
    ["has a name opens where its last one was closed", "mousepad", { x: 30, y: 40 }],
  ])("of an app that %s", async (_name, app_id, position) => {
    localStorage.clear();
    window.innerWidth = 1600;
    window.innerHeight = 1000;
    const socket = await connected();
    socket.say({ ...created(5), app_id });
    expect(linuxWindows()[0]!.position).toEqual({ x: 399, y: 162 });
    useWindowStore.getState().updatePosition(linuxWindows()[0]!.id, { x: 30, y: 40 });
    socket.say({ type: "toplevel_destroyed", toplevel: 5 });
    socket.say({ ...created(6), app_id });
    expect(linuxWindows().map((w) => w.position)).toEqual([position]);
  });
});

describe("a Linux app's dialog", WITH_WAITS, () => {
  const dialog = (toplevel: number, parent: number | null, more: object = {}) => ({
    ...created(toplevel),
    parent,
    width: 400,
    height: 200,
    geometry: { x: 0, y: 0, width: 400, height: 200 },
    ...more,
  });
  const links = () => linuxWindows().map((w) => [w.linux?.toplevel, w.parentId ?? null, w.modal ?? false]);
  const idOf = (toplevel: number) => linuxWindows().find((w) => w.linux?.toplevel === toplevel)?.id ?? "";

  it("belongs to the window the app names, and focuses the dialog in the app", async () => {
    const socket = await connected();
    socket.say(created(5));
    socket.say(dialog(6, 5, { modal: true }));
    expect(links()).toEqual([
      [5, null, false],
      [6, idOf(5), true],
    ]);
    socket.sent.length = 0;
    useWindowStore.getState().focusWindow(idOf(5));
    expect(socket.sent.filter((m) => m.type === "focus")).toEqual([]);
    expect(topVisibleWindowId()).toBe(idOf(6));
  });

  it("follows a parent that comes, changes or goes in an update", async () => {
    const socket = await connected();
    socket.say(dialog(6, null));
    socket.say(created(5));
    socket.say({ ...dialog(6, 5), type: "toplevel_updated" });
    expect(links()).toEqual([
      [6, idOf(5), false],
      [5, null, false],
    ]);
    socket.say({ ...dialog(6, 5, { modal: true }), type: "toplevel_updated" });
    expect(links()[0]).toEqual([6, idOf(5), true]);
    socket.say({ ...dialog(6, null), type: "toplevel_updated" });
    expect(links()[0]).toEqual([6, null, false]);
  });

  it("becomes an ordinary window when its window goes first", async () => {
    const socket = await connected();
    socket.say(created(5));
    socket.say(dialog(6, 5, { modal: true }));
    socket.say({ type: "toplevel_destroyed", toplevel: 5 });
    expect(links()).toEqual([[6, null, false]]);
  });

  it("leaves the app's next window no place, also when its window went first", async () => {
    localStorage.clear();
    const place = () => readWindowPlace("linux:firefox")?.position ?? null;
    const socket = await connected();
    socket.say(created(5));
    useWindowStore.getState().updatePosition(idOf(5), { x: 30, y: 40 });
    socket.say(dialog(6, 5));
    socket.say(dialog(7, 5));
    useWindowStore.getState().updatePosition(idOf(6), { x: 300, y: 200 });
    useWindowStore.getState().updatePosition(idOf(7), { x: 310, y: 210 });
    socket.say({ type: "toplevel_destroyed", toplevel: 6 });
    expect(place()).toBeNull();
    socket.say({ type: "toplevel_destroyed", toplevel: 5 });
    expect(place()).toEqual({ x: 30, y: 40 });
    socket.say({ ...dialog(7, null), type: "toplevel_updated" });
    socket.say({ type: "toplevel_destroyed", toplevel: 7 });
    expect(place()).toEqual({ x: 30, y: 40 });
  });

  it("keeps a place once the app says it is a window of its own", async () => {
    const socket = await connected();
    socket.say(created(5));
    socket.say(dialog(6, 5));
    socket.say({ ...dialog(6, null), type: "toplevel_updated" });
    useWindowStore.getState().updatePosition(idOf(6), { x: 300, y: 200 });
    socket.say({ type: "toplevel_destroyed", toplevel: 6 });
    expect(readWindowPlace("linux:firefox")?.position).toEqual({ x: 300, y: 200 });
  });
});

describe("a Linux app started from the desktop", WITH_WAITS, () => {
  const store = () => useWindowStore.getState();
  let now = 0;
  beforeEach(() => {
    now = 1_000;
    forgetLaunches();
    vi.spyOn(performance, "now").mockImplementation(() => now);
    document.body.innerHTML = "";
  });

  /** A start of `app` from `workspace`, and then the owner goes back to the first one. */
  const startFrom = (workspace: WorkspaceId, app = "linux:firefox"): string => {
    store().setActiveWorkspace(workspace);
    const id = startLaunch(app);
    store().setActiveWorkspace(1);
    return id;
  };
  const opened = () => linuxWindows().map((w) => [w.linux?.toplevel, w.workspaceId]);
  const arrives = (socket: FakeSocket, toplevel: number, more: object = {}) =>
    socket.say({ ...created(toplevel), launch: "", ...more });
  /** The owner's own window, on the page too, so a press can land in it. */
  function ownWindow(): { id: string; field: HTMLInputElement } {
    const id = store().openWindow("notepad", "Notepad", { width: 300, height: 200 }, { width: 10, height: 10 });
    document.body.innerHTML = `<div data-window-id="${id}"><input /><iframe></iframe></div><button>Start</button>`;
    return { id, field: document.querySelector("input")! };
  }
  const key = (el: Element, k: string) => el.dispatchEvent(new KeyboardEvent("keydown", { key: k, bubbles: true }));

  it("opens where its id was started, without going there, and asks for attention", async () => {
    const socket = await connected();
    const [two, three] = [startFrom(2), startFrom(3)];
    arrives(socket, 5, { launch: three });
    arrives(socket, 6, { launch: two });
    expect(opened()).toEqual([
      [5, 3],
      [6, 2],
    ]);
    expect(store().activeWorkspace).toBe(1);
    expect(linuxWindows().map((w) => w.attention)).toEqual([true, true]);
  });

  it("without an id takes the app's launch that still waits, the oldest first", async () => {
    const socket = await connected();
    startFrom(2);
    startFrom(3);
    arrives(socket, 5);
    arrives(socket, 6);
    arrives(socket, 7, { app_id: "foot" });
    arrives(socket, 8);
    expect(opened()).toEqual([
      [5, 2],
      [6, 3],
      [7, 1],
      [8, 3],
    ]);
  });

  it("lets a second start win over the first one's id, which the running copy still carries", async () => {
    const socket = await connected();
    const first = startFrom(2);
    arrives(socket, 5, { launch: first, pid: 9 });
    startFrom(3);
    arrives(socket, 6, { launch: first, pid: 9 });
    expect(opened()).toEqual([
      [5, 2],
      [6, 3],
    ]);
  });

  it("serves every window of its app, and of its process, for a minute and no longer", async () => {
    expect(LAUNCH_WAIT_MS).toBe(60_000);
    const socket = await connected();
    const id = startFrom(2);
    arrives(socket, 5, { launch: id, pid: 9, app_id: "splash" });
    now += 60_000;
    arrives(socket, 6, { launch: id, pid: 9, app_id: "main" });
    arrives(socket, 7, { launch: id, pid: 10, app_id: "firefox" });
    // An app started inside the one the desktop started: it took the id along.
    arrives(socket, 8, { launch: id, pid: 11, app_id: "foot" });
    now += 1;
    arrives(socket, 9, { launch: id, pid: 9, app_id: "firefox" });
    expect(opened()).toEqual([
      [5, 2],
      [6, 2],
      [7, 2],
      [8, 1],
      [9, 1],
    ]);
  });

  it("opens on top with the keyboard when the owner waited for it", async () => {
    const socket = await connected();
    const own = ownWindow();
    key(own.field, "a");
    now += 1;
    const id = startLaunch("linux:firefox");
    now += 1;
    key(document.querySelector("button")!, "Enter");
    key(own.field, "Shift");
    arrives(socket, 5, { launch: id });
    expect(topVisibleWindowId()).toBe(linuxWindows()[0]?.id);
    expect(linuxWindows()[0]?.attention).toBeFalsy();
  });

  it("opens right behind the window the owner works in, in one step, and asks for attention", async () => {
    const socket = await connected();
    store().openWindow("files", "Files", { width: 300, height: 200 }, { width: 10, height: 10 });
    const own = ownWindow();
    const id = startLaunch("linux:firefox");
    for (const work of [
      () => key(own.field, "a"),
      () => own.field.dispatchEvent(new MouseEvent("pointerdown", { bubbles: true })),
      () => {
        document.querySelector("iframe")!.focus();
        window.dispatchEvent(new Event("blur"));
      },
    ]) {
      now += 1;
      work();
      const fronts = new Set<string | null>();
      const stop = useWindowStore.subscribe(() => fronts.add(topVisibleWindowId()));
      arrives(socket, 5, { launch: id });
      stop();
      expect([...fronts]).toEqual([own.id]);
      expect(
        store()
          .getWorkspaceWindows()
          .map((w) => w.appId),
      ).toEqual(["files", "linux:firefox", "notepad"]);
      expect(linuxWindows()[0]?.attention).toBe(true);
      socket.say({ type: "toplevel_destroyed", toplevel: 5 });
      forgetLaunches();
      startLaunch("linux:firefox");
    }
  });

  it("does not count work in a window it brought itself, nor in the one a reload brings back", async () => {
    const socket = await connected();
    const id = startLaunch("linux:firefox");
    arrives(socket, 5, { launch: id });
    now += 1;
    document.body.innerHTML = `<div data-window-id="${linuxWindows()[0]!.id}"><input /></div>`;
    key(document.querySelector("input")!, "a");
    arrives(socket, 6, { launch: id });
    expect(topVisibleWindowId()).toBe(linuxWindows()[1]?.id);

    startFrom(3);
    socket.say({ type: "session", resumed: true });
    arrives(socket, 7);
    expect(opened().at(-1)).toEqual([7, 1]);
  });

  it("forgets a start that failed", async () => {
    const socket = await connected();
    dropLaunch(startFrom(2));
    arrives(socket, 5);
    expect(opened()).toEqual([[5, 1]]);
  });
});

describe("a Linux app that doesn't answer", WITH_WAITS, () => {
  const asks = () => useLinuxWindowsStore.getState().forceQuits.map((a) => [a.windowId, a.why]);

  const said = (toplevel: number, responding: boolean) => ({ type: "responding", toplevel, responding });

  it("brings a question about its window, which a late answer takes away", async () => {
    const socket = await connected();
    socket.say(created(5));
    const id = linuxWindows()[0]!.id;
    useWindowStore.getState().closeWindow(id);
    expect(socket.sent.at(-1)).toEqual({ type: "close", toplevel: 5 });
    expect(asks()).toEqual([]);

    socket.say(said(5, false));
    expect(asks()).toEqual([[id, "hangs"]]);
    expect(linuxWindows()).toHaveLength(1);
    socket.say(said(5, true));
    expect(asks()).toEqual([]);
  });

  it("takes the question along when the window goes", async () => {
    const socket = await connected();
    socket.say(created(5));
    socket.say(said(5, false));
    socket.say({ type: "toplevel_destroyed", toplevel: 5 });
    expect(asks()).toEqual([]);
  });

  it("asks once about an app with several windows, and once more after Wait", async () => {
    const socket = await connected();
    socket.say({ ...created(5), pid: 900 });
    socket.say({ ...created(6), pid: 900 });
    socket.say(created(7));
    const [one, two, other] = linuxWindows().map((w) => w.id);
    socket.say(said(6, false));
    socket.say(said(5, false));
    expect(asks()).toEqual([[two, "hangs"]]);
    socket.say(said(7, false));
    expect(asks()).toEqual([
      [two, "hangs"],
      [other, "hangs"],
    ]);

    useLinuxWindowsStore.getState().endForceQuit(900);
    socket.say(said(5, false));
    expect(asks()).toEqual([
      [other, "hangs"],
      [one, "hangs"],
    ]);
    socket.say(said(6, true));
    expect(asks()).toEqual([[other, "hangs"]]);
  });

  it("leaves the question from the taskbar menu when the app answers", async () => {
    const socket = await connected();
    socket.say(created(5));
    const id = linuxWindows()[0]!.id;
    useLinuxWindowsStore.getState().askForceQuit(id, "asked");
    socket.say(said(5, false));
    socket.say(said(5, true));
    expect(asks()).toEqual([[id, "asked"]]);
  });
});

describe("stream stats on the frame path", WITH_WAITS, () => {
  const frameOf = (toplevel: number): ArrayBuffer => {
    const data = new Uint8Array([1, 2, 3, 4]);
    const head = new DataView(new ArrayBuffer(15 + 21));
    head.setUint8(0, 2);
    head.setUint32(1, toplevel, true);
    head.setUint32(5, 640, true);
    head.setUint32(9, 480, true);
    head.setUint16(13, 1, true);
    head.setUint32(15 + 8, 1, true);
    head.setUint32(15 + 12, 1, true);
    head.setUint8(15 + 16, 2);
    head.setUint32(15 + 17, data.byteLength, true);
    const out = new Uint8Array(15 + 21 + data.byteLength);
    out.set(new Uint8Array(head.buffer));
    out.set(data, 36);
    return out.buffer;
  };

  it("records nothing while the switch is off, and each painted frame while it is on", async () => {
    streamStats.clear();
    useStreamStatsSwitch.setState({ on: false });
    connection = new LinuxWindowsConnection();
    connection.start();
    await vi.waitFor(() => expect(FakeSocket.all).toHaveLength(1), SOON);
    const socket = FakeSocket.all[0]!;
    socket.onopen?.();
    socket.say({ type: "session", resumed: false });
    socket.say(created(5));
    socket.onmessage?.({ data: frameOf(5) });
    await new Promise((r) => setTimeout(r, 20));
    expect(streamStats.size).toBe(0);

    useStreamStatsSwitch.setState({ on: true });
    socket.onmessage?.({ data: frameOf(5) });
    await vi.waitFor(() => expect(streamStats.summary(5, performance.now()).fps).toBe(1), SOON);
    useStreamStatsSwitch.getState().setOn(false);
  });
});

describe("a page that is signed out", WITH_WAITS, () => {
  const auth = () => useAuthStore.getState();
  const after = (ms: number) => vi.advanceTimersByTimeAsync(ms);
  const newest = () => FakeSocket.all.at(-1)!;

  beforeEach(() => {
    useAuthStore.setState({ authenticated: true, everAuthenticated: true, locked: false });
  });
  afterEach(() => {
    vi.useRealTimers();
    useAuthStore.setState({ authenticated: false, everAuthenticated: false, locked: false });
  });

  /** A connected tab whose tries have grown to a pause of four seconds, on fake timers. */
  async function dropped(): Promise<void> {
    await connected();
    vi.useFakeTimers();
    newest().onclose?.({ code: 1006 });
    await after(1000);
    newest().onclose?.({ code: 1006 });
    await after(2000);
    expect(FakeSocket.all).toHaveLength(3);
    newest().onclose?.({ code: 1006 });
  }

  it("makes no socket until the sign-in, then one at once, and the pauses start again", async () => {
    await dropped();
    // The page learns of its sign-out after the socket is gone.
    auth().setAuthenticated(false);
    await after(5 * 60_000);
    expect(FakeSocket.all).toHaveLength(3);

    auth().setAuthenticated(true);
    await after(0);
    expect(FakeSocket.all).toHaveLength(4);

    newest().onclose?.({ code: 1006 });
    await after(999);
    expect(FakeSocket.all).toHaveLength(4);
    await after(1);
    expect(FakeSocket.all).toHaveLength(5);
  });

  it("tries at once at a sign-in that comes before the try is due, and only once", async () => {
    await dropped();
    auth().setAuthenticated(false);
    auth().setAuthenticated(true);
    await after(0);
    expect(FakeSocket.all).toHaveLength(4);
    newest().onopen?.();
    await after(5 * 60_000);
    expect(FakeSocket.all).toHaveLength(4);
  });

  it("leaves an open socket alone", async () => {
    const socket = await connected();
    vi.useFakeTimers();
    auth().setAuthenticated(false);
    auth().setAuthenticated(true);
    await after(5 * 60_000);
    expect(socket.closed).toBe(false);
    expect(FakeSocket.all).toHaveLength(1);
  });

  it("is not a locked one, which tries again in the same steps", async () => {
    await connected();
    vi.useFakeTimers();
    auth().lock();
    for (const [tries, pause] of [
      [1, 1000],
      [2, 2000],
      [3, 4000],
    ] as const) {
      newest().onclose?.({ code: 1006 });
      await after(pause - 1);
      expect(FakeSocket.all).toHaveLength(tries);
      await after(1);
      expect(FakeSocket.all).toHaveLength(tries + 1);
    }
  });

  it("has no timer and makes no later socket once stopped in the wait", async () => {
    await dropped();
    auth().setAuthenticated(false);
    await after(5 * 60_000);
    connection.stop();
    expect(vi.getTimerCount()).toBe(0);
    auth().setAuthenticated(true);
    await after(5 * 60_000);
    expect(FakeSocket.all).toHaveLength(3);
  });
});

describe("an app that asks to keep the screen on", WITH_WAITS, () => {
  let held = 0;

  beforeEach(() => {
    held = 0;
    const release = async () => void (held -= 1);
    const request = async () => {
      held += 1;
      return { released: false, release };
    };
    Object.defineProperty(navigator, "wakeLock", { configurable: true, value: { request } });
  });
  afterEach(() => void Reflect.deleteProperty(navigator, "wakeLock"));

  it("has it until the host says otherwise, or until the connection goes", async () => {
    const socket = await connected();
    socket.say({ type: "keep_awake", on: true });
    await vi.waitFor(() => expect(held).toBe(1), SOON);
    socket.say({ type: "keep_awake", on: false });
    await vi.waitFor(() => expect(held).toBe(0), SOON);
    socket.say({ type: "keep_awake", on: true });
    await vi.waitFor(() => expect(held).toBe(1), SOON);
    socket.onclose?.({ code: 1006 });
    await vi.waitFor(() => expect(held).toBe(0), SOON);
  });
});

describe("a message of a newer host", WITH_WAITS, () => {
  it("changes nothing, and the next one counts", async () => {
    const socket = await connected();
    socket.say(created(5));
    const before = useLinuxWindowsStore.getState();
    const sent = socket.sent.length;
    socket.say({ type: "not_known_yet", toplevel: 5, on: true });
    expect(useLinuxWindowsStore.getState()).toBe(before);
    expect(socket.sent).toHaveLength(sent);
    socket.say({ type: "toplevel_destroyed", toplevel: 5 });
    expect(linuxWindows()).toHaveLength(0);
  });
});
