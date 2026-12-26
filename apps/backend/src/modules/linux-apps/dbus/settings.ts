import type { HandlerResult } from "./connection";
import { gtk4Settings, type Setting } from "./gtk4-settings";
import { toolkitIconThemes } from "../toolkit-icons";
import { Variant, type Message } from "./wire";
import type { SignalSender } from "./notifications";

/**
 * `org.freedesktop.portal.Settings` on a session's bus: the desktop's light
 * or dark mode and accent colour, for Linux apps whose toolkit reads them
 * (libadwaita does, and restyles live on `SettingChanged`), and the icon
 * theme for GTK 4, which follows it while it runs. GTK 4 then takes all its
 * settings from here, so its others are answered too (`gtk4-settings.ts`).
 * Only what the desktop decides is signalled: the rest is GTK 4's own file,
 * read at each question. Any other namespace answers empty.
 *
 * https://flatpak.github.io/xdg-desktop-portal/docs/doc-org.freedesktop.portal.Settings.html
 */

export const SETTINGS = {
  name: "org.freedesktop.portal.Desktop",
  path: "/org/freedesktop/portal/desktop",
  interface: "org.freedesktop.portal.Settings",
} as const;

export const APPEARANCE = "org.freedesktop.appearance";
/** GNOME's settings for toolkits, where GTK 4 looks for the icon theme. */
export const GTK_INTERFACE = "org.gnome.desktop.interface";

/** The prefs key of the desktop's appearance dotfile. */
export const APPEARANCE_PREF = "imbatranimos:appearance";

type Mode = "light" | "dark";
type ThemeId = "apricot" | "classic";

/**
 * The accent presets' `strong` colours, mirrored from the desktop's
 * appearance store (`[light, dark]`). A spec pins the table.
 */
export const STRONG: Record<ThemeId, Record<string, [string, string]>> = {
  apricot: {
    apricot: ["#a04b23", "#f2a97e"],
    rose: ["#b23656", "#eea6b5"],
    butter: ["#7f5f1b", "#f3d27a"],
    sage: ["#4e6c48", "#a9c9a4"],
    sky: ["#376891", "#a7c7e7"],
  },
  classic: {
    crimson: ["#c0263a", "#e06474"],
    cobalt: ["#1f5fd6", "#588ae7"],
    emerald: ["#0f7a40", "#14a154"],
    signal: ["#d24317", "#e96036"],
  },
};

const DEFAULT_ACCENTS: Record<ThemeId, string> = {
  apricot: "apricot",
  classic: "crimson",
};

/** The portal's values, by key. */
export type Appearance = {
  "color-scheme": number;
  "accent-color": [number, number, number];
  contrast: number;
};

const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null;

const hexToRgb = (hex: string): [number, number, number] => [
  parseInt(hex.slice(1, 3), 16) / 255,
  parseInt(hex.slice(3, 5), 16) / 255,
  parseInt(hex.slice(5, 7), 16) / 255,
];

/**
 * The portal's values for a stored appearance dotfile (the persisted JSON
 * as the desktop writes it), or Apricot's light defaults for nothing saved
 * or something unreadable. A blob from before themes has the mode in `theme`.
 */
export function appearanceFrom(raw: string | null | undefined): Appearance {
  let state: Record<string, unknown> = {};
  try {
    const parsed: unknown = raw ? JSON.parse(raw) : null;
    if (isRecord(parsed) && isRecord(parsed.state)) state = parsed.state;
  } catch {
    // unreadable: the defaults
  }
  const legacy = state.theme === "light" || state.theme === "dark";
  const theme: ThemeId = !legacy && (state.theme === "apricot" || state.theme === "classic") ? state.theme : "apricot";
  const mode: Mode = legacy ? (state.theme as Mode) : state.mode === "dark" ? "dark" : "light";
  const chosen = isRecord(state.accents) ? state.accents[theme] : undefined;
  const presets = STRONG[theme];
  const id = typeof chosen === "string" && Object.hasOwn(presets, chosen) ? chosen : DEFAULT_ACCENTS[theme];
  return {
    "color-scheme": mode === "dark" ? 1 : 2,
    "accent-color": hexToRgb(presets[id][mode === "dark" ? 1 : 0]),
    contrast: 0,
  };
}

/** What the desktop decides. A change of any of these is signalled. */
function desktopSettings(stored: string | null): Setting[] {
  const a = appearanceFrom(stored);
  return [
    [APPEARANCE, "color-scheme", new Variant("u", a["color-scheme"])],
    [APPEARANCE, "accent-color", new Variant("(ddd)", a["accent-color"])],
    [APPEARANCE, "contrast", new Variant("u", a.contrast)],
    [GTK_INTERFACE, "icon-theme", new Variant("s", toolkitIconThemes(stored).gtk4)],
  ];
}

function matches(pattern: string, namespace: string): boolean {
  if (pattern === "") return true;
  if (pattern.endsWith("*")) return namespace.startsWith(pattern.slice(0, -1));
  return pattern === namespace;
}

/** What the portal's name answers: the settings here, and the file dialogs of `file-chooser.ts`. */
const INTROSPECTION = `<!DOCTYPE node PUBLIC "-//freedesktop//DTD D-BUS Object Introspection 1.0//EN"
 "http://www.freedesktop.org/standards/dbus/1.0/introspect.dtd">
<node>
  <interface name="org.freedesktop.portal.Settings">
    <method name="ReadAll">
      <arg direction="in" type="as"/><arg direction="out" type="a{sa{sv}}"/>
    </method>
    <method name="Read">
      <arg direction="in" type="s"/><arg direction="in" type="s"/><arg direction="out" type="v"/>
    </method>
    <method name="ReadOne">
      <arg direction="in" type="s"/><arg direction="in" type="s"/><arg direction="out" type="v"/>
    </method>
    <signal name="SettingChanged"><arg type="s"/><arg type="s"/><arg type="v"/></signal>
    <property name="version" type="u" access="read"/>
  </interface>
  <interface name="org.freedesktop.portal.FileChooser">
    <method name="OpenFile">
      <arg direction="in" type="s"/><arg direction="in" type="s"/><arg direction="in" type="a{sv}"/>
      <arg direction="out" type="o"/>
    </method>
    <method name="SaveFile">
      <arg direction="in" type="s"/><arg direction="in" type="s"/><arg direction="in" type="a{sv}"/>
      <arg direction="out" type="o"/>
    </method>
    <property name="version" type="u" access="read"/>
  </interface>
  <interface name="org.freedesktop.DBus.Properties">
    <method name="Get"><arg direction="in" type="s"/><arg direction="in" type="s"/><arg direction="out" type="v"/></method>
    <method name="GetAll"><arg direction="in" type="s"/><arg direction="out" type="a{sv}"/></method>
  </interface>
  <interface name="org.freedesktop.DBus.Introspectable">
    <method name="Introspect"><arg direction="out" type="s"/></method>
  </interface>
  <interface name="org.freedesktop.DBus.Peer">
    <method name="Ping"/>
  </interface>
</node>
`;

export class SettingsServer {
  private desktop: Setting[];

  constructor(
    private readonly signal: SignalSender,
    stored: string | null,
    /** The user's config folder, which holds GTK 4's own file. */
    private readonly configDir: string,
  ) {
    this.desktop = desktopSettings(stored);
  }

  /** The appearance dotfile changed (or was reset: null): tell the apps. */
  update(stored: string | null): void {
    const before = this.desktop;
    this.desktop = desktopSettings(stored);
    this.desktop.forEach((setting, i) => {
      if (JSON.stringify(before[i]) === JSON.stringify(setting)) return;
      this.signal({
        path: SETTINGS.path,
        interface: SETTINGS.interface,
        member: "SettingChanged",
        signature: "ssv",
        body: setting,
      });
    });
  }

  /** Every setting the portal answers, as it is now. */
  private all(): Setting[] {
    return [...this.desktop, ...gtk4Settings(this.configDir)];
  }

  handle(call: Message): HandlerResult | undefined {
    if (call.path !== SETTINGS.path) return undefined;
    switch (`${call.interface ?? SETTINGS.interface}.${call.member}`) {
      case "org.freedesktop.portal.Settings.ReadAll": {
        if (call.signature !== "as") return badArgs("ReadAll", "as");
        const patterns = call.body[0] as string[];
        const asked = new Map<string, [key: string, value: Variant][]>();
        for (const [namespace, key, value] of this.all()) {
          if (patterns.length > 0 && !patterns.some((p) => matches(p, namespace))) continue;
          const entries = asked.get(namespace);
          if (entries) entries.push([key, value]);
          else asked.set(namespace, [[key, value]]);
        }
        return { signature: "a{sa{sv}}", body: [[...asked]] };
      }
      case "org.freedesktop.portal.Settings.ReadOne":
        return this.read(call, "ReadOne", false);
      case "org.freedesktop.portal.Settings.Read":
        return this.read(call, "Read", true);
      case "org.freedesktop.DBus.Properties.Get":
        if (call.signature !== "ss") return badArgs("Get", "ss");
        if (call.body[0] === SETTINGS.interface && call.body[1] === "version") {
          return { signature: "v", body: [new Variant("u", 2)] };
        }
        return notFound(`No property ${String(call.body[1])}`);
      case "org.freedesktop.DBus.Properties.GetAll":
        if (call.signature !== "s") return badArgs("GetAll", "s");
        return {
          signature: "a{sv}",
          body: [call.body[0] === SETTINGS.interface ? [["version", new Variant("u", 2)]] : []],
        };
      case "org.freedesktop.DBus.Introspectable.Introspect":
        return { signature: "s", body: [INTROSPECTION] };
      case "org.freedesktop.DBus.Peer.Ping":
        return {};
      default:
        return undefined;
    }
  }

  private read(call: Message, member: string, wrap: boolean): HandlerResult {
    if (call.signature !== "ss") return badArgs(member, "ss");
    const [namespace, key] = call.body as [string, string];
    const v = this.all().find(([n, k]) => n === namespace && k === key)?.[2];
    if (!v) return notFound(`Requested setting not found: ${namespace} ${key}`);
    return { signature: "v", body: [wrap ? new Variant("v", v) : v] };
  }
}

function badArgs(member: string, signature: string): HandlerResult {
  return {
    error: "org.freedesktop.DBus.Error.InvalidArgs",
    message: `${member} takes (${signature})`,
  };
}

function notFound(message: string): HandlerResult {
  return { error: "org.freedesktop.portal.Error.NotFound", message };
}
