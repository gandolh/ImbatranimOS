import type { HandlerResult } from "./connection";
import { Variant, type Message } from "./wire";
import type { SignalSender } from "./notifications";

export const SETTINGS = {
  name: "org.freedesktop.portal.Desktop",
  path: "/org/freedesktop/portal/desktop",
  interface: "org.freedesktop.portal.Settings",
} as const;

export const APPEARANCE = "org.freedesktop.appearance";

export const APPEARANCE_PREF = "imbatranimos:appearance";

type Mode = "light" | "dark";
type ThemeId = "apricot" | "classic";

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

export type Appearance = {
  "color-scheme": number;
  "accent-color": [number, number, number];
  contrast: number;
};

const KEYS = ["color-scheme", "accent-color", "contrast"] as const;

const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null;

const hexToRgb = (hex: string): [number, number, number] => [
  parseInt(hex.slice(1, 3), 16) / 255,
  parseInt(hex.slice(3, 5), 16) / 255,
  parseInt(hex.slice(5, 7), 16) / 255,
];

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

const variantOf = (key: (typeof KEYS)[number], a: Appearance): Variant =>
  key === "accent-color" ? new Variant("(ddd)", a["accent-color"]) : new Variant("u", a[key]);

function matches(pattern: string, namespace: string): boolean {
  if (pattern === "") return true;
  if (pattern.endsWith("*")) return namespace.startsWith(pattern.slice(0, -1));
  return pattern === namespace;
}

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
  private current: Appearance;

  constructor(
    private readonly signal: SignalSender,
    stored: string | null,
  ) {
    this.current = appearanceFrom(stored);
  }

  update(stored: string | null): void {
    const next = appearanceFrom(stored);
    const before = this.current;
    this.current = next;
    for (const key of KEYS) {
      if (JSON.stringify(before[key]) === JSON.stringify(next[key])) continue;
      this.signal({
        path: SETTINGS.path,
        interface: SETTINGS.interface,
        member: "SettingChanged",
        signature: "ssv",
        body: [APPEARANCE, key, variantOf(key, next)],
      });
    }
  }

  handle(call: Message): HandlerResult | undefined {
    if (call.path !== SETTINGS.path) return undefined;
    switch (`${call.interface ?? SETTINGS.interface}.${call.member}`) {
      case "org.freedesktop.portal.Settings.ReadAll": {
        if (call.signature !== "as") return badArgs("ReadAll", "as");
        const patterns = call.body[0] as string[];
        const all = patterns.length === 0 || patterns.some((p) => matches(p, APPEARANCE));
        const entries = KEYS.map((k) => [k, variantOf(k, this.current)]);
        return {
          signature: "a{sa{sv}}",
          body: [all ? [[APPEARANCE, entries]] : []],
        };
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
    if (namespace !== APPEARANCE || !(KEYS as readonly string[]).includes(key)) {
      return notFound(`Requested setting not found: ${namespace} ${key}`);
    }
    const v = variantOf(key as (typeof KEYS)[number], this.current);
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
