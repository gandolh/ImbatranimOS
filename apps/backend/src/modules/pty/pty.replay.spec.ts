import { Test } from "@nestjs/testing";
import type { INestApplication } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import type { AddressInfo, Server } from "net";
import { WebSocket } from "ws";
import { ClosedShellsController } from "./closed-shells.controller";
import { PtyGateway } from "./pty.gateway";
import { WaylandGateway } from "../wayland/wayland.gateway";
import { CLOSE_REVOKED, CLOSE_SHELL_ATTACHED, RESUME_PROBE_MS } from "./pty.constants";
import { LocalIdentityService } from "../auth/ws-auth";
import { UpgradeRoutes } from "../../upgrade-routes";
import { FilesService } from "../files/files.service";
import { DesktopSessions } from "../desktop-sessions/desktop-sessions.service";

/** A test's own waits, while the gateway's clocks are moved by hand. */
const realTimeout = setTimeout;
const pause = (ms: number) => new Promise((r) => realTimeout(r, ms));
const SHELL = "session=desktop-of-one-tab&resume=token-for-window-1";
const LAPTOP = "imb_session=laptop";
const PHONE = "imb_session=phone";

/**
 * The paths that `.claude/skills/verify-terminal-sessions` found, on the real gateway with real sockets and shells.
 * A path that breaks a rule is a test that is expected to fail (`it.failing`). Today none does.
 */
describe("a Terminal's shell, in the orders the model found", () => {
  let app: INestApplication<Server>;
  let url: string;
  let open: Tab[];
  let signedIn: Set<string | undefined>;

  interface Tab {
    ws: WebSocket;
    text: string;
    /** Pings of the server that the tab has not answered. */
    pings: number;
    code: number | null;
  }

  beforeEach(async () => {
    const settings = { FRONTEND_URL: "http://localhost:5173", DESKTOP_KEEP_HOURS: 24 };
    const caller = { subject: "subject_owner", username: "owner", sid: "sid_a" };
    const moduleRef = await Test.createTestingModule({
      controllers: [ClosedShellsController],
      providers: [
        PtyGateway,
        UpgradeRoutes,
        FilesService,
        DesktopSessions,
        {
          provide: LocalIdentityService,
          useValue: {
            onSignInsEnded: () => undefined,
            authenticate: (cookie: string | undefined) =>
              signedIn.has(cookie) ? Promise.resolve(caller) : Promise.reject(new Error("the sign-in has ended")),
          },
        },
        { provide: WaylandGateway, useValue: { x11Display: () => null } },
        { provide: ConfigService, useValue: { get: (key: keyof typeof settings) => settings[key] } },
      ],
    }).compile();
    app = moduleRef.createNestApplication({ logger: false });
    await app.listen(0);
    url = `ws://127.0.0.1:${(app.getHttpServer().address() as AddressInfo).port}/api/pty`;
    open = [];
    signedIn = new Set([LAPTOP, PHONE]);
  });

  afterEach(async () => {
    jest.useRealTimers();
    for (const { ws } of open) ws.terminate();
    await app.close();
  });

  const until = async (check: () => boolean) => {
    for (let i = 0; i < 300 && !check(); i++) await pause(10);
    expect(check()).toBe(true);
  };

  /** A tab that asks for the shell, and answers a ping only when the test says so. */
  const tab = async (cookie = LAPTOP): Promise<Tab> => {
    const ws = new WebSocket(`${url}?${SHELL}`, { autoPong: false, headers: { cookie } });
    const made: Tab = { ws, text: "", pings: 0, code: null };
    open.push(made);
    // eslint-disable-next-line @typescript-eslint/no-base-to-string
    ws.on("message", (data) => (made.text += data.toString()));
    ws.on("ping", () => (made.pings += 1));
    ws.on("close", (code) => (made.code = code));
    await new Promise((resolve, reject) => ws.on("open", resolve).on("error", reject));
    return made;
  };

  const type = ({ ws }: Tab, data: string) => ws.send(JSON.stringify({ type: "input", data }));

  /** The person closes the Terminal's window. */
  const closeWindow = ({ ws }: Tab) => {
    ws.send(JSON.stringify({ type: "close" }));
    ws.close();
  };

  const pidOf = async (of: Tab) => {
    type(of, "echo PID=$$\r");
    await until(() => /PID=\d+/.test(of.text));
    return Number(/PID=(\d+)/.exec(of.text)?.[1]);
  };

  const alive = (pid: number) => {
    try {
      process.kill(pid, 0);
      return true;
    } catch {
      return false;
    }
  };

  /** From here on the server's time limits pass when the test says so. Sockets and shells stay real. */
  const holdClocks = () =>
    jest.useFakeTimers({
      doNotFake: ["Date", "hrtime", "nextTick", "queueMicrotask", "setImmediate", "clearImmediate", "setInterval"],
    });

  /** One tab shows the shell, and two more ask for it before the first has answered the server's ping. */
  const twoAsk = async () => {
    const holder = await tab();
    await pidOf(holder);
    holdClocks();
    const asking = [await tab(), await tab()];
    await until(() => holder.pings > 0);
    await pause(50);
    for (let i = 0; i < holder.pings; i++) holder.ws.pong();
    await until(() => asking.some(({ code }) => code === CLOSE_SHELL_ATTACHED));
    jest.advanceTimersByTime(RESUME_PROBE_MS);
    await pause(100);
    return { holder, asking };
  };

  it("a tab that answers keeps its shell when two others ask for it", async () => {
    const { holder } = await twoAsk();
    expect(holder.code).toBeNull();
  });

  it("both of two tabs that ask for a shell get an answer", async () => {
    const { asking } = await twoAsk();
    expect(asking.map(({ code }) => code)).toEqual([CLOSE_SHELL_ATTACHED, CLOSE_SHELL_ATTACHED]);
  });

  it("the first of two tabs that ask gets the shell of a tab that is gone, and the other is told", async () => {
    const lost = await tab();
    const pid = await pidOf(lost);
    holdClocks();
    const first = await tab();
    await until(() => lost.pings === 1);
    const second = await tab();
    await pause(50);
    jest.advanceTimersByTime(RESUME_PROBE_MS);
    await until(() => [first, second].some(({ code }) => code === CLOSE_SHELL_ATTACHED));
    expect([first.code, second.code]).toEqual([null, CLOSE_SHELL_ATTACHED]);
    expect(await pidOf(first)).toBe(pid);
  });

  it("of two tabs that ask, one whose sign-in ended meanwhile is told so, and the other gets the shell", async () => {
    const lost = await tab();
    const pid = await pidOf(lost);
    holdClocks();
    const signedOut = await tab(PHONE);
    await until(() => lost.pings === 1);
    const other = await tab();
    await pause(50);
    signedIn.delete(PHONE);
    jest.advanceTimersByTime(RESUME_PROBE_MS);
    await until(() => signedOut.code !== null);
    expect([signedOut.code, other.code]).toEqual([CLOSE_REVOKED, null]);
    expect(await pidOf(other)).toBe(pid);
  });

  /** The network of the tab went away without a word, and the tab asks for its shell on a new socket. */
  const comesBack = async (cookie = LAPTOP) => {
    const lost = await tab(cookie);
    const pid = await pidOf(lost);
    holdClocks();
    const back = await tab(cookie);
    await until(() => lost.pings === 1);
    return { lost, back, pid };
  };

  it("a window that is closed while it waits for its shell ends the shell", async () => {
    const { back, pid } = await comesBack();
    closeWindow(back);
    await until(() => back.code !== null);
    jest.advanceTimersByTime(RESUME_PROBE_MS);
    await until(() => !alive(pid));
    expect(alive(pid)).toBe(false);
  });

  it("what a page types and the size it tells while the shell is on its way arrive in their order", async () => {
    const { back } = await comesBack();
    back.ws.send(JSON.stringify({ type: "resize", cols: 97, rows: 31 }));
    type(back, "echo HEARD=$((40+2)) ");
    type(back, "$(stty size)\r");
    await pause(50);
    jest.advanceTimersByTime(RESUME_PROBE_MS);
    await until(() => back.text.includes("PID="));
    await until(() => /HEARD=\d/.test(back.text));
    expect(back.text).toContain("HEARD=42 31 97");
  });

  it("a window that is closed while it waits ends nothing when the first tab answers", async () => {
    const { lost: holder, back: second, pid } = await comesBack();
    type(second, "echo WRONG=$((40+2))\r");
    closeWindow(second);
    await until(() => second.code !== null);
    holder.ws.pong();
    await pause(50);
    type(holder, "echo HEARD=$((40+2))\r");
    await until(() => holder.text.includes("HEARD=42"));
    expect(holder.text).not.toContain("WRONG=42");
    expect(alive(pid)).toBe(true);
  });

  it("a tab that sends what can't be read while it waits is ended, and the first tab keeps the shell", async () => {
    const { lost: holder, back: waiting } = await comesBack();
    // Text that isn't UTF-8, which RFC 6455 answers with 1007.
    waiting.ws.send(Buffer.from([0xff]), { binary: false });
    await until(() => waiting.code !== null);
    expect(waiting.code).toBe(1007);

    holder.ws.pong();
    await pause(50);
    type(holder, "echo HEARD=$((40+2))\r");
    await until(() => holder.text.includes("HEARD=42"));
    expect(holder.code).toBeNull();
  });

  it("nothing counts that a page sent while it waited, when its sign-in ended meanwhile", async () => {
    const { back, pid } = await comesBack(PHONE);
    const closed = await tab(PHONE);
    closeWindow(closed);
    await until(() => closed.code !== null);
    type(back, "echo WRONG=$((40+2))\r");
    back.ws.send(JSON.stringify({ type: "close" }));
    await pause(50);
    signedIn.delete(PHONE);
    jest.advanceTimersByTime(RESUME_PROBE_MS);
    await until(() => back.code !== null);
    expect(back.code).toBe(CLOSE_REVOKED);

    const next = await tab();
    type(next, "echo HEARD=$((40+2))\r");
    await until(() => next.text.includes("HEARD=42"));
    expect(await pidOf(next)).toBe(pid);
    expect(next.text).not.toContain("WRONG=42");
  });

  /** A page has a connection again, and says that the window of `token` was closed without one. */
  const closedOffline = async (cookie = LAPTOP, token = "token-for-window-1") => {
    const { port } = app.getHttpServer().address() as AddressInfo;
    const at = `http://127.0.0.1:${port}/pty/shells/desktop-of-one-tab/${token}`;
    return (await fetch(at, { method: "DELETE", headers: { cookie } })).status;
  };

  it("a shell that no socket shows ends when its page says later that the window was closed", async () => {
    const away = await tab();
    const pid = await pidOf(away);
    away.ws.close();
    await until(() => away.code !== null);
    await pause(50);
    expect(alive(pid)).toBe(true);
    expect(await closedOffline()).toBe(204);
    await until(() => !alive(pid));
    expect(await closedOffline()).toBe(204);
    expect(await closedOffline(LAPTOP, "token-nobody-has")).toBe(204);
  });

  it("a shell whose socket no longer answers ends after the ping, and not before", async () => {
    const lost = await tab();
    const pid = await pidOf(lost);
    holdClocks();
    const said = closedOffline();
    await until(() => lost.pings === 1);
    await pause(50);
    expect(alive(pid)).toBe(true);
    jest.advanceTimersByTime(RESUME_PROBE_MS);
    expect(await said).toBe(204);
    await until(() => !alive(pid));
  });

  it("a tab that answers keeps the shell whose window another page has closed", async () => {
    const holder = await tab();
    const pid = await pidOf(holder);
    holdClocks();
    const said = closedOffline();
    await until(() => holder.pings === 1);
    holder.ws.pong();
    expect(await said).toBe(204);
    jest.advanceTimersByTime(RESUME_PROBE_MS);
    type(holder, "echo HEARD=$((40+2))\r");
    await until(() => holder.text.includes("HEARD=42"));
    expect([holder.code, alive(pid)]).toEqual([null, true]);
  });

  it("a tab that waits for the shell already gets it before a page that says its window was closed", async () => {
    const { back, pid } = await comesBack();
    const said = closedOffline();
    await pause(100);
    jest.advanceTimersByTime(RESUME_PROBE_MS);
    expect(await said).toBe(204);
    type(back, "echo HEARD=$((40+2))\r");
    await until(() => back.text.includes("HEARD=42"));
    expect([back.code, alive(pid)]).toEqual([null, true]);
  });

  it("a page whose sign-in ends while the ping is on its way ends nothing, and is told so", async () => {
    const lost = await tab();
    const pid = await pidOf(lost);
    holdClocks();
    const said = closedOffline(PHONE);
    await until(() => lost.pings === 1);
    signedIn.delete(PHONE);
    jest.advanceTimersByTime(RESUME_PROBE_MS);
    expect(await said).toBe(401);
    await pause(100);
    expect(alive(pid)).toBe(true);
  });
});
