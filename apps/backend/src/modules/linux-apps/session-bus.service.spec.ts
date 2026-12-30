import { spawnSync } from "child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "fs";
import { tmpdir } from "os";
import { join } from "path";
import type { ConfigService } from "@nestjs/config";
import type { Env } from "../../config/env.schema";
import type { LocalIdentityService } from "../auth/ws-auth";
import { DesktopSessions, type DesktopPart } from "../desktop-sessions/desktop-sessions.service";
import { DbusConnection } from "./dbus/connection";
import { NOTIFICATIONS } from "./dbus/notifications";
import { APPEARANCE_PREF } from "./dbus/settings";
import { sessionBusPath } from "./session-bus.paths";
import { SessionBusService } from "./session-bus.service";
import type { FilesService } from "../files/files.service";
import type { PrefsService } from "../prefs/prefs.service";
import type { SessionApps } from "../wayland/session-apps";
import type { SessionHooks, WaylandGateway } from "../wayland/wayland.gateway";

type Listener = (key: string, value: string | null) => void;

/** The prefs the service reads and hears: one stored value per key, and every listener told of a write. */
class Prefs {
  private readonly values = new Map<string, string>();
  private readonly listeners = new Set<Listener>();
  /** Set for a machine whose database can't be read: every read throws, as the real service's does. */
  unreadable = false;
  get(key: string): string | null {
    if (this.unreadable) throw new TypeError("Cannot read properties of undefined (reading 'prepare')");
    return this.values.get(key) ?? null;
  }
  onChange(listener: Listener): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }
  write(key: string, value: string | null): void {
    if (value === null) this.values.delete(key);
    else this.values.set(key, value);
    for (const listener of this.listeners) listener(key, value);
  }
}

const look = (state: Record<string, unknown>) => JSON.stringify({ state, version: 3 });

describe("SessionBusService and the icon theme Linux apps read", () => {
  const kept = {
    HOME: process.env.HOME,
    XDG_CONFIG_HOME: process.env.XDG_CONFIG_HOME,
    NIX: process.env.NIX_STATE_HOME,
  };
  let home: string;
  let prefs: Prefs;
  let service: SessionBusService;

  /** The three files as the home holds them: GLib's keyfile, then GTK 3's and GTK 4's settings. */
  const written = () =>
    ["glib-2.0/settings/keyfile", "gtk-3.0/settings.ini", "gtk-4.0/settings.ini"].map((file) =>
      readFileSync(join(home, ".config", file), "utf8"),
    );
  /** The same three files, made from nothing: GTK 3's two name one theme and GTK 4's names its own. */
  const naming = (gtk3: string, gtk4 = gtk3) => [
    `[org/gnome/desktop/interface]\nicon-theme='${gtk3}'\n\n[org/gnome/desktop/wm/preferences]\nbutton-layout='menu:minimize,maximize,close'\n`,
    `[Settings]\ngtk-icon-theme-name=${gtk3}\n`,
    `[Settings]\ngtk-icon-theme-name=${gtk4}\n`,
  ];

  beforeEach(() => {
    home = mkdtempSync(join(tmpdir(), "session-bus-icons-"));
    process.env.HOME = home;
    delete process.env.XDG_CONFIG_HOME;
    process.env.NIX_STATE_HOME = join(home, "nix-state");
    prefs = new Prefs();
    service = new SessionBusService(
      { addSessionHooks: () => undefined } as unknown as WaylandGateway,
      {} as SessionApps,
      prefs as unknown as PrefsService,
      {} as FilesService,
    );
  });
  afterEach(() => {
    const put = (name: string, value: string | undefined) => {
      if (value === undefined) delete process.env[name];
      else process.env[name] = value;
    };
    put("HOME", kept.HOME);
    put("XDG_CONFIG_HOME", kept.XDG_CONFIG_HOME);
    put("NIX_STATE_HOME", kept.NIX);
    rmSync(home, { recursive: true, force: true });
  });

  it("writes the saved look's theme once, at start", () => {
    prefs.write(APPEARANCE_PREF, look({ theme: "classic", mode: "dark", icons: "imbatranimos" }));
    expect(existsSync(join(home, ".config"))).toBe(false);
    service.onModuleInit();
    expect(written()).toEqual(naming("ImbatranimOS-Classic", "ImbatranimOS-Classic-Dark"));
  });

  it("writes our light Apricot theme at start for a desktop that has saved no look yet", () => {
    service.onModuleInit();
    expect(written()).toEqual(naming("ImbatranimOS-Apricot-Light"));
  });

  it("follows a change of mode, of look and of icon choice, and a reset; GTK 3 keeps the light variant", () => {
    prefs.write(APPEARANCE_PREF, look({ theme: "apricot", mode: "light", icons: "imbatranimos" }));
    service.onModuleInit();
    prefs.write(APPEARANCE_PREF, look({ theme: "apricot", mode: "dark", icons: "imbatranimos" }));
    expect(written()).toEqual(naming("ImbatranimOS-Apricot-Light", "ImbatranimOS-Apricot-Dark"));
    prefs.write(APPEARANCE_PREF, look({ theme: "classic", mode: "dark", icons: "imbatranimos" }));
    expect(written()).toEqual(naming("ImbatranimOS-Classic", "ImbatranimOS-Classic-Dark"));
    prefs.write(APPEARANCE_PREF, look({ theme: "classic", mode: "dark", icons: "fluent" }));
    expect(written()).toEqual(naming("Fluent-light", "Fluent-dark"));
    prefs.write(APPEARANCE_PREF, null);
    expect(written()).toEqual(naming("ImbatranimOS-Apricot-Light"));
  });

  it("starts on a machine whose database can't be read, and leaves the files as they are", () => {
    mkdirSync(join(home, ".config", "gtk-4.0"), { recursive: true });
    writeFileSync(join(home, ".config", "gtk-4.0", "settings.ini"), "[Settings]\ngtk-icon-theme-name=Fluent-dark\n");
    prefs.unreadable = true;
    service.onModuleInit();
    expect(readFileSync(join(home, ".config", "gtk-4.0", "settings.ini"), "utf8")).toBe(
      "[Settings]\ngtk-icon-theme-name=Fluent-dark\n",
    );
    expect(existsSync(join(home, ".config", "glib-2.0"))).toBe(false);
    prefs.unreadable = false;
    prefs.write(APPEARANCE_PREF, look({ theme: "apricot", mode: "light", icons: "whitesur" }));
    expect(written()).toEqual(naming("WhiteSur-light"));
  });

  it("writes nothing when another dotfile changes", () => {
    service.onModuleInit();
    rmSync(join(home, ".config"), { recursive: true });
    prefs.write("imbatranimos:desktop", look({ theme: "classic", mode: "dark", icons: "fluent" }));
    expect(existsSync(join(home, ".config"))).toBe(false);
  });

  it("writes nothing outside the container, where there are no Linux apps", () => {
    delete process.env.NIX_STATE_HOME;
    service.onModuleInit();
    prefs.write(APPEARANCE_PREF, look({ theme: "classic", mode: "dark", icons: "fluent" }));
    expect(existsSync(join(home, ".config"))).toBe(false);
  });

  it("goes on after a home it could not write to, and writes at the next change", () => {
    writeFileSync(join(home, ".config"), "in the way");
    service.onModuleInit();
    rmSync(join(home, ".config"));
    prefs.write(APPEARANCE_PREF, look({ theme: "apricot", mode: "dark", icons: "fluent" }));
    expect(written()).toEqual(naming("Fluent-light", "Fluent-dark"));
  });
});

const withBus = spawnSync("sh", ["-c", "command -v dbus-daemon"]).status === 0 ? describe : describe.skip;

withBus("a Linux app's notification while no tab shows its desktop", () => {
  const ID = "desktop-of-one-tab";
  const kept = { XDG_RUNTIME_DIR: process.env.XDG_RUNTIME_DIR, FILES_ROOT: process.env.FILES_ROOT };
  let runtimeDir: string;
  let hooks: SessionHooks;
  let service: SessionBusService;
  let desktops: DesktopSessions;
  let tabOpen: boolean;
  let took: { type: string; items?: object[] }[];
  const pids: number[] = [];
  const part: DesktopPart = { kind: "windows", end: () => undefined };

  beforeEach(() => {
    runtimeDir = mkdtempSync(join(tmpdir(), "imb-kept-"));
    process.env.XDG_RUNTIME_DIR = runtimeDir;
    process.env.FILES_ROOT = join(runtimeDir, "home");
    tabOpen = true;
    took = [];
    service = new SessionBusService(
      {
        addSessionHooks: (h: SessionHooks) => (hooks = h),
        sendToTab: (_: string, m: { type: string }) => tabOpen && took.push(m) > 0,
        hasSession: () => tabOpen,
      } as unknown as WaylandGateway,
      { record: (_: string, pid: number) => pids.push(pid), exited: () => undefined } as unknown as SessionApps,
      new Prefs() as unknown as PrefsService,
      {} as FilesService,
    );
    desktops = new DesktopSessions(
      { get: () => 24 } as unknown as ConfigService<Env, true>,
      { onSignInsEnded: () => undefined } as unknown as LocalIdentityService,
    );
    desktops.onModuleInit();
    service.onModuleInit();
    service.kept.follow(desktops);
    desktops.shown(ID, part);
    desktops.holdsWindows(ID, part, "page-one");
    hooks.started?.(ID);
  });
  afterEach(() => {
    desktops.gone(ID, part);
    desktops.end(ID);
    for (const pid of pids.splice(0)) process.kill(pid);
    for (const [name, value] of Object.entries(kept)) {
      if (value === undefined) delete process.env[name];
      else process.env[name] = value;
    }
    rmSync(runtimeDir, { recursive: true, force: true });
  });

  /** An app on the desktop's bus, once the notification service is there. */
  async function app(): Promise<{ call: (member: string, signature: string, body: unknown[]) => Promise<unknown> }> {
    for (let i = 0; i < 250; i++) {
      try {
        const bus = await DbusConnection.open(sessionBusPath(runtimeDir, ID), process.getuid?.() ?? 0);
        const to = { destination: NOTIFICATIONS.name, path: NOTIFICATIONS.path, interface: NOTIFICATIONS.interface };
        const call = async (member: string, signature: string, body: unknown[]) =>
          (await bus.call({ ...to, member, signature, body })).body[0];
        await call("GetCapabilities", "", []);
        return { call };
      } catch {
        await new Promise((resolve) => setTimeout(resolve, 20));
      }
    }
    throw new Error("the notification service never came to the bus");
  }
  const notify = (summary: string, replaces = 0): [string, string, unknown[]] => [
    "Notify",
    "susssasa{sv}i",
    ["sh", replaces, "", summary, "", ["default", "Open"], [], 0],
  ];

  it("waits for the next page, replaced and closed by its app meanwhile, and is told of a click", async () => {
    const { call } = await app();
    desktops.left(ID, part);
    tabOpen = false;
    const first = await call(...notify("10%"));
    const second = await call(...notify("closed again"));
    expect(await call(...notify("done", first as number))).toBe(first);
    await call("CloseNotification", "u", [second]);
    expect(took).toEqual([]);

    tabOpen = true;
    desktops.shown(ID, part);
    desktops.holdsWindows(ID, part, "page-two");
    expect(hooks.tabMessage?.(ID, { type: "notifications_ready" })).toBe(true);
    expect(took.map((m) => m.type)).toEqual(["kept_notifications"]);
    expect(took[0].items).toEqual([
      expect.objectContaining({ type: "notification", id: first, app: "sh", summary: "done", hasDefault: true }),
    ]);
    // The bus still has it open: a click in the bell reaches the app, and then its id is free.
    expect(hooks.tabMessage?.(ID, { type: "notification_action", id: first, key: "default" })).toBe(true);
    expect(await call(...notify("new", first as number))).not.toBe(first);
  });

  /** A page that takes kept notifications shows two, confirms them, and loses its connection. */
  async function twoInTheBell() {
    const { call } = await app();
    expect(hooks.tabMessage?.(ID, { type: "notifications_ready" })).toBe(true);
    const first = (await call(...notify("first"))) as number;
    const second = (await call(...notify("second"))) as number;
    const numbers = (took as unknown as { number: number }[]).map((m) => m.number);
    hooks.tabMessage?.(ID, { type: "notifications_taken", numbers });
    desktops.left(ID, part);
    tabOpen = false;
    took = [];
    return { call, first, second };
  }
  function back(shown: unknown): void {
    tabOpen = true;
    desktops.shown(ID, part);
    desktops.holdsWindows(ID, part, "page-one");
    expect(hooks.tabMessage?.(ID, { type: "notifications_ready", shown })).toBe(true);
  }

  it("tells the next connection to close what its app took back, before what waited", async () => {
    const { call, first, second } = await twoInTheBell();
    await call("CloseNotification", "u", [first]);
    const third = await call(...notify("third"));
    back([first, second]);
    expect(took.map((m) => m.type)).toEqual(["notification_close", "kept_notifications"]);
    expect(took[0]).toEqual({ type: "notification_close", id: first });
    expect(took[1].items).toEqual([expect.objectContaining({ id: third, summary: "third" })]);
  });

  it("closes nothing for one that its app replaced meanwhile", async () => {
    const { call, first, second } = await twoInTheBell();
    await call(...notify("first, again", first));
    back([first, second]);
    expect(took.map((m) => m.type)).toEqual(["kept_notifications"]);
    expect(took[0].items).toEqual([expect.objectContaining({ id: first, summary: "first, again" })]);
  });

  it("answers the ids a bus can give, up to 100 of them, and takes anything else without an error", async () => {
    const { call, first, second } = await twoInTheBell();
    await call("CloseNotification", "u", [first]);
    back(["7", -1, 0, 1.5, 2 ** 32, null, first, second]);
    expect(took).toEqual([{ type: "notification_close", id: first }]);
    for (const none of [undefined, null, "12", 12, { length: 2 }]) {
      took = [];
      back(none);
      expect(took).toEqual([]);
    }
    back(Array.from({ length: 100_000 }, (_, i) => 1000 + i));
    expect(took).toHaveLength(100);
    expect(took.at(-1)).toEqual({ type: "notification_close", id: 1099 });
  });

  it("answers nothing for a desktop without a bus, which can't know what was taken back", () => {
    expect(hooks.tabMessage?.("a-desktop-with-no-bus", { type: "notifications_ready", shown: [1] })).toBe(true);
    expect(took).toEqual([]);
  });
});
