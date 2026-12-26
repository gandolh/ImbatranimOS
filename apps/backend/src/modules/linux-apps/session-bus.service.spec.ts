import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "fs";
import { tmpdir } from "os";
import { join } from "path";
import { APPEARANCE_PREF } from "./dbus/settings";
import { SessionBusService } from "./session-bus.service";
import type { FilesService } from "../files/files.service";
import type { PrefsService } from "../prefs/prefs.service";
import type { SessionApps } from "../wayland/session-apps";
import type { WaylandGateway } from "../wayland/wayland.gateway";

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
    `[org/gnome/desktop/interface]\nicon-theme='${gtk3}'\n`,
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
