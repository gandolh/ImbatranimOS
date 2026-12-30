import { Injectable, Logger, OnModuleInit } from "@nestjs/common";
import { spawn } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { BUS, DbusConnection } from "./dbus/connection";
import { FileChooserServer, type Choice } from "./dbus/file-chooser";
import { extensionsOf } from "./dbus/file-types";
import { NOTIFICATIONS, NotificationsServer } from "./dbus/notifications";
import { SETTINGS, APPEARANCE_PREF, SettingsServer } from "./dbus/settings";
import { FilesService } from "../files/files.service";
import { PrefsService } from "../prefs/prefs.service";
import { SessionApps } from "../wayland/session-apps";
import { WaylandGateway } from "../wayland/wayland.gateway";
import { KeptNotifications } from "./kept-notifications";
import { linuxAppsPaths } from "./linux-apps.paths";
import { sessionBusPath } from "./session-bus.paths";
import { configHome, toolkitIconThemes, writeToolkitSettings } from "./toolkit-icons";

const DO_NOT_QUEUE = 4;
const PRIMARY_OWNER = 1;
const START_TIMEOUT_MS = 5_000;
/** As many as a page's bell holds: more ids than that are not looked at. */
const MAX_SHOWN = 100;

/**
 * Says that the bus can start our Settings portal: GTK 4 asks the portal only
 * then. The backend owns the name itself, so the command runs only for an app
 * that asks too early, and fails: the app gets an error at once and reads its
 * own settings file.
 */
const PORTAL_SERVICE = `[D-BUS Service]\nName=${SETTINGS.name}\nExec=/bin/false\n`;

function isChoice(v: unknown): v is Choice {
  if (typeof v !== "object" || v === null) return false;
  const { root, path } = v as Record<string, unknown>;
  return typeof root === "string" && typeof path === "string";
}

const isU32 = (v: unknown): v is number => typeof v === "number" && Number.isInteger(v) && v > 0 && v <= 0xffffffff;

/**
 * A D-Bus session bus for each desktop session (one tab), and the OS's
 * notification service on it.
 *
 * The bus starts with the session, from the image's `dbus-daemon` (Alpine's,
 * about 0.7 MB). It runs in its own process group, recorded with the
 * session's apps, so it stops when the session ends. It stays awake while the
 * apps are frozen, since a Terminal's jobs aren't. Every app the session
 * starts, from Start or a Terminal, gets its address (`terminalEnv`): Firefox
 * keeps one instance and opens New Window in it, and apps can notify. Nothing
 * is shared between sessions, and there is no system bus.
 *
 * The desktop's look reaches Linux apps from here: the mode and the accent
 * through each session's Settings portal, and the icon theme's name through
 * the toolkits' own files in the home (`toolkit-icons.ts`), written at start
 * and at every change of the look, the mode or the icon choice. A GTK 4 app
 * asks the portal for every setting, and hears a change of these while it runs.
 *
 * On the same name an app can ask for a file: the desktop's own dialog opens in
 * the session's tab (`dbus/file-chooser.ts`).
 */
@Injectable()
export class SessionBusService implements OnModuleInit {
  private readonly logger = new Logger(SessionBusService.name);
  private readonly servers = new Map<string, NotificationsServer>();
  private readonly settings = new Map<string, SettingsServer>();
  private readonly choosers = new Map<string, FileChooserServer>();
  /** Takes every notification to its desktop's tab, or keeps it for the next one. The module says whose desktops they are. */
  readonly kept = new KeptNotifications((session, message) => this.gateway.sendToTab(session, message));
  private unavailable = false;

  constructor(
    private readonly gateway: WaylandGateway,
    private readonly apps: SessionApps,
    private readonly prefs: PrefsService,
    private readonly files: FilesService,
  ) {}

  onModuleInit(): void {
    const saved = this.savedLook();
    if (saved !== undefined) this.nameIconTheme(saved);
    this.prefs.onChange((key, value) => {
      if (key !== APPEARANCE_PREF) return;
      this.nameIconTheme(value);
      for (const server of this.settings.values()) server.update(value);
    });
    this.gateway.addSessionHooks({
      started: (session) => void this.start(session),
      tabMessage: (session, m) => {
        // Before the kept list answers, so the bell never shows one that was taken back beside a new one.
        if (m.type === "notifications_ready") this.closeTakenBack(session, m.shown);
        return this.kept.fromTab(session, m) || this.fromTab(session, m);
      },
      tabLeft: (session) => this.choosers.get(session)?.tabLeft(),
    });
  }

  /**
   * The saved appearance, or undefined on a machine whose database can't be
   * read. Such a start stays closed but must still happen, and the files keep
   * the theme they name.
   */
  private savedLook(): string | null | undefined {
    try {
      return this.prefs.get(APPEARANCE_PREF);
    } catch {
      return undefined;
    }
  }

  /** Name the icon theme of a stored appearance where Linux apps' toolkits read it. Only where there are Linux apps. */
  private nameIconTheme(appearance: string | null): void {
    if (!linuxAppsPaths()) return;
    for (const failure of writeToolkitSettings(configHome(), toolkitIconThemes(appearance))) {
      this.logger.warn(`The icon theme's name was not written: ${failure}`);
    }
  }

  private async start(session: string): Promise<void> {
    this.kept.newBus(session);
    const runtimeDir = process.env.XDG_RUNTIME_DIR;
    if (!runtimeDir || this.unavailable) return;
    const path = sessionBusPath(runtimeDir, session);
    try {
      mkdirSync(dirname(path), { recursive: true, mode: 0o700 });
      rmSync(path, { force: true });
    } catch (e) {
      this.logger.warn(`No session bus: ${(e as Error).message}`);
      return;
    }
    try {
      this.listPortal(runtimeDir);
    } catch (e) {
      this.logger.warn(`GTK 4 apps follow a new icon set at their next start only: ${(e as Error).message}`);
    }
    const ready = await this.startDaemon(session, path, runtimeDir);
    if (!ready) return;
    try {
      await this.serveNotifications(session, path);
    } catch (e) {
      this.logger.warn(`Session bus without notifications: ${(e as Error).message}`);
    }
    try {
      await this.servePortal(session, path);
    } catch (e) {
      this.logger.warn(`Session bus without appearance settings and file dialogs: ${(e as Error).message}`);
    }
  }

  /** Put the portal's service file where a bus looks for services that come and go. A bus reads the folder as it starts. */
  private listPortal(runtimeDir: string): void {
    const file = join(runtimeDir, "dbus-1", "services", `${SETTINGS.name}.service`);
    if (existsSync(file) && readFileSync(file, "utf8") === PORTAL_SERVICE) return;
    mkdirSync(dirname(file), { recursive: true, mode: 0o700 });
    writeFileSync(file, PORTAL_SERVICE);
  }

  /** Start the session's `dbus-daemon`, which reads the service files under `runtimeDir`; true once it listens. */
  private startDaemon(session: string, path: string, runtimeDir: string): Promise<boolean> {
    return new Promise((resolve) => {
      const child = spawn(
        "dbus-daemon",
        ["--session", `--address=unix:path=${path}`, "--nofork", "--nopidfile", "--print-address=1"],
        {
          detached: true,
          stdio: ["ignore", "pipe", "ignore"],
          env: { ...process.env, XDG_RUNTIME_DIR: runtimeDir },
        },
      );
      let settled = false;
      const done = (ok: boolean) => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        resolve(ok);
      };
      const timer = setTimeout(() => {
        this.logger.warn("The session bus did not start in time");
        child.kill("SIGTERM");
        done(false);
      }, START_TIMEOUT_MS);
      child.once("error", (e: NodeJS.ErrnoException) => {
        if (e.code === "ENOENT") {
          this.unavailable = true;
          this.logger.warn("No dbus-daemon in this image: no session bus");
        }
        done(false);
      });
      const { pid } = child;
      if (pid !== undefined) {
        // Not at "spawn": without a Wayland host the session ends before Node says it, and would leave the bus behind.
        this.apps.record(session, pid, "bus");
        child.once("exit", () => {
          this.apps.exited(session, pid);
          done(false);
        });
      }
      child.stdout?.once("data", () => done(true));
      child.unref();
    });
  }

  private async serveNotifications(session: string, path: string): Promise<void> {
    const bus = await DbusConnection.open(path, process.getuid?.() ?? 0);
    const server = new NotificationsServer(
      (m) => bus.signal(m),
      {
        show: (n) => this.kept.send(session, { type: "notification", ...n }),
        close: (id) => {
          this.kept.closed(session, id);
          this.gateway.sendToTab(session, { type: "notification_close", id });
        },
      },
      process.env.IMAGE_VERSION ?? "1",
    );
    bus.onMethodCall((call) => server.handle(call));
    bus.onClose(() => {
      if (this.servers.get(session) === server) this.servers.delete(session);
    });
    const reply = await bus.call({
      destination: BUS.name,
      path: BUS.path,
      interface: BUS.interface,
      member: "RequestName",
      signature: "su",
      body: [NOTIFICATIONS.name, DO_NOT_QUEUE],
    });
    if (reply.body[0] !== PRIMARY_OWNER) {
      bus.close();
      throw new Error(`${NOTIFICATIONS.name} is taken`);
    }
    this.servers.set(session, server);
  }

  /** Answer the portal's name: the desktop's mode and accent, and its file dialog. */
  private async servePortal(session: string, path: string): Promise<void> {
    const bus = await DbusConnection.open(path, process.getuid?.() ?? 0);
    const server = new SettingsServer((m) => bus.signal(m), this.prefs.get(APPEARANCE_PREF), configHome());
    const chooser = new FileChooserServer(
      (m) => bus.signal(m),
      {
        show: (id, ask) => {
          this.gateway.sendToTab(session, { type: "file_dialog", id, ask });
          return this.gateway.hasSession(session);
        },
        takeAway: (id) => this.gateway.sendToTab(session, { type: "file_dialog", id, ask: null }),
      },
      this.files,
      (filter) => extensionsOf(filter, linuxAppsPaths()?.profile ?? ""),
    );
    bus.onMethodCall((call) => chooser.handle(call) ?? server.handle(call));
    bus.onSignal((m) => {
      if (m.sender === BUS.name && m.member === "NameOwnerChanged") chooser.appLeft(String(m.body[0]));
    });
    bus.onClose(() => {
      chooser.dispose();
      if (this.choosers.get(session) === chooser) this.choosers.delete(session);
      if (this.settings.get(session) === server) this.settings.delete(session);
    });
    await bus.call({
      destination: BUS.name,
      path: BUS.path,
      interface: BUS.interface,
      member: "AddMatch",
      signature: "s",
      body: [`type='signal',sender='${BUS.name}',member='NameOwnerChanged',arg2=''`],
    });
    const reply = await bus.call({
      destination: BUS.name,
      path: BUS.path,
      interface: BUS.interface,
      member: "RequestName",
      signature: "su",
      body: [SETTINGS.name, DO_NOT_QUEUE],
    });
    if (reply.body[0] !== PRIMARY_OWNER) {
      bus.close();
      throw new Error(`${SETTINGS.name} is taken`);
    }
    this.settings.set(session, server);
    this.choosers.set(session, chooser);
  }

  /**
   * An app can close its notification while the page has no connection, and that close reaches nobody. So a page names
   * the ids it shows, and hears a close for each that the bus no longer has open. Without a bus nothing is known.
   */
  private closeTakenBack(session: string, shown: unknown): void {
    const server = this.servers.get(session);
    if (!server || !Array.isArray(shown)) return;
    for (const id of server.noLongerOpen(shown.slice(0, MAX_SHOWN).filter(isU32))) {
      this.gateway.sendToTab(session, { type: "notification_close", id });
    }
  }

  /** The owner answered a Linux app's file dialog, or closed or clicked its notification in the OS. */
  private fromTab(session: string, m: Record<string, unknown>): boolean {
    if (m.type === "file_dialog_answer") {
      const choices = Array.isArray(m.choices) && m.choices.every(isChoice) ? m.choices : [];
      if (isU32(m.id)) void this.choosers.get(session)?.answeredByUser(m.id, choices);
      return true;
    }
    if (m.type === "notification_action") {
      if (isU32(m.id) && typeof m.key === "string" && m.key.length <= 64) {
        this.servers.get(session)?.actionByUser(m.id, m.key);
      }
      return true;
    }
    if (m.type !== "notification_closed") return false;
    if (isU32(m.id)) this.servers.get(session)?.closedByUser(m.id);
    return true;
  }
}
