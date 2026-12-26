import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { gtk4Settings } from "./gtk4-settings";
import { Variant } from "./wire";

const INTERFACE = "org.gnome.desktop.interface";
const TITLE_BAR = "org.gnome.desktop.wm.preferences";
const XSETTINGS = "org.gnome.settings-daemon.plugins.xsettings";

describe("GTK 4's settings, from its own file", () => {
  let config: string;

  beforeEach(() => {
    config = mkdtempSync(join(tmpdir(), "imb-gtk4-"));
  });
  afterEach(() => rmSync(config, { recursive: true, force: true }));

  const write = (text: string | Buffer) => {
    mkdirSync(join(config, "gtk-4.0"), { recursive: true });
    writeFileSync(join(config, "gtk-4.0", "settings.ini"), text);
  };
  const value = (namespace: string, key: string) =>
    gtk4Settings(config).find(([n, k]) => n === namespace && k === key)?.[2].value;
  /** The answers that differ from a home without the file. */
  const changed = () => {
    const today = gtk4Settings(join(config, "nobody"));
    return gtk4Settings(config)
      .filter(([, , v], i) => v.value !== today[i][2].value)
      .map(([n, k, v]) => `${n} ${k} ${String(v.value)}`);
  };

  it("answers what GTK 4 uses today when there is no file", () => {
    expect(gtk4Settings(config)).toEqual([
      [INTERFACE, "gtk-theme", new Variant("s", "Default")],
      [INTERFACE, "cursor-theme", new Variant("s", "default")],
      [INTERFACE, "cursor-size", new Variant("i", 0)],
      [INTERFACE, "font-name", new Variant("s", "Sans 10")],
      [INTERFACE, "cursor-blink", new Variant("b", true)],
      [INTERFACE, "cursor-blink-time", new Variant("i", 1200)],
      [INTERFACE, "cursor-blink-timeout", new Variant("i", 10)],
      [INTERFACE, "gtk-im-module", new Variant("s", "")],
      [INTERFACE, "enable-animations", new Variant("b", true)],
      [INTERFACE, "gtk-enable-primary-paste", new Variant("b", true)],
      [INTERFACE, "overlay-scrolling", new Variant("b", true)],
      [INTERFACE, "font-antialiasing", new Variant("s", "grayscale")],
      [INTERFACE, "font-hinting", new Variant("s", "slight")],
      [INTERFACE, "font-rgba-order", new Variant("s", "rgb")],
      [INTERFACE, "font-rendering", new Variant("s", "automatic")],
      [INTERFACE, "text-scaling-factor", new Variant("d", 1)],
      ["org.gnome.desktop.peripherals.mouse", "double-click", new Variant("i", 400)],
      ["org.gnome.desktop.peripherals.mouse", "drag-threshold", new Variant("i", 8)],
      ["org.gnome.settings-daemon.peripherals.mouse", "double-click", new Variant("i", 400)],
      ["org.gnome.settings-daemon.peripherals.mouse", "drag-threshold", new Variant("i", 8)],
      ["org.gnome.desktop.sound", "theme-name", new Variant("s", "freedesktop")],
      ["org.gnome.desktop.sound", "event-sounds", new Variant("b", true)],
      ["org.gnome.desktop.sound", "input-feedback-sounds", new Variant("b", true)],
      ["org.gnome.desktop.privacy", "recent-files-max-age", new Variant("i", 30)],
      ["org.gnome.desktop.privacy", "remember-recent-files", new Variant("b", true)],
      [TITLE_BAR, "button-layout", new Variant("s", "menu:minimize,maximize,close")],
      [TITLE_BAR, "action-double-click-titlebar", new Variant("s", "toggle-maximize")],
      [TITLE_BAR, "action-middle-click-titlebar", new Variant("s", "none")],
      [TITLE_BAR, "action-right-click-titlebar", new Variant("s", "menu")],
      [XSETTINGS, "antialiasing", new Variant("s", "grayscale")],
      [XSETTINGS, "hinting", new Variant("s", "slight")],
      [XSETTINGS, "rgba-order", new Variant("s", "rgb")],
      ["org.gnome.desktop.a11y", "always-show-text-caret", new Variant("b", false)],
      ["org.gnome.desktop.a11y.interface", "high-contrast", new Variant("b", false)],
      ["org.gnome.desktop.a11y.interface", "keyboard-focus-visible-timeout", new Variant("i", -1)],
      ["org.gnome.desktop.a11y.interface", "show-status-shapes", new Variant("b", false)],
      ["org.freedesktop.appearance", "reduced-motion", new Variant("u", 0)],
      ["org.gnome.fontconfig", "serial", new Variant("i", 0)],
    ]);
  });

  it("answers what a person wrote, and today's value for the rest", () => {
    write(
      [
        "# my own",
        "[Settings]",
        "gtk-icon-theme-name=Fluent-dark",
        "gtk-font-name = Serif 14",
        "gtk-decoration-layout=close:",
        "gtk-enable-animations=false",
        "gtk-enable-primary-paste=0",
        "gtk-double-click-time=250",
        "gtk-font-rendering=manual",
        "gtk-interface-reduced-motion=reduce",
      ].join("\n"),
    );
    expect(changed()).toEqual([
      `${INTERFACE} font-name Serif 14`,
      `${INTERFACE} enable-animations false`,
      `${INTERFACE} gtk-enable-primary-paste false`,
      `${INTERFACE} font-rendering manual`,
      "org.gnome.desktop.peripherals.mouse double-click 250",
      "org.gnome.settings-daemon.peripherals.mouse double-click 250",
      `${TITLE_BAR} button-layout close:`,
      "org.freedesktop.appearance reduced-motion 1",
    ]);
  });

  it("reads the font smoothing from its four keys and the scale from the resolution", () => {
    write(
      "[Settings]\ngtk-xft-antialias=1\ngtk-xft-hinting=1\ngtk-xft-hintstyle=hintfull\ngtk-xft-rgba=bgr\ngtk-xft-dpi=122880\n",
    );
    expect(changed()).toEqual([
      `${INTERFACE} font-antialiasing rgba`,
      `${INTERFACE} font-hinting full`,
      `${INTERFACE} font-rgba-order bgr`,
      `${INTERFACE} text-scaling-factor 1.25`,
      `${XSETTINGS} antialiasing rgba`,
      `${XSETTINGS} hinting full`,
      `${XSETTINGS} rgba-order bgr`,
    ]);
    write("[Settings]\ngtk-xft-antialias=0\ngtk-xft-hinting=0\ngtk-xft-hintstyle=hintfull\ngtk-xft-rgba=bgr\n");
    expect([value(INTERFACE, "font-antialiasing"), value(INTERFACE, "font-hinting")]).toEqual(["none", "none"]);
    // GTK 4 asks for a style only when hinting is on
    write("[Settings]\ngtk-xft-hintstyle=hintfull\ngtk-xft-rgba=none\ngtk-xft-dpi=-1\n");
    expect(changed()).toEqual([]);
  });

  it.each([
    ["is empty", ""],
    ["has no group", "gtk-font-name=Serif 14\n"],
    ["has the key in another group", "[Other]\ngtk-font-name=Serif 14\n"],
    ["has the key in a comment", "[Settings]\n#gtk-font-name=Serif 14\n"],
    ["was cut in the name of a key", "[Settings]\ngtk-font-name=Serif 14\ngtk-decoration-la"],
    ["was cut in the name of the group", "[Setti"],
    ["has a line without a name", "[Settings]\ngtk-font-name=Serif 14\n=close\n"],
    ["has an escape GLib doesn't know", "[Settings]\ngtk-font-name=Serif\\x 14\n"],
    ["has a value that ends in half an escape", "[Settings]\ngtk-font-name=Serif 14\\"],
    ["has a value that isn't UTF-8", Buffer.from("[Settings]\ngtk-font-name=S\xe9rif 14\n", "latin1")],
    ["has a zero byte, which no D-Bus string may hold", "[Settings]\ngtk-font-name=Serif\0 14\n"],
  ])("answers today's values when the file %s", (_, text) => {
    write(text);
    expect(changed()).toEqual([]);
  });

  it("answers today's values when a folder stands where the file goes", () => {
    mkdirSync(join(config, "gtk-4.0", "settings.ini"), { recursive: true });
    expect(changed()).toEqual([]);
  });

  it("takes the last line of a key that is there twice, over both parts of a group", () => {
    write("[Settings]\r\ngtk-font-name=Serif 14\r\n[Other]\r\na=b\r\n[Settings]\r\ngtk-font-name=Monospace 9\r\n");
    expect(changed()).toEqual([`${INTERFACE} font-name Monospace 9`]);
  });

  it("reads a value as far as a cut left it, as GTK 4 does", () => {
    write("[Settings]\ngtk-cursor-blink-time=9000\ngtk-font-name=Ser");
    expect(changed()).toEqual([`${INTERFACE} font-name Ser`, `${INTERFACE} cursor-blink-time 9000`]);
  });

  it("leaves out a number or a word that GTK 4 would not take", () => {
    write(
      [
        "[Settings]",
        "gtk-cursor-theme-size=129",
        "gtk-cursor-blink-time=99",
        "gtk-cursor-blink-timeout=12s",
        "gtk-recent-files-max-age=soon",
        "gtk-dnd-drag-threshold=99999999999",
        "gtk-cursor-blink=no",
        "gtk-font-rendering=nice",
        "gtk-xft-hinting=2",
      ].join("\n"),
    );
    expect(changed()).toEqual([]);
  });

  it("reads GLib's escapes and the spaces around a value", () => {
    write("[Settings]\n  gtk-font-name =  My\\sFont\\\\ 12\ngtk-double-click-time=250 ms\ngtk-cursor-blink=false \n");
    expect(value(INTERFACE, "font-name")).toBe("My Font\\ 12");
    expect(value("org.gnome.desktop.peripherals.mouse", "double-click")).toBe(250);
    expect(value(INTERFACE, "cursor-blink")).toBe(false);
  });
});
