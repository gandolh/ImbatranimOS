// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { AppConfig } from "../../../contract";
import type { DesktopItem } from "./desktopFolder";

type Stored = { content: string; modifiedAt: string };

const fs = vi.hoisted(() => ({
  files: new Map<string, Stored>(),
  dirs: new Set<string>(),
  hydrated: true,
  failRead: new Set<string>(),
  puts: [] as string[],
  clock: 0,
}));

function notFound(): Error {
  return Object.assign(new Error("Not Found"), { response: { status: 404 } });
}

vi.mock("../../../lib/axios", () => ({
  api: {
    get: (url: string, opts: { params: { path: string } }) => {
      const { path } = opts.params;
      if (url === "/files") {
        if (!fs.dirs.has(path)) return Promise.reject(notFound());
        const entries = [
          ...[...fs.dirs]
            .filter((d) => d.startsWith(`${path}/`))
            .map((d) => ({ name: d.slice(path.length + 1), path: d, type: "directory", size: 0, modifiedAt: "t0" })),
          ...[...fs.files]
            .filter(([p]) => p.startsWith(`${path}/`))
            .map(([p, f]) => ({
              name: p.slice(path.length + 1),
              path: p,
              type: "file",
              size: f.content.length,
              modifiedAt: f.modifiedAt,
            })),
        ];
        return Promise.resolve({ data: entries });
      }
      if (url === "/files/content") {
        const file = fs.files.get(path);
        if (!file || fs.failRead.has(path)) return Promise.reject(notFound());
        return Promise.resolve({ data: { path, content: file.content } });
      }
      return Promise.resolve({ data: {} });
    },
    post: (url: string, body: { path: string }) => {
      if (url === "/files/directory") fs.dirs.add(body.path);
      return Promise.resolve({ data: {} });
    },
    put: (url: string, body: { path: string; content: string }) => {
      if (url === "/files/content") {
        fs.puts.push(body.path);
        fs.files.set(body.path, { content: body.content, modifiedAt: `t${++fs.clock}` });
      }
      return Promise.resolve({ data: {} });
    },
    delete: () => Promise.resolve({ data: null }),
  },
}));

vi.mock("../../../lib/prefs", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../../../lib/prefs")>()),
  prefsHydrated: () => fs.hydrated,
}));

const {
  addToDesktop,
  desktopItems,
  dragSet,
  folderUnder,
  hasLauncher,
  launcherText,
  launchersToWrite,
  listDesktop,
  moveFailureMessage,
  parseLauncher,
  refreshDesktop,
  syncLaunchers,
  useDesktopFolderStore,
  withLauncherName,
} = await import("./desktopFolder");
const { useDesktopStore } = await import("../../store/desktopStore");

const Icon = () => null;

function app(id: string, name: string): AppConfig {
  return {
    id,
    name,
    description: "",
    meta: [],
    icon: Icon,
    component: () => null,
    multiInstance: false,
    defaultSize: { width: 400, height: 300 },
    minSize: { width: 200, height: 150 },
  };
}

const NOTEPAD = app("notepad", "Notepad");
const TERMINAL = app("terminal", "Terminal");
const FIREFOX = app("linux:firefox", "Firefox");
const PAINT = app("paint", "Paint");

async function settle(apps: readonly AppConfig[]): Promise<void> {
  await refreshDesktop();
  await syncLaunchers(apps);
}

const desktopFiles = () => [...fs.files.keys()].filter((p) => p.startsWith("Desktop/")).sort();

beforeEach(() => {
  fs.files.clear();
  fs.dirs.clear();
  fs.failRead.clear();
  fs.puts = [];
  fs.hydrated = true;
  useDesktopFolderStore.setState({ entries: null, launchers: {} });
  useDesktopStore.setState({ iconPositions: {}, seeded: false, launched: [] });
});

describe("a launcher", () => {
  it("reads Name and X-Imbatranim-App from the Desktop Entry group", () => {
    expect(parseLauncher("[Desktop Entry]\nType=Application\nName=Notepad\nX-Imbatranim-App=notepad\n")).toEqual({
      name: "Notepad",
      app: "notepad",
    });
  });

  it("skips comments, blank lines, localized names and other groups", () => {
    const text = [
      "# made by hand",
      "",
      "[Desktop Entry]",
      "Name[ro]=Notițe",
      "Name = Notes ",
      "  # another comment",
      "X-Imbatranim-App=notepad",
      "Exec=rm -rf ~",
      "",
      "[Desktop Action new-window]",
      "Name=New Window",
      "X-Imbatranim-App=terminal",
    ].join("\r\n");
    expect(parseLauncher(text)).toEqual({ name: "Notes", app: "notepad" });
  });

  it("reads a missing key, or keys outside the Desktop Entry group, as null", () => {
    expect(parseLauncher("[Desktop Entry]\nType=Application\nName=Firefox\nExec=firefox %u\n")).toEqual({
      name: "Firefox",
      app: null,
    });
    expect(parseLauncher("Name=Loose\nX-Imbatranim-App=notepad\n")).toEqual({ name: null, app: null });
    expect(parseLauncher("")).toEqual({ name: null, app: null });
  });

  it("writes one the parser reads back, escaping the name", () => {
    expect(launcherText(NOTEPAD)).toBe("[Desktop Entry]\nType=Application\nName=Notepad\nX-Imbatranim-App=notepad\n");
    const odd = app("linux:org.gnome.TextEditor", " Text\\Editor\nTwo");
    expect(parseLauncher(launcherText(odd))).toEqual({ name: odd.name, app: odd.id });
  });

  it("is renamed by its Name= line alone, keeping comments, other keys and line ends", () => {
    const text = [
      "# made by hand",
      "[Desktop Entry]",
      "Name[ro]=Notițe",
      "Name = Notes ",
      "X-Imbatranim-App=notepad",
      "",
      "[Desktop Action new-window]",
      "Name=New Window",
      "",
    ].join("\r\n");
    const renamed = withLauncherName(text, "My notes");
    expect(renamed).toBe(text.replace("Name = Notes \r\n", "Name=My notes\r\n"));
    expect(parseLauncher(renamed)).toEqual({ name: "My notes", app: "notepad" });
  });

  it("gains a Name= after its group header when it had none, and escapes it", () => {
    const renamed = withLauncherName("[Desktop Entry]\nType=Application\nX-Imbatranim-App=notepad\n", " Two\nlines");
    expect(renamed).toBe("[Desktop Entry]\nName=\\sTwo\\nlines\nType=Application\nX-Imbatranim-App=notepad\n");
    expect(parseLauncher(renamed).name).toBe(" Two\nlines");
  });
});

describe("listing ~/Desktop", () => {
  it("makes the folder when it is missing", async () => {
    expect(await listDesktop()).toEqual([]);
    expect(fs.dirs.has("Desktop")).toBe(true);
  });

  it("lists what is in it", async () => {
    fs.dirs.add("Desktop");
    fs.dirs.add("Desktop/Games");
    fs.files.set("Desktop/notes.txt", { content: "hi", modifiedAt: "t0" });
    const names = (await listDesktop()).map((e) => `${e.type}:${e.name}`);
    expect(names.sort()).toEqual(["directory:Games", "file:notes.txt"]);
  });

  it("reads a launcher once, and again only when it changes", async () => {
    fs.dirs.add("Desktop");
    fs.files.set("Desktop/notepad.desktop", { content: launcherText(NOTEPAD), modifiedAt: "t0" });
    await refreshDesktop();
    const first = useDesktopFolderStore.getState();
    await refreshDesktop();
    expect(useDesktopFolderStore.getState()).toBe(first);

    fs.files.set("Desktop/notepad.desktop", { content: launcherText(TERMINAL), modifiedAt: "t9" });
    await refreshDesktop();
    expect(useDesktopFolderStore.getState().launchers["Desktop/notepad.desktop"]?.app).toBe("terminal");
  });
});

describe("seeding", () => {
  it("writes one launcher per app the desktop shows, and records it", async () => {
    await settle([NOTEPAD, TERMINAL, FIREFOX]);
    expect(desktopFiles()).toEqual([
      "Desktop/linux-firefox.desktop",
      "Desktop/notepad.desktop",
      "Desktop/terminal.desktop",
    ]);
    expect(fs.files.get("Desktop/linux-firefox.desktop")?.content).toBe(launcherText(FIREFOX));
    expect(useDesktopStore.getState()).toMatchObject({
      seeded: true,
      launched: ["notepad", "terminal", "linux:firefox"],
    });
    expect(useDesktopFolderStore.getState().entries).toHaveLength(3);
  });

  it("runs once: a second run writes nothing", async () => {
    await settle([NOTEPAD, TERMINAL]);
    fs.puts = [];
    await settle([NOTEPAD, TERMINAL]);
    expect(fs.puts).toEqual([]);
  });

  it("does not write a launcher the owner deleted", async () => {
    await settle([NOTEPAD, TERMINAL]);
    fs.files.delete("Desktop/notepad.desktop");
    await settle([NOTEPAD, TERMINAL]);
    expect(desktopFiles()).toEqual(["Desktop/terminal.desktop"]);
  });

  it("gives a new app a launcher once", async () => {
    await settle([NOTEPAD]);
    await settle([NOTEPAD, PAINT]);
    expect(desktopFiles()).toEqual(["Desktop/notepad.desktop", "Desktop/paint.desktop"]);
    fs.files.delete("Desktop/paint.desktop");
    fs.puts = [];
    await settle([NOTEPAD, PAINT]);
    expect(fs.puts).toEqual([]);
    expect(useDesktopStore.getState().launched).toEqual(["notepad", "paint"]);
  });

  it("remembers an app a launcher already names, under any file name", async () => {
    fs.dirs.add("Desktop");
    fs.files.set("Desktop/My notes.desktop", { content: launcherText(NOTEPAD), modifiedAt: "t0" });
    await settle([NOTEPAD]);
    expect(fs.puts).toEqual([]);
    expect(useDesktopStore.getState().launched).toEqual(["notepad"]);
  });

  it("picks a free name when the launcher's name is taken", async () => {
    fs.dirs.add("Desktop");
    fs.files.set("Desktop/notepad.desktop", { content: "[Desktop Entry]\nName=Mine\n", modifiedAt: "t0" });
    await settle([NOTEPAD]);
    expect(fs.puts).toEqual(["Desktop/notepad-2.desktop"]);
  });

  it("writes nothing before the server's copy of the desktop store is read", async () => {
    fs.hydrated = false;
    await settle([NOTEPAD]);
    expect(fs.puts).toEqual([]);
    expect(useDesktopStore.getState().seeded).toBe(false);
  });

  it("seeds beside a hidden desktop entry, which it never reads", async () => {
    fs.dirs.add("Desktop");
    fs.files.set("Desktop/.old.desktop", { content: launcherText(TERMINAL), modifiedAt: "t0" });
    await settle([NOTEPAD]);
    expect(fs.puts).toEqual(["Desktop/notepad.desktop"]);
    expect(useDesktopFolderStore.getState().launchers["Desktop/.old.desktop"]).toBeUndefined();
  });

  it("writes nothing while a launcher in the folder can't be read", async () => {
    fs.dirs.add("Desktop");
    fs.files.set("Desktop/notes.desktop", { content: launcherText(NOTEPAD), modifiedAt: "t0" });
    fs.failRead.add("Desktop/notes.desktop");
    await settle([NOTEPAD]);
    expect(fs.puts).toEqual([]);
  });

  it("plans from the record alone", () => {
    const plan = launchersToWrite({
      apps: [NOTEPAD, TERMINAL, PAINT],
      entries: [],
      launchers: { "Desktop/x.desktop": { name: "X", app: "terminal" } },
      launched: ["notepad"],
    });
    expect(plan.write.map((w) => w.fileName)).toEqual(["paint.desktop"]);
    expect(plan.covered).toEqual(["terminal"]);
  });
});

describe("Add to desktop", () => {
  it("writes the app's launcher and lists the folder again", async () => {
    await settle([]);
    expect(hasLauncher(useDesktopFolderStore.getState(), "paint")).toBe(false);
    await addToDesktop(PAINT);
    expect(desktopFiles()).toEqual(["Desktop/paint.desktop"]);
    expect(hasLauncher(useDesktopFolderStore.getState(), "paint")).toBe(true);
    expect(useDesktopStore.getState().launched).toEqual(["paint"]);
  });
});

describe("what the desktop draws", () => {
  const entry = (name: string, type: "file" | "directory" = "file") => ({
    name,
    path: `Desktop/${name}`,
    type,
    size: 1,
    modifiedAt: "t0",
  });

  it("draws launchers in app order, then folders, then files, and hides dotfiles", () => {
    const items = desktopItems(
      [
        entry("notes.txt"),
        entry("terminal.desktop"),
        entry("Games", "directory"),
        entry(".hidden"),
        entry("n.desktop"),
      ],
      {
        "Desktop/terminal.desktop": { name: null, app: "terminal" },
        "Desktop/n.desktop": { name: "My Notepad", app: "notepad" },
      },
      [NOTEPAD, TERMINAL],
    );
    expect(items.map((i) => [i.kind, i.key, i.label])).toEqual([
      ["launcher", "n.desktop", "My Notepad"],
      ["launcher", "terminal.desktop", "Terminal"],
      ["folder", "Games", "Games"],
      ["file", "notes.txt", "notes.txt"],
    ]);
  });

  it("hides a launcher it can't open, and opens a retired app's successor", () => {
    const items = desktopItems(
      [
        entry("bare.desktop"),
        entry("gone.desktop"),
        entry("paint.desktop"),
        entry("unread.desktop"),
        entry("markdown-editor.desktop"),
      ],
      {
        "Desktop/bare.desktop": { name: "Bare", app: null },
        "Desktop/gone.desktop": { name: "Gone", app: "uninstalled-app" },
        "Desktop/paint.desktop": { name: "Paint", app: "paint" },
        "Desktop/markdown-editor.desktop": { name: "Markdown Editor", app: "markdown-editor" },
      },
      [NOTEPAD, TERMINAL],
    );
    expect(items.map((i) => [i.key, i.kind === "launcher" ? i.app.id : null])).toEqual([
      ["markdown-editor.desktop", "notepad"],
    ]);
  });
});

describe("dropping icons on a folder", () => {
  const folder = (key: string): DesktopItem => ({ kind: "folder", key, path: `Desktop/${key}`, label: key });
  const file = (key: string): DesktopItem => ({ kind: "file", key, path: `Desktop/${key}`, label: key });
  const items = [file("a.txt"), folder("Tools"), folder("Games")];
  const positions = { "a.txt": { x: 0, y: 0 }, Tools: { x: 80, y: 0 }, Games: { x: 160, y: 0 } };

  it("finds the folder under the pointer", () => {
    expect(folderUnder({ x: 100, y: 40 }, items, positions, new Set(["a.txt"]))?.key).toBe("Tools");
  });

  it("finds none off a folder, or on a file's tile", () => {
    expect(folderUnder({ x: 40, y: 40 }, items, positions, new Set(["a.txt"]))).toBeNull();
    expect(folderUnder({ x: 100, y: 300 }, items, positions, new Set(["a.txt"]))).toBeNull();
  });

  it("never drops a folder on itself", () => {
    expect(folderUnder({ x: 100, y: 40 }, items, positions, new Set(["Tools"]))).toBeNull();
  });

  it("moves the whole selection when the dragged icon is in it", () => {
    expect(dragSet("a.txt", new Set(["a.txt", "Games"]))).toEqual(["a.txt", "Games"]);
    expect(dragSet("a.txt", new Set(["Games"]))).toEqual(["a.txt"]);
  });

  it("drops the position record of an item that left", async () => {
    const { useDesktopStore } = await import("../../store/desktopStore");
    useDesktopStore.setState({ iconPositions: { "a.txt": { x: 1, y: 2, pinned: true }, "b.txt": { x: 3, y: 4 } } });
    useDesktopStore.getState().forgetIcons(["a.txt"]);
    expect(Object.keys(useDesktopStore.getState().iconPositions)).toEqual(["b.txt"]);
  });

  it("words a failed move as Files does", () => {
    expect(moveFailureMessage([], 3)).toBeNull();
    expect(moveFailureMessage(["a.txt"], 1)).toBe("Could not move \u201ca.txt\u201d.");
    expect(moveFailureMessage(["a.txt"], 3)).toBe("Could not move 1 of 3 items.");
  });
});
