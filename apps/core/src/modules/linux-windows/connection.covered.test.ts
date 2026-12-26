// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { LinuxWindowsConnection } from "./connection";
import { linuxWindowsDrawing, lookAtCoveredWindows, useLinuxWindowsStore } from "./linuxWindowsStore";
import { useWindowStore } from "../../shared/store/windowStore";
import { createIdleLock } from "../../shared/hooks/idleLock";
import { useAuthStore } from "../auth/store/authStore";

type Sent = { type: string; toplevel?: number; visible?: boolean };

class FakeSocket {
  static all: FakeSocket[] = [];
  static OPEN = 1;
  readyState = 1;
  binaryType = "arraybuffer";
  sent: Sent[] = [];
  onSend: ((m: Sent) => void) | null = null;
  onopen: (() => void) | null = null;
  onmessage: ((ev: { data: string | ArrayBuffer }) => void) | null = null;
  onclose: ((ev: { code: number }) => void) | null = null;
  readonly url: string;
  constructor(url: string) {
    this.url = url;
    FakeSocket.all.push(this);
  }
  send(data: string) {
    const m = JSON.parse(data) as Sent;
    this.sent.push(m);
    this.onSend?.(m);
  }
  close() {
    this.readyState = 3;
  }
  say(message: object) {
    this.onmessage?.({ data: JSON.stringify(message) });
  }
  draw(toplevel: number, width: number, height: number) {
    this.onmessage?.({ data: frame(toplevel, width, height) });
  }
}

const created = (toplevel: number) => ({
  type: "toplevel_created",
  toplevel,
  title: "foot",
  app_id: "foot",
  width: 400,
  height: 270,
  scale: 1,
  geometry: { x: 0, y: 0, width: 400, height: 270 },
  decorations: "server",
  min_width: 0,
  min_height: 0,
  max_width: 0,
  max_height: 0,
});

/** One frame that draws a `width` by `height` rectangle of the window. */
function frame(toplevel: number, width: number, height: number): ArrayBuffer {
  const data = new Uint8Array([1, 2, 3, 4]);
  const head = new DataView(new ArrayBuffer(15 + 21));
  head.setUint8(0, 2);
  head.setUint32(1, toplevel, true);
  head.setUint32(5, 400, true);
  head.setUint32(9, 270, true);
  head.setUint16(13, 1, true);
  head.setUint32(15 + 8, width, true);
  head.setUint32(15 + 12, height, true);
  head.setUint8(15 + 16, 2);
  head.setUint32(15 + 17, data.byteLength, true);
  const out = new Uint8Array(15 + 21 + data.byteLength);
  out.set(new Uint8Array(head.buffer));
  out.set(data, 36);
  return out.buffer;
}

/** What the tab told the host about windows showing, in order: "5:hide", "5:show". */
const told = (socket: FakeSocket) =>
  socket.sent.filter((m) => m.type === "toplevel_visible").map((m) => `${m.toplevel}:${m.visible ? "show" : "hide"}`);

let connection: LinuxWindowsConnection;
let startsAt = 0;

/** A desktop with one Linux window, toplevel 5, at 100,50 and 400 by 300. */
function desk() {
  connection = new LinuxWindowsConnection();
  connection.start();
  const socket = FakeSocket.all[0]!;
  socket.onopen?.();
  socket.say({ type: "session", resumed: false });
  socket.say(created(5));
  const linux = useWindowStore.getState().windows[0]!.id;
  useWindowStore.getState().updatePosition(linux, { x: 100, y: 50 });
  useWindowStore.getState().updateSize(linux, { width: 400, height: 300 });
  return { socket, linux };
}

/** One of our own windows, opened above the others. */
function ours(): string {
  return useWindowStore
    .getState()
    .openWindow("notepad", "Notes", { width: 600, height: 400 }, { width: 240, height: 180 });
}

function maximisedCover(): string {
  const id = ours();
  useWindowStore.getState().maximizeWindow(id);
  return id;
}

/**
 * The host's side of one window: while the tab has not hidden it, a text row
 * every `everyMs`; when the tab shows it again, the whole window first.
 */
function terminal(socket: FakeSocket, toplevel: number) {
  let shown = true;
  let printing: ReturnType<typeof setInterval> | null = null;
  socket.onSend = (m) => {
    if (m.type !== "toplevel_visible" || m.toplevel !== toplevel) return;
    shown = m.visible === true;
    if (shown) setTimeout(() => socket.draw(toplevel, 400, 270), 30);
  };
  return {
    print(everyMs: number) {
      printing = setInterval(() => {
        if (shown) socket.draw(toplevel, 400, 17);
      }, everyMs);
    },
    rest() {
      if (printing) clearInterval(printing);
      printing = null;
    },
  };
}

beforeEach(() => {
  vi.useFakeTimers({
    toFake: ["setTimeout", "clearTimeout", "setInterval", "clearInterval", "Date", "performance"],
  });
  startsAt += 3_600_000;
  vi.advanceTimersByTime(startsAt);
  FakeSocket.all = [];
  vi.stubGlobal("WebSocket", FakeSocket);
  vi.stubGlobal("VideoDecoder", undefined);
  vi.stubGlobal("requestAnimationFrame", () => 0);
  vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(null);
  sessionStorage.clear();
  useWindowStore.setState({ windows: [], nextZIndex: 1, activeWorkspace: 1 });
  useLinuxWindowsStore.getState().clear();
  useLinuxWindowsStore.setState({ dragged: [] });
});

afterEach(() => {
  connection?.stop();
  vi.useRealTimers();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe("a Linux window that nothing can be seen of", () => {
  it("is hidden from the host half a second after a maximised window covers it, not sooner", () => {
    const { socket } = desk();
    maximisedCover();
    vi.advanceTimersByTime(499);
    expect(told(socket)).toEqual([]);
    vi.advanceTimersByTime(1);
    expect(told(socket)).toEqual(["5:hide"]);
  });

  it("is hidden behind a full-screen window, wherever that one goes back to, also where the taskbar is", () => {
    const { socket, linux } = desk();
    useWindowStore.getState().updatePosition(linux, { x: 600, y: window.innerHeight - 300 });
    socket.say(created(6));
    vi.advanceTimersByTime(500);
    expect(told(socket)).toEqual([]);
    socket.say({ type: "request", toplevel: 6, action: "fullscreen" });
    vi.advanceTimersByTime(500);
    expect(told(socket)).toEqual(["5:hide"]);
    socket.say({ type: "request", toplevel: 6, action: "unfullscreen" });
    expect(told(socket)).toEqual(["5:hide", "5:show"]);
  });

  it("is shown again in the same update that uncovers it", () => {
    const { socket } = desk();
    const cover = maximisedCover();
    vi.advanceTimersByTime(500);
    useWindowStore.getState().hideWindow(cover);
    expect(told(socket)).toEqual(["5:hide", "5:show"]);
  });

  it("is never hidden by a cover that goes away within the half second", () => {
    const { socket } = desk();
    const cover = maximisedCover();
    vi.advanceTimersByTime(300);
    useWindowStore.getState().closeWindow(cover);
    vi.advanceTimersByTime(5000);
    expect(told(socket)).toEqual([]);
  });

  it("is still hidden at once when it is minimised, and shown at once when it is back", () => {
    const { socket, linux } = desk();
    useWindowStore.getState().hideWindow(linux);
    expect(told(socket)).toEqual(["5:hide"]);
    useWindowStore.getState().showWindow(linux);
    expect(told(socket)).toEqual(["5:hide", "5:show"]);
  });

  it("is shown while its cover is dragged away, before the drop, and hidden again after a drop on the same place", () => {
    const { socket } = desk();
    const cover = ours();
    useWindowStore.getState().updatePosition(cover, { x: 50, y: 20 });
    useWindowStore.getState().updateSize(cover, { width: 600, height: 500 });
    vi.advanceTimersByTime(500);
    expect(told(socket)).toEqual(["5:hide"]);

    useLinuxWindowsStore.getState().setDragged(cover, true);
    expect(told(socket)).toEqual(["5:hide", "5:show"]);
    vi.advanceTimersByTime(5000);
    expect(told(socket)).toEqual(["5:hide", "5:show"]);

    useLinuxWindowsStore.getState().setDragged(cover, false);
    vi.advanceTimersByTime(499);
    expect(told(socket)).toEqual(["5:hide", "5:show"]);
    vi.advanceTimersByTime(1);
    expect(told(socket)).toEqual(["5:hide", "5:show", "5:hide"]);
  });

  it("stays shown while it has a menu open, also a menu of a menu, and is hidden once they close", () => {
    const { socket } = desk();
    const popup = { x: 10, y: 10, width: 120, height: 200, scale: 1, grab: true };
    const geometry = { x: 0, y: 0, width: 120, height: 200 };
    socket.say({ type: "popup_created", popup: 6, parent: 5, ...popup, geometry });
    socket.say({ type: "popup_created", popup: 7, parent: 6, ...popup, geometry });
    maximisedCover();
    vi.advanceTimersByTime(5000);
    expect(told(socket)).toEqual([]);

    socket.say({ type: "popup_destroyed", popup: 7 });
    vi.advanceTimersByTime(5000);
    expect(told(socket)).toEqual([]);

    socket.say({ type: "popup_destroyed", popup: 6 });
    vi.advanceTimersByTime(499);
    expect(told(socket)).toEqual([]);
    vi.advanceTimersByTime(1);
    expect(told(socket)).toEqual(["5:hide"]);
  });

  it("starts from shown after a reconnect: a hide that was pending never reaches the new socket", () => {
    const { socket } = desk();
    const cover = maximisedCover();
    vi.advanceTimersByTime(300);
    socket.onclose?.({ code: 1006 });
    vi.advanceTimersByTime(1000);
    expect(told(socket)).toEqual([]);

    const second = FakeSocket.all[1]!;
    second.onopen?.();
    second.say({ type: "session", resumed: true });
    second.say(created(5));
    useWindowStore.getState().focusWindow(cover);
    vi.advanceTimersByTime(499);
    expect(told(second)).toEqual([]);
    vi.advanceTimersByTime(1);
    expect(told(second)).toEqual(["5:hide"]);
  });

  it("starts from shown after the tab took its session back, with no memory of what the window drew", () => {
    const { socket } = desk();
    socket.draw(5, 400, 270);
    const cover = maximisedCover();
    vi.advanceTimersByTime(500);
    expect(told(socket)).toEqual(["5:hide"]);
    socket.onclose?.({ code: 1006 });
    vi.advanceTimersByTime(1000);

    const second = FakeSocket.all[1]!;
    second.onopen?.();
    second.say({ type: "session", resumed: true });
    second.say(created(5));
    useWindowStore.getState().focusWindow(cover);
    vi.advanceTimersByTime(3100);
    expect(told(second)).toEqual(["5:hide"]);
    expect(linuxWindowsDrawing()).toBe(false);
    expect(told(second)).toEqual(["5:hide"]);
  });
});

describe("a Linux window that comes back when the tab takes its session back", () => {
  /** The tab loses its connection with the window on workspace `at`, and takes the session back with 1 open. */
  function takenBack(at: 1 | 2) {
    const { socket, linux } = desk();
    useWindowStore.getState().moveWindowToWorkspace(linux, at);
    useWindowStore.getState().setActiveWorkspace(1);
    socket.onclose?.({ code: 1006 });
    vi.advanceTimersByTime(1000);
    const second = FakeSocket.all[1]!;
    second.onopen?.();
    second.say({ type: "session", resumed: true });
    second.say(created(5));
    return second;
  }

  it("is hidden from the host at once on a workspace that isn't open, and shown when that one opens", () => {
    const socket = takenBack(2);
    expect(told(socket)).toEqual(["5:hide"]);
    useWindowStore.getState().setActiveWorkspace(2);
    expect(told(socket)).toEqual(["5:hide", "5:show"]);
  });

  it("sends no message in sight, and neither does a new window", () => {
    const socket = takenBack(1);
    socket.say(created(6));
    vi.advanceTimersByTime(3000);
    expect(useWindowStore.getState().windows.map((w) => w.workspaceId)).toEqual([1, 1]);
    expect(told(socket)).toEqual([]);
  });
});

describe("the idle cover and a covered Linux window", () => {
  const FIVE_MINUTES = 300_000;

  function idleLock() {
    const locks: number[] = [];
    const from = Date.now();
    const lock = createIdleLock({
      timeoutMs: FIVE_MINUTES,
      onLock: () => locks.push(Date.now() - from),
      isMediaPlaying: () => linuxWindowsDrawing(),
      startLook: lookAtCoveredWindows,
    });
    return { locks, move: () => lock.markActivity(), dispose: () => lock.dispose() };
  }

  it("is held off by a covered terminal that starts to print long after it was covered at rest", () => {
    const { socket } = desk();
    const foot = terminal(socket, 5);
    socket.draw(5, 400, 270);
    vi.advanceTimersByTime(8000);
    const idle = idleLock();
    maximisedCover();
    vi.advanceTimersByTime(120_000);
    foot.print(1000);
    vi.advanceTimersByTime(1_000_000);
    expect(idle.locks).toEqual([]);
    idle.dispose();
  });

  it("is held off by a covered terminal that prints every second, and comes at the first check after it stops", () => {
    const { socket } = desk();
    const foot = terminal(socket, 5);
    foot.print(1000);
    vi.advanceTimersByTime(5000);
    const idle = idleLock();
    maximisedCover();

    vi.advanceTimersByTime(1_210_000);
    expect(idle.locks).toEqual([]);
    expect(told(socket)).toEqual(["5:hide", ...["5:show", "5:hide"], ...["5:show", "5:hide"], ...["5:show", "5:hide"]]);

    foot.rest();
    vi.advanceTimersByTime(FIVE_MINUTES);
    expect(idle.locks).toEqual([4 * (FIVE_MINUTES + 4000)]);
    idle.dispose();
  });

  it("is held off by a covered terminal whose rows were too small to count when it was covered and fill the window later", () => {
    const { socket } = desk();
    let shown = true;
    socket.onSend = (m) => {
      if (m.type === "toplevel_visible") shown = m.visible === true;
    };
    const began = Date.now();
    const rows = setInterval(() => {
      if (!shown) return;
      if (Date.now() - began < 30_000) socket.draw(5, 400, 8);
      else socket.draw(5, 400, 270);
    }, 1000);
    vi.advanceTimersByTime(5000);
    const idle = idleLock();
    maximisedCover();
    vi.advanceTimersByTime(1_210_000);
    expect(idle.locks).toEqual([]);
    clearInterval(rows);
    idle.dispose();
  });

  it("does not take a resting window's redraw at losing the focus for drawing", () => {
    const { socket } = desk();
    socket.draw(5, 400, 270);
    vi.advanceTimersByTime(8000);
    const idle = idleLock();
    maximisedCover();
    vi.advanceTimersByTime(100);
    socket.draw(5, 20, 20);
    vi.advanceTimersByTime(FIVE_MINUTES + 10_000);
    expect(idle.locks).toEqual([FIVE_MINUTES + 4000]);
    idle.dispose();
  });

  it("is not held off by a covered window that only blinks a cursor", () => {
    const { socket } = desk();
    let shown = true;
    socket.onSend = (m) => {
      if (m.type === "toplevel_visible") shown = m.visible === true;
    };
    const blink = setInterval(() => {
      if (shown) socket.draw(5, 20, 20);
    }, 500);
    vi.advanceTimersByTime(5000);
    const idle = idleLock();
    maximisedCover();
    vi.advanceTimersByTime(FIVE_MINUTES + 10_000);
    expect(idle.locks).toEqual([FIVE_MINUTES + 4000]);
    clearInterval(blink);
    idle.dispose();
  });

  it("comes four seconds after the first deadline when the covered terminal is at rest: it is looked at once", () => {
    const { socket } = desk();
    terminal(socket, 5);
    socket.draw(5, 400, 270);
    vi.advanceTimersByTime(5000);
    const idle = idleLock();
    maximisedCover();
    vi.advanceTimersByTime(FIVE_MINUTES + 10_000);
    expect(idle.locks).toEqual([FIVE_MINUTES + 4000]);
    expect(told(socket)).toEqual(["5:hide", "5:show", "5:hide"]);
    idle.dispose();
  });

  it("comes at the deadline itself when no Linux window is covered, also with one minimised", () => {
    const { linux } = desk();
    const idle = idleLock();
    vi.advanceTimersByTime(FIVE_MINUTES);
    expect(idle.locks).toEqual([FIVE_MINUTES]);
    useWindowStore.getState().hideWindow(linux);
    expect(lookAtCoveredWindows()).toBeNull();
    idle.dispose();
  });

  it("is held off by a window in sight that draws, and the covered one is left hidden", () => {
    const { socket } = desk();
    socket.say(created(6));
    const second = useWindowStore.getState().windows[1]!.id;
    useWindowStore.getState().updatePosition(second, { x: 100, y: 50 });
    useWindowStore.getState().updateSize(second, { width: 400, height: 300 });
    useWindowStore.getState().maximizeWindow(second);
    const film = setInterval(() => socket.draw(6, 400, 270), 1000);
    const idle = idleLock();
    vi.advanceTimersByTime(3 * FIVE_MINUTES + 10_000);
    expect(idle.locks).toEqual([]);
    expect(told(socket)).toEqual(["5:hide"]);
    clearInterval(film);
    idle.dispose();
  });

  it("comes a whole period after someone moved during the look, not at the end of the look", () => {
    const { socket } = desk();
    terminal(socket, 5);
    const idle = idleLock();
    maximisedCover();
    vi.advanceTimersByTime(FIVE_MINUTES + 2000);
    expect(told(socket)).toEqual(["5:hide", "5:show"]);
    idle.move();
    vi.advanceTimersByTime(FIVE_MINUTES + 3999);
    expect(idle.locks).toEqual([]);
    vi.advanceTimersByTime(1);
    expect(idle.locks).toEqual([2 * FIVE_MINUTES + 6000]);
    idle.dispose();
  });

  it("shows every covered window for four seconds when the idle check looks", () => {
    const { socket } = desk();
    socket.say(created(6));
    maximisedCover();
    vi.advanceTimersByTime(60_000);
    expect(told(socket)).toEqual(["5:hide", "6:hide"]);

    expect(lookAtCoveredWindows()).toBe(4000);
    expect(told(socket).slice(2)).toEqual(["5:show", "6:show"]);
    vi.advanceTimersByTime(3999);
    expect(told(socket).slice(4)).toEqual([]);
    vi.advanceTimersByTime(1);
    expect(told(socket).slice(4)).toEqual(["5:hide", "6:hide"]);
  });

  it("leaves a window alone that is uncovered during a look: it is not hidden at its end", () => {
    const { socket } = desk();
    const cover = maximisedCover();
    vi.advanceTimersByTime(60_000);
    lookAtCoveredWindows();
    vi.advanceTimersByTime(2000);
    useWindowStore.getState().hideWindow(cover);
    vi.advanceTimersByTime(60_000);
    expect(told(socket)).toEqual(["5:hide", "5:show"]);
  });

  it("does not look in a hidden tab or behind the cover", () => {
    const { socket } = desk();
    maximisedCover();
    vi.advanceTimersByTime(60_000);
    const visibility = vi.spyOn(document, "visibilityState", "get").mockReturnValue("hidden");
    expect(lookAtCoveredWindows()).toBeNull();
    visibility.mockReturnValue("visible");
    useAuthStore.setState({ locked: true });
    expect(lookAtCoveredWindows()).toBeNull();
    expect(told(socket)).toEqual(["5:hide"]);
    useAuthStore.setState({ locked: false });
    expect(lookAtCoveredWindows()).toBe(4000);
  });

  it("takes what arrives in a look's first second as the host's resend and the app catching up, not as drawing", () => {
    const { socket } = desk();
    maximisedCover();
    vi.advanceTimersByTime(60_000);

    lookAtCoveredWindows();
    vi.advanceTimersByTime(30);
    socket.draw(5, 400, 270);
    vi.advanceTimersByTime(170);
    socket.draw(5, 400, 270);
    vi.advanceTimersByTime(1800);
    socket.draw(5, 20, 20);
    vi.advanceTimersByTime(2000);
    expect(linuxWindowsDrawing()).toBe(false);
  });

  it("counts a frame in the three seconds after a look's first one, up to its last moment", () => {
    const { socket } = desk();
    maximisedCover();
    vi.advanceTimersByTime(60_000);

    for (const at of [1001, 3900]) {
      lookAtCoveredWindows();
      vi.advanceTimersByTime(at);
      socket.draw(5, 400, 17);
      vi.advanceTimersByTime(4000 - at);
      expect(linuxWindowsDrawing()).toBe(true);
      vi.advanceTimersByTime(60_000);
      expect(linuxWindowsDrawing()).toBe(false);
    }
  });

  it("answers by the frames in sight once a window is uncovered", () => {
    const { socket } = desk();
    socket.draw(5, 400, 17);
    const cover = maximisedCover();
    vi.advanceTimersByTime(500);
    useWindowStore.getState().hideWindow(cover);
    vi.advanceTimersByTime(10_000);
    expect(linuxWindowsDrawing()).toBe(false);
    expect(lookAtCoveredWindows()).toBeNull();
    expect(told(socket)).toEqual(["5:hide", "5:show"]);
  });

  it("leaves a covered window hidden when its workspace comes back, and looks at it at the next deadline", () => {
    const { socket } = desk();
    const foot = terminal(socket, 5);
    maximisedCover();
    vi.advanceTimersByTime(60_000);
    useWindowStore.getState().setActiveWorkspace(2);
    vi.advanceTimersByTime(60_000);
    const idle = idleLock();
    useWindowStore.getState().setActiveWorkspace(1);
    vi.advanceTimersByTime(60_000);
    expect(told(socket)).toEqual(["5:hide"]);

    foot.print(1000);
    vi.advanceTimersByTime(FIVE_MINUTES);
    expect(idle.locks).toEqual([]);
    expect(told(socket)).toEqual(["5:hide", "5:show", "5:hide"]);
    foot.rest();
    vi.advanceTimersByTime(FIVE_MINUTES);
    expect(idle.locks).toEqual([2 * (FIVE_MINUTES + 4000)]);
    idle.dispose();
  });
});
