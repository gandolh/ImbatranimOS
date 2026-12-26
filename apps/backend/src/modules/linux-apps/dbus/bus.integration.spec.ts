import { execFile, spawn, spawnSync, type ChildProcess } from "node:child_process";
import { once } from "node:events";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { promisify } from "node:util";
import { BUS, DbusConnection } from "./connection";
import { CLOSED_BY_CALL, NOTIFICATIONS, NotificationsServer, type ShownNotification } from "./notifications";
import { APPEARANCE, GTK_INTERFACE, SETTINGS, SettingsServer } from "./settings";
import { SessionBusService } from "../session-bus.service";
import { sessionBusPath } from "../session-bus.paths";
import type { PrefsService } from "../../prefs/prefs.service";
import type { SessionApps } from "../../wayland/session-apps";
import type { WaylandGateway } from "../../wayland/wayland.gateway";
import type { Message } from "./wire";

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

  afterAll(() => {
    daemon.kill();
    rmSync(dir, { recursive: true, force: true });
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
  const kept = process.env;
  const pids: number[] = [];

  beforeEach(() => {
    runtimeDir = mkdtempSync(join(tmpdir(), "imb-run-"));
    process.env = { ...kept, XDG_RUNTIME_DIR: runtimeDir, XDG_CONFIG_HOME: join(runtimeDir, "config") };
  });
  afterEach(() => {
    for (const pid of pids.splice(0)) process.kill(pid);
    process.env = kept;
    rmSync(runtimeDir, { recursive: true, force: true });
  });

  const ask = (address: string, method: string) =>
    run("gdbus", [
      ...["call", "--address", address, "--dest", BUS.name, "--object-path", BUS.path],
      ...["--method", `${BUS.interface}.${method}`],
    ]).then((r) => r.stdout);

  /** Start the session's bus as the backend does, and answer its address once the portal is on it. */
  async function started(): Promise<string> {
    let start: (session: string) => void = () => undefined;
    const service = new SessionBusService(
      { addSessionHooks: (hooks: { started: typeof start }) => (start = hooks.started) } as unknown as WaylandGateway,
      { record: (_: string, pid: number) => pids.push(pid), exited: () => undefined } as unknown as SessionApps,
      { get: () => null, onChange: () => undefined } as unknown as PrefsService,
    );
    service.onModuleInit();
    start("one");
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
});
