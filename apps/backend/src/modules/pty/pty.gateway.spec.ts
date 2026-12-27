import { Test } from "@nestjs/testing";
import type { INestApplication } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { connect, type AddressInfo, type Server, type Socket } from "net";
import { WebSocket } from "ws";
import * as pty from "node-pty";
import { PtyGateway } from "./pty.gateway";
import { WaylandGateway } from "../wayland/wayland.gateway";
import { CLOSE_SHELL_ATTACHED, MAX_SESSIONS, RESUME_PROBE_MS } from "./pty.constants";
import { LocalIdentityService } from "../auth/ws-auth";
import type { Caller } from "../identity/identity.types";
import { UpgradeRoutes } from "../../upgrade-routes";
import { FilesService } from "../files/files.service";
import { DesktopSessions } from "../desktop-sessions/desktop-sessions.service";
import { mkdtempSync, rmSync } from "fs";
import { tmpdir } from "os";
import { join } from "path";

/** Timers a test's own waits keep while the gateway's clocks are moved by hand. */
const realTimeout = setTimeout;
const pause = (ms: number) => new Promise((r) => realTimeout(r, ms));

const settings = (hours: number) => ({
  get: (key: string) =>
    ({ FRONTEND_URL: "http://localhost:5173", DESKTOP_KEEP_HOURS: hours })[
      key as "FRONTEND_URL" | "DESKTOP_KEEP_HOURS"
    ],
});

describe("PtyGateway upgrade handler", () => {
  let app: INestApplication<Server>;
  let port: number;

  const session: Caller = {
    subject: "subject_owner",
    username: "owner",
    sid: "sid_good",
  };

  let held: Promise<Caller> | null = null;
  let release: () => void = () => undefined;
  let authStarted: () => void = () => undefined;
  const hold = () => {
    held = new Promise<Caller>((r) => {
      release = () => r(session);
    });
    return new Promise<void>((r) => {
      authStarted = r;
    });
  };

  const identityMock = {
    onSignInsEnded: () => undefined,
    authenticate: (cookieHeader: string | undefined) => {
      if (!cookieHeader?.includes("imb_session=good")) {
        return Promise.reject(new Error("session is not active"));
      }
      const pending = held;
      held = null;
      authStarted();
      return pending ?? Promise.resolve(session);
    },
  };

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      providers: [
        PtyGateway,
        UpgradeRoutes,
        FilesService,
        DesktopSessions,
        { provide: LocalIdentityService, useValue: identityMock },
        { provide: WaylandGateway, useValue: { x11Display: () => null } },
        { provide: ConfigService, useValue: settings(24) },
      ],
    }).compile();

    app = moduleRef.createNestApplication({ logger: false });
    await app.listen(0);
    port = (app.getHttpServer().address() as AddressInfo).port;
  });

  afterAll(async () => {
    await app.close();
  });

  const rawUpgrade = (path: string, cookie?: string): Socket => {
    const socket = connect(port, "127.0.0.1");
    socket.write(
      `GET ${path} HTTP/1.1\r\n` +
        `Host: 127.0.0.1:${port}\r\n` +
        "Upgrade: websocket\r\n" +
        "Connection: Upgrade\r\n" +
        "Sec-WebSocket-Key: dGhlIHNhbXBsZSBub25jZQ==\r\n" +
        "Sec-WebSocket-Version: 13\r\n" +
        (cookie ? `Cookie: ${cookie}\r\n` : "") +
        "\r\n",
    );
    return socket;
  };

  const openTerminal = () =>
    new Promise<string>((resolve, reject) => {
      const ws = new WebSocket(`ws://127.0.0.1:${port}/api/pty`, {
        headers: { cookie: "imb_session=good" },
      });
      let buf = "";
      const timer = setTimeout(() => {
        ws.close();
        reject(new Error(`no echo; got: ${buf}`));
      }, 8000);
      ws.on("open", () => ws.send(JSON.stringify({ type: "input", data: "echo STILL_UP\r" })));
      ws.on("message", (data) => {
        // eslint-disable-next-line @typescript-eslint/no-base-to-string
        buf += data.toString();
        if (buf.includes("STILL_UP")) {
          clearTimeout(timer);
          ws.close();
          resolve(buf);
        }
      });
      ws.on("error", reject);
    });

  it("survives a client that resets the connection during authentication", async () => {
    const started = hold();
    const socket = rawUpgrade("/api/pty", "imb_session=good");
    socket.on("error", () => undefined);
    await started;

    socket.resetAndDestroy();
    await new Promise((r) => setTimeout(r, 100));
    release();
    await new Promise((r) => setTimeout(r, 100));

    await expect(openTerminal()).resolves.toContain("STILL_UP");
  }, 15000);

  it("answers an upgrade to another path with 404 and closes it", async () => {
    const socket = rawUpgrade("/api/nope", "imb_session=good");
    const result = await new Promise<{ head: string; closed: boolean }>((resolve) => {
      let head = "";
      const timer = setTimeout(() => resolve({ head, closed: false }), 3000);
      socket.on("data", (d: Buffer) => {
        head += d.toString("latin1");
      });
      socket.on("close", () => {
        clearTimeout(timer);
        resolve({ head, closed: true });
      });
      socket.on("error", () => undefined);
    });
    socket.destroy();
    expect(result.head.startsWith("HTTP/1.1 404")).toBe(true);
    expect(result.closed).toBe(true);
  });
});

describe("PtyGateway revocation sweep", () => {
  let app: INestApplication<Server>;
  let gateway: PtyGateway;
  let desktops: DesktopSessions;
  let url: string;
  const open: WebSocket[] = [];

  const live = new Set<string>();
  const caller: Caller = {
    subject: "subject_owner",
    username: "owner",
    sid: "sid_a",
  };
  /** What the sign-in tells its listeners after a password change. */
  let signInsEnded: () => void = () => undefined;
  const identityMock = {
    onSignInsEnded: (listener: () => void) => (signInsEnded = listener),
    authenticate: (cookieHeader: string | undefined) =>
      live.has(cookieHeader ?? "")
        ? Promise.resolve({ ...caller, sid: `sid of ${cookieHeader}` })
        : Promise.reject(new Error("session is not active")),
  };

  const sweep = () => (gateway as unknown as { sweepRevoked: () => Promise<void> }).sweepRevoked();

  const start = async (hours: number) => {
    const moduleRef = await Test.createTestingModule({
      providers: [
        PtyGateway,
        UpgradeRoutes,
        FilesService,
        DesktopSessions,
        { provide: LocalIdentityService, useValue: identityMock },
        { provide: WaylandGateway, useValue: { x11Display: () => null } },
        { provide: ConfigService, useValue: settings(hours) },
      ],
    }).compile();
    app = moduleRef.createNestApplication({ logger: false });
    await app.listen(0);
    gateway = moduleRef.get(PtyGateway);
    desktops = moduleRef.get(DesktopSessions);
    url = `ws://127.0.0.1:${(app.getHttpServer().address() as AddressInfo).port}/api/pty`;
  };

  beforeEach(async () => {
    live.clear();
    await start(24);
  });

  afterEach(async () => {
    jest.useRealTimers();
    for (const ws of open.splice(0)) ws.terminate();
    texts.clear();
    await app.close();
  });

  const texts = new Map<WebSocket, { text: string }>();

  const shell = (cookie: string, query = "", autoPong = true) =>
    new Promise<WebSocket>((resolve, reject) => {
      const ws = new WebSocket(`${url}${query}`, { headers: { cookie }, autoPong });
      open.push(ws);
      const got = { text: "" };
      texts.set(ws, got);
      ws.on("message", (data) => {
        // eslint-disable-next-line @typescript-eslint/no-base-to-string
        got.text += data.toString();
      });
      ws.on("open", () => resolve(ws));
      ws.on("unexpected-response", (_req, res) => reject(new Error(`refused ${res.statusCode}`)));
      ws.on("error", reject);
    });

  const closeCode = (ws: WebSocket, ms = 1000) =>
    new Promise<number | "open">((resolve) => {
      if (ws.readyState === WebSocket.CLOSED) return resolve(-1);
      const timer = setTimeout(() => resolve("open"), ms);
      ws.on("close", (code) => {
        clearTimeout(timer);
        resolve(code);
      });
    });

  it("(a) keeps a shell open while its session is live", async () => {
    live.add("imb_session=A");
    const ws = await shell("imb_session=A");

    await sweep();
    expect(await closeCode(ws, 300)).toBe("open");
  });

  it("(b) closes the shell with 4401 once the session ends", async () => {
    live.add("imb_session=A");
    const ws = await shell("imb_session=A");

    live.clear();
    const closed = closeCode(ws);
    await sweep();
    expect(await closed).toBe(4401);
  });

  it("(c) refuses a shell over MAX_SESSIONS with 503", async () => {
    live.add("imb_session=A");
    for (let i = 0; i < MAX_SESSIONS; i++) await shell("imb_session=A");
    await expect(shell("imb_session=A")).rejects.toThrow("refused 503");
  }, 30_000);

  const received = (ws: WebSocket) => texts.get(ws) ?? { text: "" };

  const pidOf = (ws: WebSocket, label: string, got: { text: string }) =>
    new Promise<number>((resolve, reject) => {
      const pattern = new RegExp(`${label}=(\\d+)`);
      const timer = setTimeout(() => reject(new Error(`no ${label}; got: ${got.text}`)), 8000);
      const check = () => {
        const m = pattern.exec(got.text);
        if (!m) return;
        clearTimeout(timer);
        ws.off("message", check);
        resolve(Number(m[1]));
      };
      ws.on("message", check);
      ws.send(JSON.stringify({ type: "input", data: `echo ${label}=$$\r` }));
    });

  const drop = async (ws: WebSocket) => {
    const closed = closeCode(ws);
    ws.close();
    await closed;
    await pause(50);
  };

  const T = "token-for-window-1";
  const TAB1 = "desktop-of-tab-1";
  const TAB2 = "desktop-of-tab-2";
  const HOUR = 3_600_000;

  /** The clocks of what a tab left are moved by hand from here on; sockets and shells stay real. */
  const holdClocks = () =>
    jest.useFakeTimers({
      doNotFake: [
        "Date",
        "hrtime",
        "nextTick",
        "queueMicrotask",
        "setImmediate",
        "clearImmediate",
        "setInterval",
        "clearInterval",
      ],
    });
  const alive = (pid: number) => {
    try {
      process.kill(pid, 0);
      return true;
    } catch {
      return false;
    }
  };
  const until = async (check: () => boolean) => {
    for (let i = 0; i < 200 && !check(); i++) await pause(10);
    expect(check()).toBe(true);
  };

  it("(e) gives a tab that comes back with its token the same shell", async () => {
    live.add("imb_session=A");
    const first = await shell("imb_session=A", `?session=${TAB1}&shell=${T}`);
    const pid = await pidOf(first, "FIRST", received(first));
    await drop(first);

    const again = await shell("imb_session=A", `?session=${TAB1}&resume=${T}`);
    const got = received(again);
    expect(await pidOf(again, "AGAIN", got)).toBe(pid);
    expect(got.text.startsWith("\x1bc")).toBe(true);
    expect(got.text).not.toContain("previous shell");
  }, 20_000);

  it("(f) refuses a second socket for a shell a live socket holds with 4409", async () => {
    live.add("imb_session=A");
    await shell("imb_session=A", `?session=${TAB1}&shell=${T}`);
    const copy = await shell("imb_session=A", `?session=${TAB1}&resume=${T}`);
    expect(await closeCode(copy, 4000)).toBe(CLOSE_SHELL_ATTACHED);
  }, 10_000);

  it("(g) ends the shell at once when the tab says its window closed", async () => {
    live.add("imb_session=A");
    const first = await shell("imb_session=A", `?session=${TAB1}&shell=${T}`);
    const pid = await pidOf(first, "FIRST", received(first));
    first.send(JSON.stringify({ type: "close" }));
    await drop(first);

    const again = await shell("imb_session=A", `?session=${TAB1}&resume=${T}`);
    const got = received(again);
    expect(await pidOf(again, "AGAIN", got)).not.toBe(pid);
    expect(got.text).toContain("previous shell had ended");
  }, 20_000);

  it("(h) finds a shell only from the tab it was started in", async () => {
    live.add("imb_session=A");
    const first = await shell("imb_session=A", `?session=${TAB1}&shell=${T}`);
    const pid = await pidOf(first, "FIRST", received(first));
    await drop(first);

    const other = await shell("imb_session=A", `?session=${TAB2}&resume=${T}`);
    expect(await pidOf(other, "OTHER", received(other))).not.toBe(pid);
  }, 20_000);

  it("(i) closes the socket of a sign-in that ended, and keeps the shell for the next one", async () => {
    live.add("imb_session=A");
    const first = await shell("imb_session=A", `?session=${TAB1}&shell=${T}`);
    const pid = await pidOf(first, "FIRST", received(first));

    live.clear();
    const closed = closeCode(first);
    await sweep();
    expect(await closed).toBe(4401);
    await expect(shell("imb_session=A", `?session=${TAB1}&resume=${T}`)).rejects.toThrow("refused 401");
    await sweep();

    live.add("imb_session=B");
    const again = await shell("imb_session=B", `?session=${TAB1}&resume=${T}`);
    expect(await pidOf(again, "AGAIN", received(again))).toBe(pid);
    await sweep();
    expect(await closeCode(again, 300)).toBe("open");
  }, 20_000);

  it("(l) gives a signed-in tab with another token, or none, a shell of its own", async () => {
    live.add("imb_session=A");
    const first = await shell("imb_session=A", `?session=${TAB1}&shell=${T}`);
    const pid = await pidOf(first, "FIRST", received(first));
    await drop(first);

    const guess = await shell("imb_session=A", `?session=${TAB1}&resume=token-for-window-2`);
    expect(await pidOf(guess, "GUESS", received(guess))).not.toBe(pid);
    const unnamed = await shell("imb_session=A", `?session=${TAB1}`);
    expect(await pidOf(unnamed, "UNNAMED", received(unnamed))).not.toBe(pid);
  }, 20_000);

  it("(m) keeps a shell and its job for 24 hours, then ends them", async () => {
    live.add("imb_session=A");
    const first = await shell("imb_session=A", `?session=${TAB1}&shell=${T}`);
    const pid = await pidOf(first, "FIRST", received(first));
    first.send(JSON.stringify({ type: "input", data: "sleep 1000 & echo JOB=$!\r" }));
    await until(() => /JOB=\d+/.test(received(first).text));
    const job = Number(/JOB=(\d+)/.exec(received(first).text)![1]);
    holdClocks();
    await drop(first);
    jest.advanceTimersByTime(23 * HOUR);
    const again = await shell("imb_session=A", `?session=${TAB1}&resume=${T}`);
    expect(await pidOf(again, "AGAIN", received(again))).toBe(pid);

    await drop(again);
    jest.advanceTimersByTime(24 * HOUR - 1);
    await pause(100);
    expect([alive(pid), alive(job)]).toEqual([true, true]);
    jest.advanceTimersByTime(1);
    await until(() => !alive(pid) && !alive(job));
  }, 20_000);

  it("(n) with DESKTOP_KEEP_HOURS=0 ends a shell 30 seconds after its socket went", async () => {
    await app.close();
    await start(0);
    live.add("imb_session=A");
    const first = await shell("imb_session=A", `?session=${TAB1}&shell=${T}`);
    const pid = await pidOf(first, "FIRST", received(first));
    holdClocks();
    await drop(first);
    jest.advanceTimersByTime(29_999);
    await pause(100);
    expect(alive(pid)).toBe(true);
    jest.advanceTimersByTime(1);
    await until(() => !alive(pid));
  }, 20_000);

  it("(o) leaves no process of a desktop that ended, a job that ignores the hang-up included", async () => {
    live.add("imb_session=A");
    const mine = await shell("imb_session=A", `?session=${TAB1}&shell=${T}`);
    const pid = await pidOf(mine, "MINE", received(mine));
    mine.send(JSON.stringify({ type: "input", data: "(trap '' HUP; exec sleep 1000) & echo JOB=$!\r" }));
    await until(() => /JOB=\d+/.test(received(mine).text));
    const job = Number(/JOB=(\d+)/.exec(received(mine).text)![1]);
    const other = await shell("imb_session=A", `?session=${TAB2}&shell=${T}`);
    const otherPid = await pidOf(other, "OTHER", received(other));

    holdClocks();
    const closed = closeCode(mine);
    desktops.end(TAB1);
    expect(await closed).toBe(1000);
    await until(() => !alive(pid));
    expect(alive(job)).toBe(true);
    jest.advanceTimersByTime(5_000);
    await until(() => !alive(job));
    expect(alive(otherPid)).toBe(true);
  }, 20_000);

  it("(p) on a full machine a new shell ends the desktop left the longest ago, and never an open one", async () => {
    live.add("imb_session=A");
    const pids: number[] = [];
    const left: WebSocket[] = [];
    for (const desktop of ["left-first-abcdef", "left-second-abcde"]) {
      const ws = await shell("imb_session=A", `?session=${desktop}&shell=${T}`);
      pids.push(await pidOf(ws, "P", received(ws)));
      left.push(ws);
    }
    for (let i = left.length; i < MAX_SESSIONS; i++) {
      await shell("imb_session=A", `?session=${TAB1}&shell=${T}-${i}`);
    }
    await expect(shell("imb_session=A", `?session=${TAB2}&shell=${T}`)).rejects.toThrow("refused 503");

    holdClocks();
    await drop(left[0]);
    jest.advanceTimersByTime(60_000);
    await drop(left[1]);
    jest.advanceTimersByTime(60_000);
    const fresh = await shell("imb_session=A", `?session=${TAB2}&shell=${T}`);
    await pidOf(fresh, "FRESH", received(fresh));
    await until(() => !alive(pids[0]));
    expect(alive(pids[1])).toBe(true);
  }, 30_000);

  /** A tab whose network went away without a word holds a shell, and the tab of the sign-in B waits for it. */
  const waitsForShell = async () => {
    live.add("imb_session=A").add("imb_session=B");
    const lost = await shell("imb_session=A", `?session=${TAB1}&shell=${T}`, false);
    const pid = await pidOf(lost, "FIRST", received(lost));
    const asked = new Promise((r) => lost.once("ping", r));
    holdClocks();
    const waiting = await shell("imb_session=B", `?session=${TAB1}&resume=${T}`);
    await asked;
    return { pid, answer: new Promise<number>((r) => waiting.on("close", r)) };
  };

  it("(q) gives a shell to no tab whose sign-in ended while it waited, and keeps it for one that is signed in", async () => {
    const { pid, answer } = await waitsForShell();
    live.delete("imb_session=B");
    jest.advanceTimersByTime(RESUME_PROBE_MS);
    expect(await answer).toBe(4401);

    jest.useRealTimers();
    const again = await shell("imb_session=A", `?session=${TAB1}&resume=${T}`);
    expect(await pidOf(again, "AGAIN", received(again))).toBe(pid);
  }, 20_000);

  it("(r) ends a shell that a tab waits for when a password change ends every sign-in", async () => {
    const { pid, answer } = await waitsForShell();
    live.clear();
    signInsEnded();
    expect(await answer).toBe(4401);
    await until(() => !alive(pid));
  }, 20_000);

  it("(s) starts no shell for a sign-in that ended while its start folder was looked up", async () => {
    live.add("imb_session=A");
    const spawn = jest.spyOn(pty, "spawn");
    let found: () => void = () => undefined;
    const lookup = jest
      .spyOn(app.get(FilesService), "resolveSafe")
      .mockReturnValue(new Promise((r) => (found = () => r({ rootDir: tmpdir(), abs: tmpdir(), key: "" }))));
    try {
      const asked = shell("imb_session=A", "?root=home&path=work");
      await until(() => lookup.mock.calls.length > 0);
      live.clear();
      found();
      await expect(asked).rejects.toThrow("refused 401");
      expect(spawn).not.toHaveBeenCalled();
    } finally {
      spawn.mockRestore();
    }
  }, 20_000);

  it("(j) counts detached shells toward MAX_SESSIONS, and lets a tab come back to one", async () => {
    live.add("imb_session=A");
    for (let i = 0; i < MAX_SESSIONS; i++) {
      await drop(await shell("imb_session=A", `?session=${TAB1}&shell=${T}-${i}`));
    }
    await expect(shell("imb_session=A", `?session=${TAB1}&shell=one-too-many`)).rejects.toThrow("refused 503");
    const again = await shell("imb_session=A", `?session=${TAB1}&resume=${T}-0`);
    expect(await closeCode(again, 300)).toBe("open");
  }, 30_000);

  it("(k) starts a shell in the folder the URL names, and in home for one that isn't a folder", async () => {
    live.add("imb_session=A");
    const dir = mkdtempSync(join(tmpdir(), "pty-cwd-"));
    try {
      const inDir = await shell("imb_session=A", `?cwd=${encodeURIComponent(dir)}`);
      await pidOf(inDir, "P", received(inDir));
      inDir.send(JSON.stringify({ type: "input", data: "echo WHERE=$(pwd)\r" }));
      await new Promise((r) => setTimeout(r, 500));
      expect(received(inDir).text).toContain(`WHERE=${dir}`);

      const bad = await shell("imb_session=A", `?cwd=${encodeURIComponent("relative/path")}`);
      await pidOf(bad, "P", received(bad));
      bad.send(JSON.stringify({ type: "input", data: "echo WHERE=$(pwd)\r" }));
      await new Promise((r) => setTimeout(r, 500));
      expect(received(bad).text).not.toContain(`WHERE=${dir}`);
      expect(received(bad).text).toMatch(/WHERE=\//);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  }, 20_000);

  it("(d) closes with 1011 when the shell cannot be spawned", async () => {
    live.add("imb_session=A");
    const spawn = jest.spyOn(pty, "spawn").mockImplementation(() => {
      throw new Error("no shell here");
    });
    try {
      const ws = await shell("imb_session=A");
      expect(await closeCode(ws)).toBe(1011);
    } finally {
      spawn.mockRestore();
    }
  });
});
