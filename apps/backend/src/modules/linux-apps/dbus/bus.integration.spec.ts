import type { INestApplication } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { Test } from "@nestjs/testing";
import { execFile, spawn, spawnSync, type ChildProcess } from "node:child_process";
import { once } from "node:events";
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { rm } from "node:fs/promises";
import type { AddressInfo, Server } from "node:net";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { promisify } from "node:util";
import { WebSocket } from "ws";
import { BUS, DbusConnection } from "./connection";
import { CLOSED_BY_CALL, NOTIFICATIONS, NotificationsServer, type ShownNotification } from "./notifications";
import { FILE_CHOOSER } from "./file-chooser";
import { APPEARANCE, GTK_INTERFACE, SETTINGS, SettingsServer } from "./settings";
import { SessionBusService } from "../session-bus.service";
import { sessionBusPath } from "../session-bus.paths";
import { UpgradeRoutes } from "../../../upgrade-routes";
import { LocalIdentityService } from "../../auth/ws-auth";
import { DesktopSessions } from "../../desktop-sessions/desktop-sessions.service";
import { FilesService } from "../../files/files.service";
import { PrefsService } from "../../prefs/prefs.service";
import { PtyGateway } from "../../pty/pty.gateway";
import { SessionApps } from "../../wayland/session-apps";
import { WaylandGateway, type SessionHooks } from "../../wayland/wayland.gateway";
import { WaylandHostService } from "../../wayland/wayland-host.service";
import { Variant, type Message } from "./wire";

const has = (cmd: string) => spawnSync("sh", ["-c", `command -v ${cmd}`]).status === 0;
const withBus = has("dbus-daemon") && has("gdbus") ? describe : describe.skip;
const run = promisify(execFile);

function hear(listener: DbusConnection): Message[] {
  const signals: Message[] = [];
  listener.onSignal((m) => {
    if (m.member !== "NameAcquired") signals.push(m);
  });
  return signals;
}

withBus("the notification service on a real session bus", () => {
  let dir: string;
  let path: string;
  let daemon: ChildProcess;

  beforeAll(async () => {
    dir = mkdtempSync(join(tmpdir(), "imb-bus-"));
    path = join(dir, "bus");
    daemon = spawn(
      "dbus-daemon",
      ["--session", `--address=unix:path=${path}`, "--nofork", "--nopidfile", "--print-address=1"],
      { stdio: ["ignore", "pipe", "ignore"] },
    );
    await once(daemon.stdout!, "data");
  });

  afterAll(async () => {
    daemon.kill();
    await rm(dir, { recursive: true, force: true });
  });

  it("answers GLib's calls, and tells listeners when one closes", async () => {
    const shown: ShownNotification[] = [];
    const closed: number[] = [];
    const bus = await DbusConnection.open(path, process.getuid!());
    const server = new NotificationsServer(
      (m) => bus.signal(m),
      { show: (n) => shown.push(n), close: (id) => closed.push(id) },
      "test",
    );
    bus.onMethodCall((call) => server.handle(call));
    const owned = await bus.call({
      destination: BUS.name,
      path: BUS.path,
      interface: BUS.interface,
      member: "RequestName",
      signature: "su",
      body: [NOTIFICATIONS.name, 4],
    });
    expect(owned.body).toEqual([1]);

    const listener = await DbusConnection.open(path, process.getuid!());
    const signals = hear(listener);
    await listener.call({
      destination: BUS.name,
      path: BUS.path,
      interface: BUS.interface,
      member: "AddMatch",
      signature: "s",
      body: ["type='signal',interface='org.freedesktop.Notifications'"],
    });

    const env = {
      ...process.env,
      DBUS_SESSION_BUS_ADDRESS: `unix:path=${path}`,
    };
    const gdbus = (method: string, ...args: string[]) =>
      run(
        "gdbus",
        [
          "call",
          "--session",
          "--dest",
          NOTIFICATIONS.name,
          "--object-path",
          NOTIFICATIONS.path,
          "--method",
          `${NOTIFICATIONS.interface}.${method}`,
          ...args,
        ],
        { env },
      ).then((r) => r.stdout.trim());

    expect(await gdbus("GetServerInformation")).toBe("('ImbatranimOS', 'imbatranim', 'test', '1.2')");
    expect(await gdbus("GetCapabilities")).toBe("(['actions', 'body'],)");
    expect(
      await gdbus(
        "Notify",
        "Firefox",
        "0",
        "firefox",
        "Hi ș",
        "from GLib",
        "[]",
        "{'urgency': <byte 1>, 'desktop-entry': <'firefox'>, 'image-data': <(1, 1, 4, true, 8, 4, [byte 1, 2, 3, 4])>}",
        "5000",
      ),
    ).toBe("(uint32 1,)");
    expect(shown).toEqual([
      {
        id: 1,
        app: "Firefox",
        summary: "Hi ș",
        body: "from GLib",
        hasDefault: false,
      },
    ]);

    expect(await gdbus("CloseNotification", "1")).toBe("()");
    expect(closed).toEqual([1]);
    for (let i = 0; i < 50 && signals.length === 0; i++) {
      await new Promise((r) => setTimeout(r, 20));
    }
    expect(signals.map((m) => [m.member, ...m.body])).toEqual([["NotificationClosed", 1, CLOSED_BY_CALL]]);

    signals.length = 0;
    expect(await gdbus("Notify", "Firefox", "0", "", "Click", "", "['default', 'Open']", "{}", "0")).toBe(
      "(uint32 2,)",
    );
    expect(shown[1].hasDefault).toBe(true);
    server.actionByUser(2, "default");
    for (let i = 0; i < 50 && signals.length < 2; i++) {
      await new Promise((r) => setTimeout(r, 20));
    }
    expect(signals.map((m) => [m.member, ...m.body])).toEqual([
      ["ActionInvoked", 2, "default"],
      ["NotificationClosed", 2, 2],
    ]);

    await expect(gdbus("Frobnicate")).rejects.toThrow(/UnknownMethod/);
    bus.close();
    listener.close();
  });

  it("answers GLib's Settings reads, and signals a change", async () => {
    const bus = await DbusConnection.open(path, process.getuid!());
    const server = new SettingsServer((m) => bus.signal(m), null, join(dir, "config"));
    bus.onMethodCall((call) => server.handle(call));
    const owned = await bus.call({
      destination: BUS.name,
      path: BUS.path,
      interface: BUS.interface,
      member: "RequestName",
      signature: "su",
      body: [SETTINGS.name, 4],
    });
    expect(owned.body).toEqual([1]);

    const listener = await DbusConnection.open(path, process.getuid!());
    const signals = hear(listener);
    await listener.call({
      destination: BUS.name,
      path: BUS.path,
      interface: BUS.interface,
      member: "AddMatch",
      signature: "s",
      body: ["type='signal',interface='org.freedesktop.portal.Settings'"],
    });

    const env = {
      ...process.env,
      DBUS_SESSION_BUS_ADDRESS: `unix:path=${path}`,
    };
    const gdbus = (method: string, ...args: string[]) =>
      run(
        "gdbus",
        [
          "call",
          "--session",
          "--dest",
          SETTINGS.name,
          "--object-path",
          SETTINGS.path,
          "--method",
          `${SETTINGS.interface}.${method}`,
          ...args,
        ],
        { env },
      ).then((r) => r.stdout.trim());

    expect(await gdbus("ReadOne", APPEARANCE, "color-scheme")).toBe("(<uint32 2>,)");
    expect(await gdbus("ReadOne", APPEARANCE, "accent-color")).toMatch(/^\(<\(0\.62\d*, 0\.29\d*, 0\.13\d*\)>,\)$/);
    expect(await gdbus("Read", APPEARANCE, "contrast")).toBe("(<<uint32 0>>,)");
    expect(await gdbus("ReadAll", "[]")).toContain("'color-scheme': <uint32 2>");
    expect(await gdbus("ReadOne", GTK_INTERFACE, "icon-theme")).toBe("(<'ImbatranimOS-Apricot-Light'>,)");
    expect(await gdbus("ReadAll", "['org.gnome.desktop.wm.*']")).toContain(
      "'button-layout': <'menu:minimize,maximize,close'>",
    );
    expect(await gdbus("ReadAll", "['org.kde.*']")).toBe("(@a{sa{sv}} {},)");

    server.update(
      JSON.stringify({
        state: { theme: "apricot", mode: "dark", accents: {} },
      }),
    );
    for (let i = 0; i < 50 && signals.length < 3; i++) {
      await new Promise((r) => setTimeout(r, 20));
    }
    expect(signals.map((m) => [m.member, m.body[0], m.body[1]])).toEqual([
      ["SettingChanged", APPEARANCE, "color-scheme"],
      ["SettingChanged", APPEARANCE, "accent-color"],
      ["SettingChanged", GTK_INTERFACE, "icon-theme"],
    ]);
    bus.close();
    listener.close();
  });
});

withBus("the bus the backend starts for a desktop session", () => {
  let runtimeDir: string;
  /** What the backend hears of the session and its tab, and what it sent there. */
  let hooks: SessionHooks;
  let sent: { type: string; id: number; ask: { title: string } | null }[];
  const kept = process.env;
  const pids: number[] = [];

  beforeEach(() => {
    runtimeDir = mkdtempSync(join(tmpdir(), "imb-run-"));
    process.env = {
      ...kept,
      XDG_RUNTIME_DIR: runtimeDir,
      XDG_CONFIG_HOME: join(runtimeDir, "config"),
      FILES_ROOT: join(runtimeDir, "home"),
    };
  });
  // The daemons take their sockets away as they end. `rmSync` stops at a file that goes under it and says nothing.
  afterEach(async () => {
    for (const pid of pids.splice(0)) process.kill(pid);
    process.env = kept;
    await rm(runtimeDir, { recursive: true, force: true });
  });

  const ask = (address: string, method: string) =>
    run("gdbus", [
      ...["call", "--address", address, "--dest", BUS.name, "--object-path", BUS.path],
      ...["--method", `${BUS.interface}.${method}`],
    ]).then((r) => r.stdout);

  /** Start the session's bus as the backend does, and answer its address once the portal is on it. */
  async function started(): Promise<string> {
    const here: typeof sent = (sent = []);
    const service = new SessionBusService(
      {
        addSessionHooks: (h: SessionHooks) => (hooks = h),
        sendToTab: (_: string, m: (typeof sent)[number]) => here.push(m),
        hasSession: () => true,
      } as unknown as WaylandGateway,
      { record: (_: string, pid: number) => pids.push(pid), exited: () => undefined } as unknown as SessionApps,
      { get: () => null, onChange: () => undefined } as unknown as PrefsService,
      new FilesService(),
    );
    service.onModuleInit();
    hooks.started?.("one");
    const address = `unix:path=${sessionBusPath(runtimeDir, "one")}`;
    for (let i = 0; i < 100; i++) {
      const names = await ask(address, "ListNames").catch(() => "");
      if (names.includes(SETTINGS.name)) return address;
      await new Promise((r) => setTimeout(r, 20));
    }
    throw new Error("the portal never came to the bus");
  }

  it("lists the portal as a service it can start, or GTK 4 would not ask it", async () => {
    expect(await ask(await started(), "ListActivatableNames")).toContain(SETTINGS.name);
  });

  it("gives an app that asks before the portal is there an error, and no wait", async () => {
    await started();
    const early = `unix:path=${join(runtimeDir, "early")}`;
    const daemon = spawn(
      "dbus-daemon",
      ["--session", `--address=${early}`, "--nofork", "--nopidfile", "--print-address=1"],
      { stdio: ["ignore", "pipe", "ignore"], env: process.env },
    );
    pids.push(daemon.pid!);
    await once(daemon.stdout, "data");
    const asked = run("gdbus", [
      ...["call", "--address", early, "--dest", SETTINGS.name, "--object-path", SETTINGS.path],
      ...["--method", `${SETTINGS.interface}.ReadAll`, "[]"],
    ]);
    await expect(asked).rejects.toThrow(/Spawn/);
  });

  describe("and the file dialogs on it", () => {
    const REQUESTS = `${SETTINGS.path}/request`;
    const until = async (done: () => boolean) => {
      for (let i = 0; i < 150 && !done(); i++) await new Promise((r) => setTimeout(r, 20));
      expect(done()).toBe(true);
    };

    /** An app on the bus. It asks for no signal, as GTK doesn't: an answer reaches it only when it is sent to it. */
    async function app(address: string) {
      const bus = await DbusConnection.open(address.replace("unix:path=", ""), process.getuid!());
      const heard = hear(bus);
      const to = { destination: SETTINGS.name, path: SETTINGS.path };
      return {
        bus,
        heard: () => heard.map((m) => [m.path, m.member, m.body[0], (m.body[1] as [string, Variant][])[0][1].value]),
        name: bus.uniqueName.slice(1).replace(".", "_"),
        ask: async (title: string, token: string) => {
          const options = [
            ["handle_token", new Variant("s", token)],
            ["multiple", new Variant("b", true)],
          ];
          const reply = await bus.call({
            ...to,
            interface: FILE_CHOOSER,
            member: "OpenFile",
            signature: "ssa{sv}",
            body: ["", title, options],
          });
          return reply.body[0] as string;
        },
      };
    }

    it("shows an app's request in the tab, and gives that app alone the files", async () => {
      const address = await started();
      const firefox = await app(address);
      const other = await app(address);
      await other.bus.call({
        destination: BUS.name,
        path: BUS.path,
        interface: BUS.interface,
        member: "AddMatch",
        signature: "s",
        body: ["type='signal',interface='org.freedesktop.portal.Request'"],
      });
      mkdirSync(join(runtimeDir, "home"));
      writeFileSync(join(runtimeDir, "home", "a b.jpg"), "");
      const handle = await firefox.ask("File Upload", "t1");
      expect(handle).toBe(`${REQUESTS}/${firefox.name}/t1`);
      await until(() => sent.length === 1);
      expect(sent[0]).toMatchObject({
        type: "file_dialog",
        ask: { mode: "open", title: "File Upload", multiple: true },
      });
      const answer = { type: "file_dialog_answer", id: sent[0].id, choices: [{ root: "home", path: "a b.jpg" }] };
      expect(hooks.tabMessage?.("one", answer)).toBe(true);
      hooks.tabMessage?.("one", answer);
      await until(() => firefox.heard().length > 0);
      await other.ask("After it", "t1");
      expect(firefox.heard()).toEqual([[handle, "Response", 0, [`file://${runtimeDir}/home/a%20b.jpg`]]]);
      expect(other.heard()).toEqual([]);
      firefox.bus.close();
      other.bus.close();
    });

    it("says cancelled to a second request and when the tab leaves, and nothing to an app that closes its own", async () => {
      const editor = await app(await started());
      const first = await editor.ask("First", "a");
      const second = await editor.ask("Second", "b");
      await until(() => editor.heard().length === 1);
      expect(editor.heard()).toEqual([[second, "Response", 1, []]]);
      expect(sent.map((m) => m.ask?.title)).toEqual(["First"]);
      const close = { destination: SETTINGS.name, interface: "org.freedesktop.portal.Request", member: "Close" };
      await editor.bus.call({ ...close, path: first });
      expect(sent.at(-1)).toEqual({ type: "file_dialog", id: sent[0].id, ask: null });
      const third = await editor.ask("Third", "c");
      await until(() => sent.length === 3);
      hooks.tabLeft?.("one");
      await until(() => editor.heard().length === 2);
      expect(editor.heard()[1]).toEqual([third, "Response", 1, []]);
      editor.bus.close();
    });

    it("takes the dialog away when its app is gone, and says to GTK 4 that it is there", async () => {
      const address = await started();
      const gdbus = (...args: string[]) =>
        run("gdbus", [
          ...["call", "--address", address, "--dest", SETTINGS.name, "--object-path", SETTINGS.path, "--method"],
          ...args,
        ]).then((r) => r.stdout.trim());
      expect(await gdbus("org.freedesktop.DBus.Properties.Get", FILE_CHOOSER, "version")).toBe("(<uint32 4>,)");
      expect(await gdbus(`${FILE_CHOOSER}.SaveFile`, "", "Save it", "{'current_name': <'a.txt'>}")).toMatch(
        /^\(objectpath '\/org\/freedesktop\/portal\/desktop\/request\/1_\d+\/imbatranim1',\)$/,
      );
      await until(() => sent.length > 0 && sent.at(-1)!.ask === null);
    });
  });
});

withBus("the bus of a desktop whose Wayland host is missing", () => {
  const COOKIE = "imb_session=good";
  let app: INestApplication<Server>;
  let runtimeDir: string;
  const kept = process.env;
  const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

  /** The daemons that listen under this test's folder. */
  const buses = () =>
    readdirSync("/proc").filter((pid) => {
      if (!/^\d+$/.test(pid)) return false;
      try {
        const command = readFileSync(`/proc/${pid}/cmdline`, "utf8");
        return command.startsWith("dbus-daemon") && command.includes(runtimeDir);
      } catch {
        return false;
      }
    });

  beforeEach(async () => {
    runtimeDir = mkdtempSync(join(tmpdir(), "imb-hostless-"));
    process.env = { ...kept, XDG_RUNTIME_DIR: runtimeDir, FILES_ROOT: join(runtimeDir, "home") };
    const settings: Record<string, unknown> = {
      FRONTEND_URL: "http://localhost:5173",
      DESKTOP_KEEP_HOURS: 24,
      WAYLAND_HOST_BIN: join(runtimeDir, "no-such-host"),
      WAYLAND_HOST_ENCODING: "webp",
    };
    const moduleRef = await Test.createTestingModule({
      providers: [
        ...[SessionBusService, WaylandGateway, WaylandHostService, SessionApps, DesktopSessions],
        ...[FilesService, UpgradeRoutes, PtyGateway],
        { provide: PrefsService, useValue: { get: () => null, onChange: () => undefined } },
        {
          provide: LocalIdentityService,
          useValue: {
            onSignInsEnded: () => undefined,
            authenticate: (cookie: string | undefined) =>
              cookie === COOKIE
                ? Promise.resolve({ subject: "s", username: "owner", sid: "sid" })
                : Promise.reject(new Error("no session")),
          },
        },
        { provide: ConfigService, useValue: { get: (key: string) => settings[key] } },
      ],
    }).compile();
    app = moduleRef.createNestApplication({ logger: false });
    moduleRef.get(WaylandGateway).killAfterMs = 50;
    await app.listen(0);
  });
  afterEach(async () => {
    await app.close();
    for (const pid of buses()) process.kill(Number(pid), "SIGKILL");
    process.env = kept;
    await rm(runtimeDir, { recursive: true, force: true });
  });

  /** A tab asks for its desktop's windows, and is told that there is no host. */
  async function refused(session: string): Promise<number> {
    const { port } = app.getHttpServer().address() as AddressInfo;
    const url = `ws://127.0.0.1:${port}/api/wayland?session=${session}&width=800&height=600`;
    const ws = new WebSocket(url, { headers: { cookie: COOKIE } });
    const [code] = (await once(ws, "close")) as [number];
    return code;
  }

  it("ends with its session, each time a tab tries again", async () => {
    for (const session of ["desktop-one-aaaaaa", "desktop-one-aaaaaa", "desktop-two-aaaaaa"]) {
      expect(await refused(session)).toBe(4503);
      // The bus had started: its folder is made right before.
      expect(existsSync(dirname(sessionBusPath(runtimeDir, session)))).toBe(true);
      await sleep(200);
    }
    for (let i = 0; i < 100 && buses().length > 0; i++) await sleep(20);
    expect(buses()).toEqual([]);
  });
});
