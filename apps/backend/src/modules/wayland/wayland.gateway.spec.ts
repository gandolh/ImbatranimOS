import { Test } from "@nestjs/testing";
import type { INestApplication } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import type { AddressInfo, Server } from "net";
import { spawn, type ChildProcess } from "child_process";
import { once } from "events";
import { readFileSync } from "fs";
import { WebSocket, type RawData } from "ws";
import { PtyGateway } from "../pty/pty.gateway";
import { FilesService } from "../files/files.service";
import { DesktopSessions } from "../desktop-sessions/desktop-sessions.service";
import { LocalIdentityService } from "../auth/ws-auth";
import type { Caller } from "../identity/identity.types";
import { UpgradeRoutes } from "../../upgrade-routes";
import { WaylandGateway } from "./wayland.gateway";
import { SessionApps } from "./session-apps";
import { MAX_WAYLAND_SESSIONS } from "./wayland.constants";
import { WaylandHostService, type SessionListener, type SessionOutput } from "./wayland-host.service";
import type { HostInbound } from "./wayland.protocol";

const SESSION = "abcdefghijklmnop";
const HOUR = 3_600_000;
const realTimeout = setTimeout;
const sleep = (ms: number) => new Promise((r) => realTimeout(r, ms));

/** T for a stopped process. */
const stateOf = (pid: number) => {
  const stat = readFileSync(`/proc/${pid}/stat`, "utf8");
  return stat.slice(stat.lastIndexOf(")") + 2)[0];
};

const SHAPE = {
  scale: 1,
  geometry: { x: 0, y: 0, width: 700, height: 474 },
  decorations: "server" as const,
  min_width: 0,
  min_height: 0,
  max_width: 0,
  max_height: 0,
};

class FakeHost {
  listeners = new Map<string, SessionListener>();
  sent: HostInbound[] = [];
  opened: ({ session: string } & SessionOutput)[] = [];
  closed: string[] = [];
  unavailable: string | null = null;
  /** The app of every window, by its process. As the real host, this one asks it on a close, unless it is frozen. */
  app: number | null = null;
  private frozen = false;
  /** The app's state as each `freeze` came in. */
  states: string[] = [];

  open(session: string, output: SessionOutput, listener: SessionListener) {
    if (this.unavailable) return this.unavailable;
    this.opened.push({ session, ...output });
    this.listeners.set(session, listener);
    return null;
  }
  close(session: string) {
    this.closed.push(session);
    this.listeners.delete(session);
  }
  send(m: HostInbound) {
    this.sent.push(m);
    if (this.app === null) return;
    if (m.type === "freeze") {
      this.frozen = m.frozen;
      this.states.push(`${m.frozen ? "frozen" : "awake"} ${stateOf(this.app)}`);
    }
    if (m.type === "close" && !this.frozen && stateOf(this.app) === "T") {
      const { session, toplevel } = m;
      this.listeners.get(session)?.message({ type: "responding", session, toplevel, responding: false });
    }
  }
}

describe("WaylandGateway", () => {
  let app: INestApplication<Server>;
  let port: number;
  let host: FakeHost;
  let gateway: WaylandGateway;
  let desktops: DesktopSessions;
  let apps: SessionApps;
  const caller: Caller = { subject: "s", username: "owner", sid: "sid" };
  /** The cookies that are signed in. */
  const signIns = new Set<string>();
  /** What the sign-in tells its listeners after a password change. */
  let signInsEnded: () => void = () => undefined;
  const started: ChildProcess[] = [];

  const start = async (hours: number) => {
    host = new FakeHost();
    const moduleRef = await Test.createTestingModule({
      providers: [
        PtyGateway,
        FilesService,
        WaylandGateway,
        UpgradeRoutes,
        { provide: WaylandHostService, useValue: host },
        SessionApps,
        DesktopSessions,
        {
          provide: LocalIdentityService,
          useValue: {
            onSignInsEnded: (listener: () => void) => (signInsEnded = listener),
            authenticate: (cookie: string | undefined) =>
              signIns.has(cookie ?? "")
                ? Promise.resolve({ ...caller, sid: `sid of ${cookie}` })
                : Promise.reject(new Error("no session")),
          },
        },
        {
          provide: ConfigService,
          useValue: {
            get: (k: string) =>
              k === "FRONTEND_URL" ? "http://localhost:5173" : k === "DESKTOP_KEEP_HOURS" ? hours : undefined,
          },
        },
      ],
    }).compile();
    app = moduleRef.createNestApplication({ logger: false });
    gateway = moduleRef.get(WaylandGateway);
    gateway.killAfterMs = 50;
    desktops = moduleRef.get(DesktopSessions);
    apps = moduleRef.get(SessionApps);
    await app.listen(0);
    port = (app.getHttpServer().address() as AddressInfo).port;
  };

  beforeEach(async () => {
    signIns.clear();
    signIns.add("imb_session=good");
    await start(24);
  });

  afterEach(async () => {
    jest.useRealTimers();
    for (const child of started.splice(0)) child.kill("SIGKILL");
    await app.close();
  });

  const HELD = [
    "Date",
    "hrtime",
    "nextTick",
    "queueMicrotask",
    "setImmediate",
    "clearImmediate",
    "setInterval",
    "clearInterval",
  ] as const;
  /** From here on the clocks of a desktop its tab left are moved by hand; sockets and processes stay real. */
  const holdClocks = () => jest.useFakeTimers({ doNotFake: [...HELD] });

  /** A process in a group of its own, as an app started from Start is. */
  const startApp = () => {
    const child = spawn("sleep", ["1000"], { detached: true, stdio: "ignore" });
    started.push(child);
    return child.pid!;
  };

  const sweep = () => (gateway as unknown as { sweepRevoked: () => Promise<void> }).sweepRevoked();

  /** Close a tab, and wait until the server knows. */
  const leave = async (tab: ReturnType<typeof open>, session = SESSION) => {
    await tab.opened;
    tab.ws.close();
    await tab.closed;
    await until(() => !gateway.hasSession(session));
  };

  const url = (q: string) => `ws://127.0.0.1:${port}/api/wayland?${q}`;
  const signedIn = { headers: { cookie: "imb_session=good" } };

  function open(q: string, opts: object = signedIn) {
    const ws = new WebSocket(url(q), opts);
    const messages: { text?: unknown; binary?: Buffer }[] = [];
    ws.on("message", (data: RawData, isBinary: boolean) => {
      const buf = Buffer.isBuffer(data) ? data : Buffer.from(data as ArrayBuffer);
      messages.push(isBinary ? { binary: buf } : { text: JSON.parse(buf.toString("utf8")) });
    });
    const closed = new Promise<{ code: number; reason: string }>((resolve) =>
      ws.on("close", (code, reason) => resolve({ code, reason: reason.toString() })),
    );
    const opened = new Promise<void>((resolve, reject) => {
      ws.on("open", () => resolve());
      ws.on("unexpected-response", (_req, res) => reject(new Error(String(res.statusCode))));
      ws.on("error", reject);
    });
    return { ws, messages, closed, opened };
  }

  const until = async (check: () => boolean) => {
    for (let i = 0; i < 300 && !check(); i++) await sleep(10);
    expect(check()).toBe(true);
  };

  it("refuses an upgrade without a sign-in", async () => {
    const c = open(`session=${SESSION}`, {});
    await expect(c.opened).rejects.toThrow("401");
    expect(host.opened).toEqual([]);
  });

  it("refuses a missing or unsafe session id before checking the sign-in", async () => {
    await expect(open("width=10").opened).rejects.toThrow("400");
    await expect(open("session=..%2F..%2Fetc").opened).rejects.toThrow("400");
  });

  it("opens the session's display at the tab's viewport and relays its windows", async () => {
    const c = open(`session=${SESSION}&width=1280&height=720&ratio=2&codecs=vp8,av1,vp8`);
    await c.opened;
    await until(() => host.opened.length === 1);
    expect(host.opened[0]).toEqual({
      session: SESSION,
      width: 1280,
      height: 720,
      ratio: 2,
      codecs: ["vp8"],
    });

    const l = host.listeners.get(SESSION)!;
    l.message({
      type: "toplevel_created",
      session: SESSION,
      toplevel: 3,
      pid: 4242,
      parent: null,
      modal: false,
      title: "foot",
      app_id: "foot",
      width: 700,
      height: 474,
      ...SHAPE,
    });
    const body = Buffer.alloc(14);
    body.writeUInt32LE(3, 0);
    l.frame(body);
    await until(() => c.messages.length === 3);
    expect(c.messages.shift()?.text).toEqual({
      type: "session",
      resumed: false,
    });
    expect(c.messages[0].text).toEqual({
      type: "toplevel_created",
      toplevel: 3,
      pid: 4242,
      parent: null,
      modal: false,
      title: "foot",
      app_id: "foot",
      width: 700,
      height: 474,
      ...SHAPE,
    });
    expect(c.messages[1].binary?.[0]).toBe(2);
    expect(c.messages[1].binary?.subarray(1)).toEqual(body);
    expect(host.sent).toContainEqual({
      type: "frame_ack",
      session: SESSION,
      toplevel: 3,
    });

    c.ws.send(JSON.stringify({ type: "viewport", width: 800, height: 600, ratio: 1.5 }));
    await until(() => host.sent.some((m) => m.type === "output"));
    expect(host.sent).toContainEqual({
      type: "output",
      session: SESSION,
      width: 800,
      height: 600,
      ratio: 1.5,
    });

    c.ws.close();
    await c.closed;
    desktops.end(SESSION);
    expect(host.closed).toEqual([SESSION]);
  });

  it("sends the session's sound as it comes, with no acks", async () => {
    const c = open(`session=${SESSION}`);
    await c.opened;
    await until(() => host.listeners.has(SESSION));
    const body = Buffer.from([7, 0, 0, 0, 0xfc, 0xff, 0xfe]);
    host.listeners.get(SESSION)!.audio(body);
    await until(() => c.messages.some((m) => m.binary));
    const sound = c.messages.find((m) => m.binary)!.binary!;
    expect(sound[0]).toBe(3);
    expect(sound.subarray(1)).toEqual(body);
    expect(host.sent.some((m) => m.type === "frame_ack")).toBe(false);
    c.ws.close();
    await c.closed;
    desktops.end(SESSION);
    expect(host.closed).toEqual([SESSION]);
  });

  it("passes the tab's input to the host, checked, with the session", async () => {
    const c = open(`session=${SESSION}`);
    await c.opened;
    await until(() => host.listeners.has(SESSION));
    for (const m of [
      { type: "focus", toplevel: 3 },
      { type: "pointer_motion", toplevel: 3, x: 10.5, y: 20 },
      { type: "pointer_button", toplevel: 3, button: 0x110, pressed: true },
      { type: "pointer_button", toplevel: 3, button: 1, pressed: true },
      { type: "key", keycode: 30, pressed: true },
      { type: "key", keycode: "a", pressed: true },
      {
        type: "configure",
        toplevel: 3,
        width: 800,
        height: 600,
        maximized: false,
      },
      { type: "close", toplevel: 3 },
      { type: "run", command: "rm -rf ~" },
    ]) {
      c.ws.send(JSON.stringify(m));
    }
    await until(() => host.sent.some((m) => m.type === "close"));
    expect(host.sent.map((m) => m.type)).toEqual([
      "focus",
      "pointer_motion",
      "pointer_button",
      "key",
      "configure",
      "close",
    ]);
    expect(host.sent.every((m) => m.session === SESSION)).toBe(true);
    c.ws.close();
    await c.closed;
  });

  it("keeps one socket per session: a second one is told to pick a new id", async () => {
    const first = open(`session=${SESSION}`);
    await first.opened;
    const second = open(`session=${SESSION}`);
    expect((await second.closed).code).toBe(4409);
    expect(host.opened).toHaveLength(1);
    expect(first.ws.readyState).toBe(WebSocket.OPEN);
    first.ws.close();
    await first.closed;
  });

  it("keeps a session through a reload, and announces its windows again", async () => {
    const first = open(`session=${SESSION}&width=1000&height=700`);
    await first.opened;
    await until(() => host.listeners.has(SESSION));
    first.ws.close();
    await first.closed;
    const again = open(`session=${SESSION}&width=1200&height=800`);
    await again.opened;
    await until(() => host.sent.some((m) => m.type === "resync"));
    expect(host.opened).toHaveLength(1);
    expect(host.closed).not.toContain(SESSION);
    expect(host.sent).toContainEqual({
      type: "output",
      session: SESSION,
      width: 1200,
      height: 800,
      ratio: 1,
    });
    expect(host.sent).toContainEqual({ type: "resync", session: SESSION, codecs: [] });
    host.listeners.get(SESSION)!.message({ type: "toplevel_destroyed", session: SESSION, toplevel: 9 });
    await until(() => again.messages.length > 1);
    expect(again.messages.shift()?.text).toEqual({
      type: "session",
      resumed: true,
    });
    expect(again.messages[0].text).toEqual({
      type: "toplevel_destroyed",
      toplevel: 9,
    });
    again.ws.close();
    await again.closed;
  });

  it("says at once that the tab is gone, for a reload too, and says it for that session alone", async () => {
    const left: string[] = [];
    gateway.addSessionHooks({ tabLeft: (session) => left.push(`${session} ${gateway.hasSession(session)}`) });
    const staying = open("session=ponmlkjihgfedcba");
    const leaving = open(`session=${SESSION}`);
    await Promise.all([staying.opened, leaving.opened]);
    await until(() => host.listeners.size === 2);
    expect(left).toEqual([]);
    leaving.ws.close();
    await until(() => left.length > 0);
    expect(left).toEqual([`${SESSION} false`]);
    expect(host.closed).toEqual([]);
  });

  it("lets a reload's socket take over when the old one closes after it arrived", async () => {
    const old = open(`session=${SESSION}`);
    await old.opened;
    await until(() => host.listeners.has(SESSION));
    const fresh = open(`session=${SESSION}`);
    await fresh.opened;
    old.ws.close();
    await until(() => host.sent.some((m) => m.type === "resync"));
    expect(fresh.ws.readyState).toBe(WebSocket.OPEN);
    expect(host.opened).toHaveLength(1);
    fresh.ws.close();
    await fresh.closed;
  });

  it("with DESKTOP_KEEP_HOURS=0 ends the session 30 seconds after its tab went, and freezes nothing before", async () => {
    await app.close();
    await start(0);
    const app1 = startApp();
    const c = open(`session=${SESSION}`);
    await c.opened;
    apps.record(SESSION, app1);
    holdClocks();
    await leave(c);
    jest.advanceTimersByTime(29_999);
    await sleep(50);
    expect([host.closed, gateway.hasSession(SESSION), stateOf(app1)]).toEqual([[], false, "S"]);
    expect(host.sent.filter((m) => m.type === "freeze")).toEqual([]);
    jest.advanceTimersByTime(1);
    await until(() => started[0].signalCode === "SIGTERM");
    jest.advanceTimersByTime(gateway.killAfterMs);
    expect(host.closed).toEqual([SESSION]);
  }, 20_000);

  it("gives a desktop back 23 hours after its tab went, to another sign-in, and ends it after 24", async () => {
    const first = open(`session=${SESSION}`);
    await first.opened;
    holdClocks();
    await leave(first);
    jest.advanceTimersByTime(23 * HOUR);

    signIns.clear();
    signIns.add("imb_session=next");
    const stranger = open(`session=${SESSION}`);
    await expect(stranger.opened).rejects.toThrow("401");
    const guess = open("session=ponmlkjihgfedcba", { headers: { cookie: "imb_session=next" } });
    await until(() => guess.messages.length > 0);
    expect(guess.messages[0].text).toEqual({ type: "session", resumed: false });
    const again = open(`session=${SESSION}`, { headers: { cookie: "imb_session=next" } });
    await until(() => again.messages.length > 0);
    expect(again.messages[0].text).toEqual({ type: "session", resumed: true });
    await sweep();
    expect(gateway.hasSession(SESSION)).toBe(true);

    await leave(again);
    jest.advanceTimersByTime(24 * HOUR - 1);
    expect(host.closed).toEqual([]);
    jest.advanceTimersByTime(1);
    expect(host.closed).toEqual([SESSION]);
  });

  it("freezes a left desktop's apps after 30 seconds, one that connects later too, and wakes them for the tab", async () => {
    const [fromStart, fromTerminal] = [startApp(), startApp()];
    const first = open(`session=${SESSION}`);
    await first.opened;
    apps.record(SESSION, fromStart);
    host.app = fromStart;
    holdClocks();
    await leave(first);
    jest.advanceTimersByTime(29_999);
    await sleep(50);
    expect(stateOf(fromStart)).toBe("S");
    jest.advanceTimersByTime(1);
    await until(() => stateOf(fromStart) === "T");
    host.listeners.get(SESSION)!.message({ type: "clients", session: SESSION, pids: [fromTerminal] });
    await until(() => stateOf(fromTerminal) === "T");

    host.sent = [];
    const again = open(`session=${SESSION}`);
    await again.opened;
    await until(() => host.sent.length >= 3);
    // The windows are announced first: a frame the thaw brings before its window is one the tab drops.
    expect(host.sent.map((m) => m.type)).toEqual(["output", "resync", "freeze"]);
    await until(() => stateOf(fromStart) === "S" && stateOf(fromTerminal) === "S");
    again.ws.close();
  }, 20_000);

  it("leaves the session's bus awake while the apps are frozen, and ends it with the desktop", async () => {
    const pid = startApp();
    const bus = spawn("sh", ["-c", "sleep 1000 & echo $!; exec sleep 1000"], { detached: true });
    started.push(bus);
    const [line] = (await once(bus.stdout, "data")) as [Buffer];
    const startedByBus = Number(line.toString());
    const first = open(`session=${SESSION}`);
    await first.opened;
    apps.record(SESSION, pid);
    apps.record(SESSION, bus.pid!, "bus");
    holdClocks();
    await leave(first);
    jest.advanceTimersByTime(30_000);
    await until(() => stateOf(pid) === "T");
    host.listeners.get(SESSION)!.message({ type: "clients", session: SESSION, pids: [startedByBus] });
    await until(() => stateOf(startedByBus) === "T");
    expect(stateOf(bus.pid!)).toBe("S");

    await leave(open(`session=${SESSION}`));
    await until(() => stateOf(pid) === "S" && stateOf(startedByBus) === "S");
    desktops.end(SESSION);
    await until(() => bus.signalCode === "SIGTERM");
  }, 20_000);

  it("tells a frozen app from a hung one: the host hears that the apps are awake only once they are", async () => {
    const pid = startApp();
    const first = open(`session=${SESSION}`);
    await first.opened;
    apps.record(SESSION, pid);
    host.app = pid;
    holdClocks();
    await leave(first);
    jest.advanceTimersByTime(30_000);
    await until(() => stateOf(pid) === "T");

    const again = open(`session=${SESSION}`);
    await again.opened;
    again.ws.send(JSON.stringify({ type: "close", toplevel: 1 }));
    await until(() => host.sent.some((m) => m.type === "close"));
    expect(host.states[1]).toMatch(/^awake [SR]$/);

    process.kill(pid, "SIGSTOP");
    await until(() => stateOf(pid) === "T");
    again.ws.send(JSON.stringify({ type: "close", toplevel: 2 }));
    await until(() => again.messages.length > 1);
    expect(again.messages.map((m) => m.text)).toEqual([
      { type: "session", resumed: true },
      { type: "responding", toplevel: 2, responding: false },
    ]);
  }, 20_000);

  it("leaves apps frozen for a tab that comes back with its cover screen up, until it lifts", async () => {
    const pid = startApp();
    const first = open(`session=${SESSION}`);
    await first.opened;
    apps.record(SESSION, pid);
    first.ws.send(JSON.stringify({ type: "cover", covered: true }));
    await until(() => stateOf(pid) === "T");
    holdClocks();
    await leave(first);
    jest.advanceTimersByTime(30_000);
    const again = open(`session=${SESSION}`);
    await again.opened;
    again.ws.send(JSON.stringify({ type: "cover", covered: true }));
    again.ws.send(JSON.stringify({ type: "focus", toplevel: 1 }));
    await until(() => host.sent.some((m) => m.type === "focus"));
    expect(stateOf(pid)).toBe("T");
    again.ws.send(JSON.stringify({ type: "cover", covered: false }));
    await until(() => stateOf(pid) === "S");
    expect(host.sent.filter((m) => m.type === "freeze").map((m) => "frozen" in m && m.frozen)).toEqual([true, false]);
  }, 20_000);

  it("takes the socket from a sign-in that ended, hears nothing more from it, and keeps the desktop", async () => {
    const first = open(`session=${SESSION}`);
    await first.opened;
    await until(() => host.listeners.has(SESSION));
    signIns.clear();
    await sweep();
    first.ws.send(JSON.stringify({ type: "key", keycode: 30, pressed: true }));
    expect((await first.closed).code).toBe(4401);
    expect([gateway.hasSession(SESSION), host.closed, host.sent]).toEqual([false, [], []]);

    signIns.add("imb_session=next");
    const again = open(`session=${SESSION}`, { headers: { cookie: "imb_session=next" } });
    await until(() => again.messages.length > 0);
    expect(again.messages[0].text).toEqual({ type: "session", resumed: true });
  });

  it("on a full machine ends the desktop left the longest ago for a new one, and never an open one", async () => {
    const id = (i: number) => `desktop-number-${i}`;
    const tabs = Array.from({ length: MAX_WAYLAND_SESSIONS }, (_, i) => open(`session=${id(i)}`));
    await until(() => host.opened.length === MAX_WAYLAND_SESSIONS);
    expect((await open(`session=${id(8)}`).closed).code).toBe(4503);

    holdClocks();
    await leave(tabs[3], id(3));
    jest.advanceTimersByTime(60_000);
    await leave(tabs[1], id(1));
    jest.advanceTimersByTime(60_000);
    const fresh = open(`session=${id(9)}`);
    await until(() => fresh.messages.length > 0);
    expect(fresh.messages[0].text).toEqual({ type: "session", resumed: false });
    expect(host.closed).toEqual([id(3)]);
    expect([0, 2, 4, 5, 6, 7].every((i) => gateway.hasSession(id(i)))).toBe(true);
  });

  /** The desktop's connection is dead but not closed, and a tab of the sign-in `cookie` waits for it. */
  const waitsForDesktop = async (cookie = "imb_session=good") => {
    const old = open(`session=${SESSION}`, { ...signedIn, autoPong: false });
    await old.opened;
    await until(() => host.listeners.has(SESSION));
    jest.useFakeTimers({ doNotFake: HELD.filter((name) => !name.endsWith("Interval")) });
    const waiting = open(`session=${SESSION}`, { headers: { cookie } });
    await waiting.opened;
    await sleep(100);
    return waiting;
  };

  it("gives a desktop to the tab that comes back while its old connection is dead but not closed", async () => {
    const again = await waitsForDesktop();
    jest.advanceTimersByTime(2_100);
    await until(() => again.messages.length > 0);
    expect(again.messages[0].text).toEqual({ type: "session", resumed: true });
    expect(host.opened).toHaveLength(1);
  });

  it("gives a desktop to no tab whose sign-in ended while it waited, and keeps it for one that is signed in", async () => {
    signIns.add("imb_session=next");
    const waiting = await waitsForDesktop("imb_session=next");
    signIns.delete("imb_session=next");
    jest.advanceTimersByTime(2_100);
    expect((await waiting.closed).code).toBe(4401);
    expect([gateway.hasSession(SESSION), waiting.messages, host.closed]).toEqual([false, [], []]);

    const again = open(`session=${SESSION}`);
    await until(() => again.messages.length > 0);
    expect(again.messages[0].text).toEqual({ type: "session", resumed: true });
  });

  it("ends a desktop that a tab waits for when a password change ends every sign-in", async () => {
    signIns.add("imb_session=next");
    const waiting = await waitsForDesktop("imb_session=next");
    signIns.clear();
    signInsEnded();
    await until(() => host.closed.length > 0);
    jest.advanceTimersByTime(2_100);
    expect((await waiting.closed).code).toBe(4401);
    expect([host.closed, waiting.messages]).toEqual([[SESSION], []]);
  });

  it("ends a tab that sends what can't be read while it waits, and leaves the desktop with the tab that has it", async () => {
    const holder = open(`session=${SESSION}`);
    await holder.opened;
    await until(() => host.listeners.has(SESSION));
    const waiting = open(`session=${SESSION}`);
    await waiting.opened;
    // Text that isn't UTF-8, which RFC 6455 answers with 1007.
    waiting.ws.send(Buffer.from([0xff]), { binary: false });
    expect((await waiting.closed).code).toBe(1007);

    host.listeners.get(SESSION)?.audio(Buffer.from([7]));
    await until(() => holder.messages.some(({ binary }) => binary?.at(-1) === 7));
    expect([waiting.messages, gateway.hasSession(SESSION), host.closed]).toEqual([[], true, []]);
  });

  it("freezes the apps under the cover screen and wakes them after, without forwarding the cover", async () => {
    const c = open(`session=${SESSION}`);
    await c.opened;
    await until(() => host.listeners.has(SESSION));
    c.ws.send(JSON.stringify({ type: "cover", covered: true }));
    c.ws.send(JSON.stringify({ type: "cover", covered: true }));
    c.ws.send(JSON.stringify({ type: "visibility", visible: false }));
    c.ws.send(JSON.stringify({ type: "toplevel_visible", toplevel: 2, visible: false }));
    c.ws.send(JSON.stringify({ type: "cover", covered: false }));
    await until(() => host.sent.filter((m) => m.type === "freeze").length === 2);
    expect(host.sent.filter((m) => m.type !== "output")).toEqual([
      { type: "freeze", session: SESSION, frozen: true },
      { type: "visibility", session: SESSION, visible: false },
      {
        type: "toplevel_visible",
        session: SESSION,
        toplevel: 2,
        visible: false,
      },
      { type: "freeze", session: SESSION, frozen: false },
    ]);
    c.ws.close();
    await c.closed;
  });

  it("says which page shows a desktop's windows while its socket is open, after a reload too", async () => {
    const first = open(`session=${SESSION}&tab=page-of-the-test-1`);
    await until(() => first.messages.length > 0);
    expect(desktops.windowsTab(SESSION)).toBe("page-of-the-test-1");
    first.ws.close();
    await until(() => desktops.windowsTab(SESSION) === undefined);
    expect(gateway.hasSession(SESSION)).toBe(false);
    const again = open(`session=${SESSION}&tab=page-of-the-test-2`);
    await until(() => again.messages.length > 0);
    expect(desktops.windowsTab(SESSION)).toBe("page-of-the-test-2");
    again.ws.close();
    await again.closed;
  });

  it("holds no desktop for a page whose Linux windows can't come up", async () => {
    host.unavailable = "XDG_RUNTIME_DIR is not set";
    const told: string[] = [];
    desktops.listen({
      held: (id) => told.push(`held ${id}`),
      released: () => undefined,
      ended: () => undefined,
      unseenEnded: () => undefined,
    });
    const c = open(`session=${SESSION}&tab=page-of-the-test-1`);
    await c.closed;
    expect(told).toEqual([]);
    expect(desktops.windowsTab(SESSION)).toBeUndefined();
  });

  it("tells the tab when Linux apps are unavailable", async () => {
    host.unavailable = "XDG_RUNTIME_DIR is not set";
    const c = open(`session=${SESSION}`);
    const { code } = await c.closed;
    expect(code).toBe(4503);
    expect(c.messages[0].text).toEqual({
      type: "unavailable",
      reason: "XDG_RUNTIME_DIR is not set",
    });
  });

  it("closes the socket when the host goes away", async () => {
    const c = open(`session=${SESSION}`);
    await c.opened;
    await until(() => host.listeners.has(SESSION));
    host.listeners.get(SESSION)!.gone("exited (1)");
    expect((await c.closed).code).toBe(4503);
  });
});
