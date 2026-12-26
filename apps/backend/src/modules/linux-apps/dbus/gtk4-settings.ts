import { readFileSync } from "node:fs";
import { join } from "node:path";
import { Variant } from "./wire";

/**
 * GTK 4's settings, for the Settings portal. Once the bus lists the portal,
 * GTK 4 takes every setting from it and none from its own file, and a key the
 * portal lacks gets GNOME's default. So the portal answers the whole table of
 * gdk/wayland/gdksettings-wayland.c (GTK 4.24.1, lines 269 to 315), each key
 * with what the app would have used without the portal: the value of
 * `gtk-4.0/settings.ini` in the user's config folder, else GTK 4's own.
 *
 * The desktop's keys are in `settings.ts`: the mode, the accent, the contrast
 * and the icon theme.
 */

/** One answer of the portal. */
export type Setting = [namespace: string, key: string, value: Variant];

const INTERFACE = "org.gnome.desktop.interface";
const MOUSE = "org.gnome.desktop.peripherals.mouse";
const OLD_MOUSE = "org.gnome.settings-daemon.peripherals.mouse";
const SOUND = "org.gnome.desktop.sound";
const PRIVACY = "org.gnome.desktop.privacy";
const TITLE_BAR = "org.gnome.desktop.wm.preferences";
const XSETTINGS = "org.gnome.settings-daemon.plugins.xsettings";
const A11Y = "org.gnome.desktop.a11y";

const MAX_INT = 0x7fffffff;

/** Every setting of the table but the desktop's own, as GTK 4 would read them now. The file is only read. */
export function gtk4Settings(configDir: string): Setting[] {
  const own = ownSettings(join(configDir, "gtk-4.0", "settings.ini"));
  const s = (name: string, today: string) => new Variant("s", textOf(own.get(name)) ?? today);
  const b = (name: string, today: boolean) => new Variant("b", booleanOf(own.get(name)) ?? today);
  const i = (name: string, min: number, max: number, today: number) =>
    new Variant("i", integerOf(own.get(name), min, max) ?? today);
  const word = (name: string, words: readonly string[]) => words.find((w) => w === textOf(own.get(name)));

  const doubleClick = i("gtk-double-click-time", 0, MAX_INT, 400);
  const dragThreshold = i("gtk-dnd-drag-threshold", 1, MAX_INT, 8);

  // GNOME has one word where GTK has two settings, and no word for "not set": GTK 4 then smooths in grey and hints
  // slightly. It uses these four only with gtk-font-rendering=manual.
  const smooth = integerOf(own.get("gtk-xft-antialias"), -1, 1) ?? -1;
  const hinting = integerOf(own.get("gtk-xft-hinting"), -1, 1) ?? -1;
  const order = word("gtk-xft-rgba", ["rgb", "bgr", "vrgb", "vbgr"]);
  const style = word("gtk-xft-hintstyle", ["hintnone", "hintslight", "hintmedium", "hintfull"]);
  const antialiasing = new Variant("s", smooth === 0 ? "none" : order ? "rgba" : "grayscale");
  const hints = new Variant(
    "s",
    hinting === 0 ? "none" : hinting === 1 && style ? style.slice("hint".length) : "slight",
  );
  const rgbaOrder = new Variant("s", order ?? "rgb");
  // in 1024ths of a dot per inch, 96 when it isn't set; GTK 4 keeps the factor in 65536ths
  const dpi = integerOf(own.get("gtk-xft-dpi"), 1, 1024 * 1024) ?? 96 * 1024;
  const scale = new Variant("d", Math.round((dpi / 1024 / 96) * 65536) / 65536);

  return [
    [INTERFACE, "gtk-theme", s("gtk-theme-name", "Default")],
    // not set today. On Wayland GTK 4 uses the size alone, where 0 is its default size
    [INTERFACE, "cursor-theme", s("gtk-cursor-theme-name", "default")],
    [INTERFACE, "cursor-size", i("gtk-cursor-theme-size", 0, 128, 0)],
    [INTERFACE, "font-name", s("gtk-font-name", "Sans 10")],
    [INTERFACE, "cursor-blink", b("gtk-cursor-blink", true)],
    [INTERFACE, "cursor-blink-time", i("gtk-cursor-blink-time", 100, MAX_INT, 1200)],
    [INTERFACE, "cursor-blink-timeout", i("gtk-cursor-blink-timeout", 1, MAX_INT, 10)],
    // not set today, and an empty name lets GTK 4 choose as it does then
    [INTERFACE, "gtk-im-module", s("gtk-im-module", "")],
    [INTERFACE, "enable-animations", b("gtk-enable-animations", true)],
    [INTERFACE, "gtk-enable-primary-paste", b("gtk-enable-primary-paste", true)],
    [INTERFACE, "overlay-scrolling", b("gtk-overlay-scrolling", true)],
    [INTERFACE, "font-antialiasing", antialiasing],
    [INTERFACE, "font-hinting", hints],
    [INTERFACE, "font-rgba-order", rgbaOrder],
    [INTERFACE, "font-rendering", new Variant("s", word("gtk-font-rendering", ["manual"]) ?? "automatic")],
    [INTERFACE, "text-scaling-factor", scale],
    [MOUSE, "double-click", doubleClick],
    [MOUSE, "drag-threshold", dragThreshold],
    [OLD_MOUSE, "double-click", doubleClick],
    [OLD_MOUSE, "drag-threshold", dragThreshold],
    [SOUND, "theme-name", s("gtk-sound-theme-name", "freedesktop")],
    [SOUND, "event-sounds", b("gtk-enable-event-sounds", true)],
    [SOUND, "input-feedback-sounds", b("gtk-enable-input-feedback-sounds", true)],
    [PRIVACY, "recent-files-max-age", i("gtk-recent-files-max-age", -1, MAX_INT, 30)],
    [PRIVACY, "remember-recent-files", b("gtk-recent-files-enabled", true)],
    [TITLE_BAR, "button-layout", s("gtk-decoration-layout", "menu:minimize,maximize,close")],
    [TITLE_BAR, "action-double-click-titlebar", s("gtk-titlebar-double-click", "toggle-maximize")],
    [TITLE_BAR, "action-middle-click-titlebar", s("gtk-titlebar-middle-click", "none")],
    [TITLE_BAR, "action-right-click-titlebar", s("gtk-titlebar-right-click", "menu")],
    [XSETTINGS, "antialiasing", antialiasing],
    [XSETTINGS, "hinting", hints],
    [XSETTINGS, "rgba-order", rgbaOrder],
    [A11Y, "always-show-text-caret", b("gtk-keynav-use-caret", false)],
    // no setting of GTK 4 stands behind this one
    [`${A11Y}.interface`, "high-contrast", new Variant("b", false)],
    [`${A11Y}.interface`, "keyboard-focus-visible-timeout", i("gtk-keyboard-focus-visible-timeout", -1, MAX_INT, -1)],
    [`${A11Y}.interface`, "show-status-shapes", b("gtk-show-status-shapes", false)],
    [
      "org.freedesktop.appearance",
      "reduced-motion",
      new Variant("u", word("gtk-interface-reduced-motion", ["reduce"]) ? 1 : 0),
    ],
    ["org.gnome.fontconfig", "serial", i("gtk-fontconfig-timestamp", 0, MAX_INT, 0)],
  ];
}

/**
 * The entries of `[Settings]`, as GLib's key file reader finds them: the last
 * line of a key counts, and one line that is no entry, group or comment spoils
 * the whole file. A file that is missing or spoiled has no entries.
 */
function ownSettings(file: string): Map<string, string> {
  const none = new Map<string, string>();
  const entries = new Map<string, string>();
  let text: string;
  try {
    text = readFileSync(file, "utf8");
  } catch {
    return none;
  }
  let group: string | undefined;
  for (const raw of text.split("\n")) {
    const line = raw.replace(/\r$/, "").replace(/^[ \t\f\r]+/, "");
    if (line === "" || line.startsWith("#")) continue;
    const header = /^\[([^[\]]+)\][ \t]*$/.exec(line);
    if (header) {
      group = header[1];
      continue;
    }
    const equals = line.indexOf("=");
    if (equals < 1 || group === undefined) return none;
    if (group !== "Settings") continue;
    entries.set(line.slice(0, equals).trimEnd(), line.slice(equals + 1).replace(/^[ \t\f\r]+/, ""));
  }
  return entries;
}

const ESCAPES: Record<string, string> = { s: " ", n: "\n", t: "\t", r: "\r", "\\": "\\" };

/** A string with GLib's escapes read, or undefined for one that GLib or D-Bus refuses. */
function textOf(value: string | undefined): string | undefined {
  // U+FFFD is what bytes that are no UTF-8 were read as
  if (value === undefined || /[\0\uFFFD]|\\(?![sntr\\])/.test(value.replaceAll("\\\\", ""))) return undefined;
  return value.replace(/\\(.)/g, (_, c: string) => ESCAPES[c]);
}

function booleanOf(value: string | undefined): boolean | undefined {
  const word = value?.trimEnd();
  if (word === "true" || word === "1") return true;
  return word === "false" || word === "0" ? false : undefined;
}

/** The number a value starts with, or undefined for none or for one out of GTK 4's range. */
function integerOf(value: string | undefined, min: number, max: number): number | undefined {
  const digits = /^[+-]?\d+(?=\s|$)/.exec(value ?? "");
  const n = Number(digits?.[0] ?? NaN);
  return n >= min && n <= max ? n : undefined;
}
