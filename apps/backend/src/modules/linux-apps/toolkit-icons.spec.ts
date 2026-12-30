import {
  chmodSync,
  linkSync,
  lstatSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  statSync,
  symlinkSync,
  writeFileSync,
} from "fs";
import { tmpdir } from "os";
import { dirname, join } from "path";
import {
  configHome,
  iconThemeName,
  toolkitEnv,
  toolkitIconThemes,
  withKey,
  writeToolkitSettings,
} from "./toolkit-icons";

const fs = jest.requireActual<typeof import("node:fs")>("node:fs");

const blob = (state: Record<string, unknown>) => JSON.stringify({ state, version: 3 });

describe("iconThemeName", () => {
  it("names our own theme for the look and the mode", () => {
    expect(iconThemeName(blob({ theme: "apricot", mode: "light", icons: "imbatranimos" }))).toBe(
      "ImbatranimOS-Apricot-Light",
    );
    expect(iconThemeName(blob({ theme: "apricot", mode: "dark", icons: "imbatranimos" }))).toBe(
      "ImbatranimOS-Apricot-Dark",
    );
    expect(iconThemeName(blob({ theme: "classic", mode: "light", icons: "imbatranimos" }))).toBe(
      "ImbatranimOS-Classic",
    );
    expect(iconThemeName(blob({ theme: "classic", mode: "dark", icons: "imbatranimos" }))).toBe(
      "ImbatranimOS-Classic-Dark",
    );
  });

  it("names a downloaded set's variant for the mode, whatever the look", () => {
    expect(iconThemeName(blob({ theme: "apricot", mode: "light", icons: "fluent" }))).toBe("Fluent-light");
    expect(iconThemeName(blob({ theme: "classic", mode: "dark", icons: "fluent" }))).toBe("Fluent-dark");
    expect(iconThemeName(blob({ theme: "classic", mode: "light", icons: "whitesur" }))).toBe("WhiteSur-light");
    expect(iconThemeName(blob({ theme: "apricot", mode: "dark", icons: "whitesur" }))).toBe("WhiteSur-dark");
  });

  it("names Apricot's light theme for nothing saved, something unreadable and a choice it doesn't know", () => {
    expect(iconThemeName(null)).toBe("ImbatranimOS-Apricot-Light");
    expect(iconThemeName("{not json")).toBe("ImbatranimOS-Apricot-Light");
    expect(iconThemeName(blob({ theme: "apricot", mode: "light", icons: "../../etc" }))).toBe(
      "ImbatranimOS-Apricot-Light",
    );
    expect(iconThemeName(blob({ theme: "classic", mode: "dark" }))).toBe("ImbatranimOS-Classic-Dark");
  });

  it("reads the mode from a blob written before there were looks", () => {
    expect(iconThemeName(blob({ theme: "dark" }))).toBe("ImbatranimOS-Apricot-Dark");
  });

  it("names the light variant for windows that stay light, whatever the desktop's mode", () => {
    expect(iconThemeName(blob({ theme: "apricot", mode: "dark", icons: "fluent" }), "light")).toBe("Fluent-light");
    expect(iconThemeName(blob({ theme: "classic", mode: "dark", icons: "imbatranimos" }), "light")).toBe(
      "ImbatranimOS-Classic",
    );
    expect(iconThemeName(blob({ theme: "dark" }), "light")).toBe("ImbatranimOS-Apricot-Light");
  });
});

describe("toolkitIconThemes", () => {
  it("gives GTK 3 the light variant, since its windows stay light in dark mode, and GTK 4 the mode's", () => {
    expect(toolkitIconThemes(blob({ theme: "apricot", mode: "dark", icons: "fluent" }))).toEqual({
      gtk3: "Fluent-light",
      gtk4: "Fluent-dark",
    });
    expect(toolkitIconThemes(blob({ theme: "classic", mode: "dark", icons: "imbatranimos" }))).toEqual({
      gtk3: "ImbatranimOS-Classic",
      gtk4: "ImbatranimOS-Classic-Dark",
    });
    expect(toolkitIconThemes(blob({ theme: "apricot", mode: "light", icons: "whitesur" }))).toEqual({
      gtk3: "WhiteSur-light",
      gtk4: "WhiteSur-light",
    });
  });
});

describe("withKey", () => {
  it("replaces the key where it stands and keeps every other line, comments and other groups too", () => {
    const before = [
      "# my own settings",
      "[Settings]",
      "gtk-font-name=Inter 11",
      "gtk-icon-theme-name = Papirus",
      "# between two keys",
      "gtk-cursor-theme-size=24",
      "gtk-icon-theme-name-fallback=stays",
      "",
      "[Other]",
      "gtk-icon-theme-name=stays too",
      "",
    ].join("\n");
    const after = [
      "# my own settings",
      "[Settings]",
      "gtk-font-name=Inter 11",
      "gtk-icon-theme-name=Fluent-dark",
      "# between two keys",
      "gtk-cursor-theme-size=24",
      "gtk-icon-theme-name-fallback=stays",
      "",
      "[Other]",
      "gtk-icon-theme-name=stays too",
      "",
    ].join("\n");
    expect(withKey(before, "Settings", "gtk-icon-theme-name", "Fluent-dark")).toBe(after);
  });

  it("adds the key after the group's last key, before what leads into the next group", () => {
    const before = "[Settings]\ngtk-font-name=Inter 11\n\n# about the next group\n[Other]\nx=1\n";
    const after =
      "[Settings]\ngtk-font-name=Inter 11\ngtk-icon-theme-name=Fluent-dark\n\n# about the next group\n[Other]\nx=1\n";
    expect(withKey(before, "Settings", "gtk-icon-theme-name", "Fluent-dark")).toBe(after);
  });

  it("adds the group at the end of a file that has none, and makes an empty file", () => {
    expect(withKey("[Other]\nx=1", "Settings", "gtk-icon-theme-name", "Fluent-dark")).toBe(
      "[Other]\nx=1\n\n[Settings]\ngtk-icon-theme-name=Fluent-dark\n",
    );
    expect(withKey("# only a comment\n", "Settings", "gtk-icon-theme-name", "Fluent-dark")).toBe(
      "# only a comment\n\n[Settings]\ngtk-icon-theme-name=Fluent-dark\n",
    );
    expect(withKey("", "Settings", "gtk-icon-theme-name", "Fluent-dark")).toBe(
      "[Settings]\ngtk-icon-theme-name=Fluent-dark\n",
    );
  });

  it("writes the entry a reader obeys when the key is there twice: the last one", () => {
    expect(withKey("[Settings]\nk=a\nk=b\n[Settings]\nz=1\n", "Settings", "k", "c")).toBe(
      "[Settings]\nk=a\nk=c\n[Settings]\nz=1\n",
    );
  });

  it("returns the text as it was when the key already holds the value", () => {
    const text = "[org/gnome/desktop/interface]\nicon-theme='Fluent-dark'\n";
    expect(withKey(text, "org/gnome/desktop/interface", "icon-theme", "'Fluent-dark'")).toBe(text);
  });
});

describe("configHome and toolkitEnv", () => {
  it("is the user's config folder: XDG_CONFIG_HOME when it is absolute, else .config in the home", () => {
    expect(configHome({ HOME: "/home/someone" })).toBe("/home/someone/.config");
    expect(configHome({ HOME: "/home/someone", XDG_CONFIG_HOME: "/data/config" })).toBe("/data/config");
    expect(configHome({ HOME: "/home/someone", XDG_CONFIG_HOME: "relative" })).toBe("/home/someone/.config");
  });

  it("moves an app's GSettings to the keyfile the theme's name is written in", () => {
    const config = join(mkdtempSync(join(tmpdir(), "toolkit-env-")), ".config");
    try {
      expect(toolkitEnv(config)).toEqual({ GSETTINGS_BACKEND: "keyfile" });
    } finally {
      rmSync(dirname(config), { recursive: true, force: true });
    }
  });

  it("leaves GSettings where they are in a home that keeps them in dconf, so none is hidden", () => {
    const config = join(mkdtempSync(join(tmpdir(), "toolkit-env-")), ".config");
    try {
      mkdirSync(join(config, "dconf"), { recursive: true });
      writeFileSync(join(config, "dconf", "user"), "GVariant");
      expect(toolkitEnv(config)).toEqual({});
    } finally {
      rmSync(dirname(config), { recursive: true, force: true });
    }
  });
});

describe("writeToolkitSettings: the icon theme and GTK 3's title bar buttons", () => {
  let config: string;
  let keyfile: string;
  let gtk3: string;
  let gtk4: string;

  beforeEach(() => {
    config = join(mkdtempSync(join(tmpdir(), "toolkit-icons-")), ".config");
    keyfile = join(config, "glib-2.0", "settings", "keyfile");
    gtk3 = join(config, "gtk-3.0", "settings.ini");
    gtk4 = join(config, "gtk-4.0", "settings.ini");
  });
  afterEach(() => {
    jest.restoreAllMocks();
    rmSync(dirname(config), { recursive: true, force: true });
  });

  const put = (file: string, text: string) => {
    mkdirSync(dirname(file), { recursive: true });
    writeFileSync(file, text);
  };
  const read = (file: string) => readFileSync(file, "utf8");
  const both = (name: string) => ({ gtk3: name, gtk4: name });
  /** The group that names a title bar's buttons, as it is added to a keyfile without it. */
  const BUTTONS = "[org/gnome/desktop/wm/preferences]\nbutton-layout='menu:minimize,maximize,close'\n";

  it("makes the three files a toolkit reads the name from, in a home that has none: GTK 3's two and GTK 4's one", () => {
    expect(writeToolkitSettings(config, { gtk3: "Fluent-light", gtk4: "Fluent-dark" })).toEqual([]);
    expect(read(keyfile)).toBe(`[org/gnome/desktop/interface]\nicon-theme='Fluent-light'\n\n${BUTTONS}`);
    expect(read(gtk3)).toBe("[Settings]\ngtk-icon-theme-name=Fluent-light\n");
    expect(read(gtk4)).toBe("[Settings]\ngtk-icon-theme-name=Fluent-dark\n");
  });

  it("keeps the other keys and the comments of each file, and writes only its own", () => {
    put(
      keyfile,
      "# kept by an app\n[org/gnome/desktop/interface]\ncolor-scheme='prefer-dark'\nicon-theme='Adwaita'\n\n[org/gtk/settings/file-chooser]\nshow-hidden=true\n",
    );
    put(gtk3, "# gtk 3, by hand\n[Settings]\ngtk-icon-theme-name=Papirus\ngtk-font-name=Inter 11\n");
    put(gtk4, "[Settings]\n# gtk 4, by hand\ngtk-cursor-theme-size=24\n");
    expect(writeToolkitSettings(config, both("ImbatranimOS-Classic-Dark"))).toEqual([]);
    expect(read(keyfile)).toBe(
      `# kept by an app\n[org/gnome/desktop/interface]\ncolor-scheme='prefer-dark'\nicon-theme='ImbatranimOS-Classic-Dark'\n\n[org/gtk/settings/file-chooser]\nshow-hidden=true\n\n${BUTTONS}`,
    );
    expect(read(gtk3)).toBe(
      "# gtk 3, by hand\n[Settings]\ngtk-icon-theme-name=ImbatranimOS-Classic-Dark\ngtk-font-name=Inter 11\n",
    );
    expect(read(gtk4)).toBe(
      "[Settings]\n# gtk 4, by hand\ngtk-cursor-theme-size=24\ngtk-icon-theme-name=ImbatranimOS-Classic-Dark\n",
    );
  });

  it("puts a new file in the old one's place and never writes into the old one, with nothing left beside it", () => {
    put(gtk4, "[Settings]\ngtk-icon-theme-name=Papirus\n");
    const held = join(dirname(gtk4), "held-open");
    linkSync(gtk4, held);
    writeToolkitSettings(config, both("Fluent-dark"));
    expect(read(gtk4)).toBe("[Settings]\ngtk-icon-theme-name=Fluent-dark\n");
    expect(read(held)).toBe("[Settings]\ngtk-icon-theme-name=Papirus\n");
    expect(readdirSync(dirname(gtk4)).sort()).toEqual(["held-open", "settings.ini"]);
  });

  it("leaves a file alone that names the theme already", () => {
    writeToolkitSettings(config, both("Fluent-dark"));
    const first = [keyfile, gtk3, gtk4].map((file) => statSync(file).ino);
    writeToolkitSettings(config, both("Fluent-dark"));
    expect([keyfile, gtk3, gtk4].map((file) => statSync(file).ino)).toEqual(first);
  });

  it("keeps a file's permissions", () => {
    put(keyfile, "[org/gnome/desktop/interface]\nicon-theme='Adwaita'\n");
    chmodSync(keyfile, 0o600);
    writeToolkitSettings(config, both("Fluent-dark"));
    expect(read(keyfile)).toBe(`[org/gnome/desktop/interface]\nicon-theme='Fluent-dark'\n\n${BUTTONS}`);
    expect(statSync(keyfile).mode & 0o777).toBe(0o600);
  });

  it("names a title bar's three buttons in a home that names its theme already, and in the group's own place", () => {
    put(
      keyfile,
      "[org/gnome/desktop/wm/preferences]\naction-double-click-titlebar='none'\n\n[org/gnome/desktop/interface]\nicon-theme='Fluent-dark'\n",
    );
    writeToolkitSettings(config, both("Fluent-dark"));
    expect(read(keyfile)).toBe(
      "[org/gnome/desktop/wm/preferences]\naction-double-click-titlebar='none'\nbutton-layout='menu:minimize,maximize,close'\n\n[org/gnome/desktop/interface]\nicon-theme='Fluent-dark'\n",
    );
  });

  it.each(["button-layout='close:'", " button-layout = 'close,minimize:' ", "button-layout=''"])(
    "leaves the buttons of a home that has a layout of its own: %j",
    (own) => {
      put(
        keyfile,
        `[org/gnome/desktop/interface]\nicon-theme='Adwaita'\n\n[org/gnome/desktop/wm/preferences]\n${own}\n`,
      );
      writeToolkitSettings(config, both("Fluent-dark"));
      expect(read(keyfile)).toBe(
        `[org/gnome/desktop/interface]\nicon-theme='Fluent-dark'\n\n[org/gnome/desktop/wm/preferences]\n${own}\n`,
      );
    },
  );

  it("takes no comment, no other key and no other group's key for a layout of the home's own", () => {
    const others =
      "[org/gnome/desktop/interface]\nicon-theme='Fluent-dark'\nbutton-layout='close:'\n\n[org/gnome/desktop/wm/preferences]\n#button-layout='close:'\nbutton-layout-before='close:'\n";
    put(keyfile, others);
    writeToolkitSettings(config, both("Fluent-dark"));
    expect(read(keyfile)).toBe(`${others}button-layout='menu:minimize,maximize,close'\n`);
  });

  it("keeps the layout a person chooses while ours is written", () => {
    const theirs =
      "[org/gnome/desktop/interface]\nicon-theme='Fluent-dark'\n\n[org/gnome/desktop/wm/preferences]\nbutton-layout='close:'\n";
    put(keyfile, "[org/gnome/desktop/interface]\nicon-theme='Fluent-dark'\n");
    savedMeanwhile(keyfile, [theirs]);
    expect(writeToolkitSettings(config, both("Fluent-dark"))).toEqual([]);
    expect(read(keyfile)).toBe(theirs);
  });

  it("keeps a byte that is not UTF-8 as it is", () => {
    const comment = Buffer.concat([Buffer.from("# caf"), Buffer.from([0xe9]), Buffer.from("\n")]);
    mkdirSync(dirname(gtk3), { recursive: true });
    writeFileSync(gtk3, Buffer.concat([comment, Buffer.from("[Settings]\ngtk-font-name=Inter 11\n")]));
    writeToolkitSettings(config, both("Fluent-dark"));
    expect(readFileSync(gtk3)).toEqual(
      Buffer.concat([comment, Buffer.from("[Settings]\ngtk-font-name=Inter 11\ngtk-icon-theme-name=Fluent-dark\n")]),
    );
  });

  it("writes through a link to the file it points at, and the link stays", () => {
    const real = join(dirname(config), "dotfiles", "gtk4.ini");
    put(real, "[Settings]\ngtk-font-name=Inter 11\n");
    mkdirSync(dirname(gtk4), { recursive: true });
    symlinkSync(real, gtk4);
    expect(writeToolkitSettings(config, both("Fluent-dark"))).toEqual([]);
    expect(lstatSync(gtk4).isSymbolicLink()).toBe(true);
    expect(read(real)).toBe("[Settings]\ngtk-font-name=Inter 11\ngtk-icon-theme-name=Fluent-dark\n");
    expect(readdirSync(dirname(real))).toEqual(["gtk4.ini"]);
  });

  it("adds the buttons through a link too", () => {
    const real = join(dirname(config), "dotfiles", "keyfile");
    put(real, "[org/gnome/desktop/interface]\nicon-theme='Fluent-dark'\n");
    mkdirSync(dirname(keyfile), { recursive: true });
    symlinkSync(real, keyfile);
    expect(writeToolkitSettings(config, both("Fluent-dark"))).toEqual([]);
    expect(lstatSync(keyfile).isSymbolicLink()).toBe(true);
    expect(read(real)).toBe(`[org/gnome/desktop/interface]\nicon-theme='Fluent-dark'\n\n${BUTTONS}`);
    expect(readdirSync(dirname(real))).toEqual(["keyfile"]);
  });

  it("names a file it could not write and still writes the others", () => {
    mkdirSync(gtk3, { recursive: true });
    const failed = writeToolkitSettings(config, both("Fluent-dark"));
    expect(failed).toHaveLength(1);
    expect(failed[0]).toContain(gtk3);
    expect(read(keyfile)).toBe(`[org/gnome/desktop/interface]\nicon-theme='Fluent-dark'\n\n${BUTTONS}`);
    expect(read(gtk4)).toBe("[Settings]\ngtk-icon-theme-name=Fluent-dark\n");
    expect(readdirSync(dirname(gtk3))).toEqual(["settings.ini"]);
  });

  /** An app that replaces `file` as GLib does, with the next of `texts` each time our copy beside it has been written. */
  const savedMeanwhile = (file: string, texts: string[]) => {
    const write = fs.writeFileSync;
    jest.spyOn(fs, "writeFileSync").mockImplementation((path, data, options) => {
      write(path, data, options);
      const text = dirname(String(path)) === dirname(file) ? texts.shift() : undefined;
      if (text === undefined) return;
      write(join(config, "theirs"), text, { mode: 0o600 });
      fs.renameSync(join(config, "theirs"), file);
    });
  };

  it("keeps what an app saves while the name is written", () => {
    put(keyfile, "[org/gnome/desktop/interface]\nicon-theme='Adwaita'\n");
    chmodSync(keyfile, 0o600);
    savedMeanwhile(keyfile, [
      "[org/gnome/desktop/interface]\nicon-theme='Adwaita'\n\n[org/gtk/settings/file-chooser]\nshow-hidden=true\n",
    ]);
    expect(writeToolkitSettings(config, both("Fluent-dark"))).toEqual([]);
    expect(read(keyfile)).toBe(
      `[org/gnome/desktop/interface]\nicon-theme='Fluent-dark'\n\n[org/gtk/settings/file-chooser]\nshow-hidden=true\n\n${BUTTONS}`,
    );
    expect(statSync(keyfile).mode & 0o777).toBe(0o600);
    expect(readdirSync(dirname(keyfile))).toEqual(["keyfile"]);
  });

  it("keeps a file an app makes while ours is written, an empty one too", () => {
    savedMeanwhile(keyfile, ["[org/gtk/settings/file-chooser]\nshow-hidden=true\n"]);
    expect(writeToolkitSettings(config, both("Fluent-dark"))).toEqual([]);
    expect(read(keyfile)).toBe(
      `[org/gtk/settings/file-chooser]\nshow-hidden=true\n\n[org/gnome/desktop/interface]\nicon-theme='Fluent-dark'\n\n${BUTTONS}`,
    );
    jest.restoreAllMocks();
    rmSync(gtk4);
    savedMeanwhile(gtk4, [""]);
    expect(writeToolkitSettings(config, both("Fluent-dark"))).toEqual([]);
    expect(statSync(gtk4).mode & 0o777).toBe(0o600);
  });

  it("gives up on a file that changes three times, keeps the app's text and still writes the others", () => {
    put(keyfile, "[org/gtk/settings/file-chooser]\nwidth=0\n");
    const theirs = [1, 2, 3, 4].map((width) => `[org/gtk/settings/file-chooser]\nwidth=${width}\n`);
    savedMeanwhile(keyfile, theirs);
    const failed = writeToolkitSettings(config, both("Fluent-dark"));
    expect(failed).toHaveLength(1);
    expect(failed[0]).toContain(keyfile);
    expect(read(keyfile)).toBe("[org/gtk/settings/file-chooser]\nwidth=3\n");
    expect(readdirSync(dirname(keyfile))).toEqual(["keyfile"]);
    expect(read(gtk3)).toBe("[Settings]\ngtk-icon-theme-name=Fluent-dark\n");
    expect(read(gtk4)).toBe("[Settings]\ngtk-icon-theme-name=Fluent-dark\n");
  });

  it("reads a file that stays as it was once more, and writes and renames once", () => {
    for (const file of [keyfile, gtk3, gtk4]) put(file, "# by hand\n");
    const read = jest.spyOn(fs, "readFileSync");
    const write = jest.spyOn(fs, "writeFileSync");
    const rename = jest.spyOn(fs, "renameSync");
    expect(writeToolkitSettings(config, both("Fluent-dark"))).toEqual([]);
    expect(read.mock.calls.filter(([file]) => file === keyfile)).toHaveLength(2);
    expect(write).toHaveBeenCalledTimes(3);
    expect(rename).toHaveBeenCalledTimes(3);
  });

  it("changes only the theme's name in ten changes of the look, byte for byte", () => {
    const parts = {
      [keyfile]: [
        "# é kept\r\n[a/b]\nx = 'y' \n\n[org/gnome/desktop/interface]\nfont-name='Inter 11'\n",
        "\ncursor-size=24\n\n[org/gnome/desktop/wm/preferences]\nbutton-layout='close:'",
      ],
      [gtk3]: ["[Settings]\r\ngtk-font-name=Inter 11\r\n", "\n\n\n# end\t\n[Other]\ngtk-icon-theme-name=mine\n"],
      [gtk4]: ["; first\n[Settings]\n", "\n  gtk-cursor-theme-size = 24  \n\xff\xfe"],
    };
    const entry = (file: string, name: string) =>
      file === keyfile ? `icon-theme='${name}'` : `gtk-icon-theme-name=${name}`;
    for (const [file, [head, tail]] of Object.entries(parts)) {
      mkdirSync(dirname(file), { recursive: true });
      writeFileSync(file, `${head}${entry(file, "Papirus")}${tail}`, "latin1");
    }
    for (let i = 1; i <= 10; i++) {
      expect(writeToolkitSettings(config, both(`Set-${i}`))).toEqual([]);
      for (const [file, [head, tail]] of Object.entries(parts)) {
        expect(readFileSync(file, "latin1")).toBe(`${head}${entry(file, `Set-${i}`)}${tail}`);
        expect(readdirSync(dirname(file))).toHaveLength(1);
      }
    }
  });
});
