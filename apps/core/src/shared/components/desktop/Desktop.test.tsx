// @vitest-environment jsdom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi, type MockInstance } from "vitest";
import type { AppConfig } from "../../../contract";
import { fileClipboard, queryClient } from "@imbatranim/ui";
import { useNotificationStore } from "../../store/notificationStore";

Element.prototype.getAnimations ??= () => [];

const ctl = vi.hoisted(() => ({
  apps: [] as AppConfig[],
  files: {} as Record<string, string | null>,
  templates: null as string[] | null,
  opened: [] as unknown[][],
  calls: [] as unknown[][],
  refuse: [] as string[],
  prefs: null as Record<string, string> | null,
}));

vi.mock("../../registry/enabledApps", () => ({
  useEnabledApps: () => ctl.apps,
  getEnabledApps: () => ctl.apps,
  NON_DISABLEABLE: new Set<string>(),
}));

vi.mock("../../../lib/axios", () => ({
  api: {
    post: vi.fn((...args: unknown[]) => {
      ctl.calls.push(["post", ...args]);
      const body = args[1] as { to?: string } | undefined;
      if (body?.to && ctl.refuse.includes(body.to)) return Promise.reject(new Error("Destination already exists"));
      return Promise.resolve({ data: {} });
    }),
    put: vi.fn((...args: unknown[]) => {
      ctl.calls.push(["put", ...args]);
      return Promise.resolve({ data: {} });
    }),
    delete: vi.fn((...args: unknown[]) => {
      ctl.calls.push(["delete", ...args]);
      return Promise.resolve({ data: {} });
    }),
    get: vi.fn((url: string, opts?: { params?: { path?: string } }) => {
      if (url === "/prefs" && ctl.prefs) return Promise.resolve({ data: ctl.prefs });
      if (url === "/files" && opts?.params?.path === "Templates") {
        if (ctl.templates === null)
          return Promise.reject(Object.assign(new Error("404"), { response: { status: 404 } }));
        return Promise.resolve({
          data: ctl.templates.map((name) => ({
            name,
            path: `Templates/${name}`,
            type: "file",
            size: 0,
            modifiedAt: "",
          })),
        });
      }
      if (url === "/files") {
        return Promise.resolve({
          data: Object.entries(ctl.files).map(([name, content]) => ({
            name,
            path: `Desktop/${name}`,
            type: content === null ? "directory" : "file",
            size: content?.length ?? 0,
            modifiedAt: "2026-12-04T10:00:00Z",
          })),
        });
      }
      if (url === "/files/content") {
        const name = opts?.params?.path?.slice("Desktop/".length) ?? "";
        return Promise.resolve({ data: { content: ctl.files[name] ?? "" } });
      }
      return Promise.reject(new Error("offline"));
    }),
  },
}));

vi.mock("../../intents/openApp", () => ({
  openApp: (...args: unknown[]) => {
    ctl.opened.push(args);
    return "";
  },
}));

vi.mock("../../registry/associations", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../../registry/associations")>()),
  resolveOpener: (name: string) =>
    name.endsWith(".txt")
      ? { appId: "notepad", reason: "declared" }
      : name.endsWith(".docx")
        ? { appId: "office-docs", reason: "declared" }
        : { appId: "", reason: "none" },
}));

globalThis.ResizeObserver ??= class {
  observe() {}
  unobserve() {}
  disconnect() {}
} as unknown as typeof ResizeObserver;

const { Desktop } = await import("./Desktop");
const { launcherText, useDesktopFolderStore } = await import("./desktopFolder");
const { useDesktopStore } = await import("../../store/desktopStore");
const { useWindowStore } = await import("../../store/windowStore");
const { hydratePrefs, resetPrefsForTest } = await import("../../../lib/prefs");
const { rehydrateDotfileStores } = await import("../../store/dotfiles");
const { overlaps } = await import("./layoutIcons");

const Icon = () => null;

function app(id: string, name: string, desktopLayer?: AppConfig["desktopLayer"]): AppConfig {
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
    desktopLayer,
  };
}

function BrokenLayer(): never {
  throw new Error("notes store unreadable");
}

const NotesLayer = () => <div data-testid="notes-layer">a note</div>;

let container: HTMLDivElement;
let root: Root;
let consoleError: MockInstance<typeof console.error>;

beforeEach(() => {
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container, { onCaughtError: () => {} });
  useNotificationStore.setState({ notifications: [], toasts: [] });
  useDesktopFolderStore.setState({ entries: null, launchers: {} });
  ctl.files = {};
  ctl.templates = null;
  ctl.opened = [];
  ctl.calls = [];
  ctl.refuse = [];
  ctl.prefs = null;
  consoleError = vi.spyOn(console, "error").mockImplementation(() => {});
});

afterEach(() => {
  act(() => {
    root.unmount();
  });
  container.remove();
  consoleError.mockRestore();
});

const mount = async (): Promise<void> => {
  await act(async () => {
    root.render(<Desktop wallpaper="plain" />);
    await new Promise((r) => setTimeout(r, 0));
  });
};

const icon = (label: string) => container.querySelector<HTMLElement>(`[role=button][aria-label="${label}"]`);

describe("desktop layers", () => {
  it("draws a layer that renders", async () => {
    ctl.apps = [app("sticky-notes", "Sticky Notes", NotesLayer)];
    await mount();
    expect(container.querySelector('[data-testid="notes-layer"]')?.textContent).toBe("a note");
    expect(useNotificationStore.getState().notifications).toHaveLength(0);
  });

  it("hides a layer that throws, keeps the desktop and the other layers, and says so once", async () => {
    ctl.apps = [app("broken-notes", "Broken Notes", BrokenLayer), app("sticky-notes", "Sticky Notes", NotesLayer)];
    ctl.files = { "broken-notes.desktop": launcherText(ctl.apps[0]) };
    await mount();
    expect(container.querySelectorAll('[data-testid="notes-layer"]')).toHaveLength(1);
    expect(icon("Broken Notes")).not.toBeNull();

    const notices = useNotificationStore.getState().notifications;
    expect(notices).toHaveLength(1);
    expect(notices[0]).toMatchObject({
      title: "Broken Notes stopped working on the desktop.",
      appId: "broken-notes",
      level: "error",
    });

    await mount();
    expect(useNotificationStore.getState().notifications).toHaveLength(1);
  });
});

describe("the Desktop folder on the desktop", () => {
  const dblclick = (el: HTMLElement | null) =>
    act(() => void el?.dispatchEvent(new MouseEvent("dblclick", { bubbles: true })));

  it("draws launchers, folders and files, and opens each the way it decided", async () => {
    ctl.apps = [app("notepad", "Notepad"), app("terminal", "Terminal")];
    ctl.files = {
      "notepad.desktop": launcherText(ctl.apps[0]),
      Games: null,
      "notes.txt": "hi",
      "blob.bin": "?",
      "stray.desktop": "[Desktop Entry]\nName=Stray\nExec=rm -rf ~\n",
    };
    await mount();

    expect(
      [...container.querySelectorAll("[role=button][aria-label]")].map((e) => e.getAttribute("aria-label")),
    ).toEqual(["Notepad", "Games", "blob.bin", "notes.txt"]);

    dblclick(icon("Notepad"));
    dblclick(icon("Games"));
    dblclick(icon("notes.txt"));
    dblclick(icon("blob.bin"));
    expect(ctl.opened).toEqual([
      ["notepad"],
      ["file-manager", { navigatePath: "Desktop/Games", root: "home" }],
      ["notepad", { openPath: "Desktop/notes.txt", root: "home" }],
      ["file-manager", { navigatePath: "Desktop", root: "home" }],
    ]);
  });

  it("hides a launcher whose app is turned off", async () => {
    ctl.apps = [app("notepad", "Notepad")];
    ctl.files = { "terminal.desktop": launcherText(app("terminal", "Terminal")) };
    await mount();
    expect(icon("Terminal")).toBeNull();
  });
});

describe("a desktop whose saved settings are damaged", () => {
  const pinned = { x: 648, y: 320, pinned: true };
  const notepad = app("notepad", "Notepad");
  const terminal = app("terminal", "Terminal");

  async function openWith(state: unknown) {
    ctl.apps = [notepad, terminal];
    ctl.prefs = { "desktop-storage": JSON.stringify({ state, version: 2 }) };
    await hydratePrefs();
    await rehydrateDotfileStores();
    await mount();
    await act(async () => new Promise((r) => setTimeout(r, 0)));
  }

  afterEach(() => {
    resetPrefsForTest();
    localStorage.clear();
  });

  const both = { "notepad.desktop": launcherText(notepad), "terminal.desktop": launcherText(terminal) };

  it("opens with the good icon where it was when another's position is null", async () => {
    ctl.files = both;
    const iconPositions = { "notepad.desktop": pinned, "terminal.desktop": null };
    await openWith({ iconPositions, seeded: true, launched: ["notepad", "terminal"] });
    expect(icon("Notepad")?.style.transform).toBe("translateX(648px) translateY(320px)");
    expect(icon("Terminal")).not.toBeNull();
  });

  it("notes the launchers there are when what was launched is null", async () => {
    ctl.files = both;
    await openWith({ iconPositions: { "notepad.desktop": pinned }, seeded: true, launched: null });
    expect(icon("Notepad")?.style.transform).toBe("translateX(648px) translateY(320px)");
    expect(useDesktopStore.getState().launched).toEqual(["notepad", "terminal"]);
  });

  it("does not put a removed launcher back when the positions are damaged", async () => {
    ctl.files = { "notepad.desktop": launcherText(notepad) };
    await openWith({ iconPositions: null, seeded: true, launched: ["notepad", "terminal"] });
    expect(icon("Notepad")).not.toBeNull();
    expect(ctl.calls.filter(([, url]) => String(url).startsWith("/files"))).toEqual([]);
    expect(useDesktopStore.getState()).toMatchObject({ seeded: true, launched: ["notepad", "terminal"] });
  });
});

describe("the desktop's menus", () => {
  const settle = () => act(async () => new Promise((r) => setTimeout(r, 150)));
  const menuRows = () =>
    [...document.querySelectorAll<HTMLElement>('[role="menu"]')].map((menu) =>
      [...menu.querySelectorAll<HTMLElement>('[role="menuitem"], [role="menuitemcheckbox"]')].map(
        (r) => r.textContent ?? "",
      ),
    );
  const row = (label: string) =>
    [...document.querySelectorAll<HTMLElement>('[role="menuitem"]')].find((r) => r.textContent === label);
  const rightClick = (el: Element, x = 200, y = 200) =>
    act(() => {
      el.dispatchEvent(new MouseEvent("contextmenu", { bubbles: true, cancelable: true, clientX: x, clientY: y }));
    });
  const background = () => container.querySelector<HTMLElement>(".absolute.inset-0")!;
  const openSubmenu = async (label: string) => {
    act(() => row(label)!.focus());
    act(() => {
      row(label)!.dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowRight", bubbles: true }));
    });
    await settle();
  };
  const field = () => document.querySelector<HTMLInputElement>('[role="dialog"] input')!;
  const answer = async (value: string, button: string) => {
    act(() => {
      const input = field();
      const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!;
      setter.call(input, value);
      input.dispatchEvent(new Event("input", { bubbles: true }));
    });
    await act(async () => {
      [...document.querySelectorAll<HTMLButtonElement>('[role="dialog"] button')]
        .find((b) => b.textContent === button)!
        .click();
      await new Promise((r) => setTimeout(r, 50));
    });
  };
  const press = (key: string, target: EventTarget = document.body) =>
    act(() => {
      target.dispatchEvent(new KeyboardEvent("keydown", { key, bubbles: true, cancelable: true }));
    });

  it("puts New first, then Open in Files and Change wallpaper", async () => {
    ctl.apps = [app("notepad", "Notepad")];
    await mount();
    rightClick(background());
    await settle();
    expect(menuRows()[0]).toEqual(["New", "Paste", "Open in Files", "Change wallpaper"]);
    act(() => row("Open in Files")!.click());
    expect(ctl.opened).toEqual([["file-manager", { navigatePath: "Desktop", root: "home" }]]);
  });

  it("ends with Full screen where the page may go full screen, and asks for it from the row", async () => {
    const requestFullscreen = vi.fn(() => Promise.resolve());
    Object.defineProperty(document, "fullscreenEnabled", { configurable: true, value: true });
    Object.defineProperty(document.documentElement, "requestFullscreen", {
      configurable: true,
      value: requestFullscreen,
    });
    try {
      ctl.apps = [app("notepad", "Notepad")];
      await mount();
      rightClick(background());
      await settle();
      expect(menuRows()[0]).toEqual(["New", "Paste", "Open in Files", "Change wallpaper", "Full screen"]);
      act(() => row("Full screen")!.click());
      expect(requestFullscreen).toHaveBeenCalledTimes(1);
    } finally {
      Reflect.deleteProperty(document, "fullscreenEnabled");
      Reflect.deleteProperty(document.documentElement, "requestFullscreen");
    }
  });

  it("offers the types an app opens and the owner's templates under New", async () => {
    ctl.apps = [app("notepad", "Notepad")];
    ctl.templates = ["Invoice.docx"];
    await mount();
    rightClick(background());
    await settle();
    await openSubmenu("New");
    expect(menuRows()[1]).toEqual(["Folder…", "Text document", "Document", "Invoice", "Empty file…"]);
  });

  it("makes a folder in ~/Desktop under the name given, and leaves it closed", async () => {
    ctl.apps = [app("notepad", "Notepad")];
    ctl.files = { "New folder": null };
    await mount();
    rightClick(background());
    await settle();
    await openSubmenu("New");
    act(() => row("Folder…")!.click());
    await settle();
    expect(field().value).toBe("New folder 2");
    expect([field().selectionStart, field().selectionEnd]).toEqual([0, 12]);
    await answer("Projects", "Create");
    expect(ctl.calls).toContainEqual(["post", "/files/directory", { root: "home", path: "Desktop/Projects" }]);
    expect(ctl.opened).toEqual([]);
  });

  it("makes an empty text document and opens it in its app", async () => {
    ctl.apps = [app("notepad", "Notepad")];
    await mount();
    rightClick(background());
    await settle();
    await openSubmenu("New");
    act(() => row("Text document")!.click());
    await settle();
    expect(field().value).toBe("New text document.txt");
    await answer("todo.txt", "Create");
    const upload = ctl.calls.find((c) => c[0] === "post" && c[1] === "/files/upload");
    const form = upload?.[2] as FormData;
    expect([form.get("root"), form.get("path")]).toEqual(["home", "Desktop/todo.txt"]);
    expect([(form.get("file") as File).name, (form.get("file") as File).size]).toEqual(["todo.txt", 0]);
    expect(ctl.calls.some((c) => c[1] === "/files/content")).toBe(false);
    expect(ctl.opened).toEqual([["notepad", { openPath: "Desktop/todo.txt", root: "home" }]]);
  });

  it("copies a template into ~/Desktop and opens the copy", async () => {
    ctl.apps = [app("notepad", "Notepad")];
    ctl.templates = ["Invoice.docx"];
    await mount();
    rightClick(background());
    await settle();
    await openSubmenu("New");
    act(() => row("Invoice")!.click());
    await settle();
    expect(field().value).toBe("Invoice.docx");
    await answer("March.docx", "Create");
    expect(ctl.calls).toContainEqual([
      "post",
      "/files/copy",
      { root: "home", from: "Templates/Invoice.docx", to: "Desktop/March.docx" },
    ]);
    expect(ctl.opened).toEqual([["office-docs", { openPath: "Desktop/March.docx", root: "home" }]]);
  });

  it("offers Rename… and Move to Trash on an icon", async () => {
    ctl.apps = [app("notepad", "Notepad")];
    ctl.files = { "notes.txt": "hi" };
    await mount();
    rightClick(icon("notes.txt")!);
    await settle();
    expect(menuRows()[0]).toEqual(["Open", "Cut", "Copy", "Rename…", "Move to", "Move to Trash", "Auto-arrange icons"]);
  });

  it("Move to lists the folders and moves the item with the keyboard", async () => {
    ctl.apps = [app("notepad", "Notepad")];
    ctl.files = { "notes.txt": "hi", Tools: null, Games: null };
    await mount();
    rightClick(icon("notes.txt")!);
    await settle();
    await openSubmenu("Move to");
    expect(menuRows()[1]).toEqual(["Games", "Tools"]);
    act(() => {
      row("Tools")!.focus();
      row("Tools")!.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true, cancelable: true }));
    });
    await settle();
    expect(ctl.calls).toContainEqual([
      "post",
      "/files/move",
      { root: "home", from: "Desktop/notes.txt", to: "Desktop/Tools/notes.txt" },
    ]);
  });

  it("Move to leaves out a selected folder and names a clash in one notice", async () => {
    ctl.apps = [app("notepad", "Notepad")];
    ctl.files = { "notes.txt": "hi", "plans.txt": "x", Tools: null, Games: null };
    ctl.refuse = ["Desktop/Tools/plans.txt"];
    await mount();
    act(() => icon("notes.txt")!.click());
    act(() => {
      icon("plans.txt")!.dispatchEvent(new MouseEvent("click", { bubbles: true, ctrlKey: true }));
    });
    rightClick(icon("notes.txt")!);
    await settle();
    await openSubmenu("Move to");
    act(() => row("Tools")!.click());
    await settle();
    expect(ctl.calls.filter((c) => c[1] === "/files/move")).toHaveLength(2);
    expect(useNotificationStore.getState().notifications).toHaveLength(1);
    expect(useNotificationStore.getState().notifications[0]).toMatchObject({
      title: "Could not move 1 of 2 items.",
    });
  });

  it("Move to names a single clash", async () => {
    ctl.apps = [app("notepad", "Notepad")];
    ctl.files = { "notes.txt": "hi", Tools: null };
    ctl.refuse = ["Desktop/Tools/notes.txt"];
    await mount();
    rightClick(icon("notes.txt")!);
    await settle();
    await openSubmenu("Move to");
    act(() => row("Tools")!.click());
    await settle();
    expect(useNotificationStore.getState().notifications[0]).toMatchObject({
      title: "Could not move \u201cnotes.txt\u201d.",
    });
  });

  it("F2 renames a launcher's Name= and keeps its file name", async () => {
    ctl.apps = [app("notepad", "Notepad")];
    ctl.files = {
      "notepad.desktop": "[Desktop Entry]\n# mine\nType=Application\nName=Notepad\nX-Imbatranim-App=notepad\n",
    };
    await mount();
    act(() => icon("Notepad")!.click());
    press("F2", icon("Notepad")!);
    await settle();
    expect(field().value).toBe("Notepad");
    await answer("Notes", "Rename");
    expect(ctl.calls).toContainEqual([
      "put",
      "/files/content",
      {
        root: "home",
        path: "Desktop/notepad.desktop",
        content: "[Desktop Entry]\n# mine\nType=Application\nName=Notes\nX-Imbatranim-App=notepad\n",
      },
    ]);
    expect(ctl.calls.some((c) => c[1] === "/files/move")).toBe(false);
  });

  it("F2 renames a file with a move, and refuses a name another item has", async () => {
    ctl.apps = [app("notepad", "Notepad")];
    ctl.files = { "notes.txt": "hi", "plans.txt": "x" };
    await mount();
    act(() => {
      icon("notes.txt")!.dispatchEvent(new PointerEvent("pointerdown", { bubbles: true }));
      icon("notes.txt")!.click();
    });
    press("F2");
    await settle();
    expect([field().selectionStart, field().selectionEnd]).toEqual([0, 5]);
    await answer("plans.txt", "Rename");
    expect(ctl.calls.some((c) => c[1] === "/files/move")).toBe(false);
    expect(useNotificationStore.getState().notifications[0]).toMatchObject({
      title: '"plans.txt" already exists here.',
    });

    act(() => {
      icon("notes.txt")!.dispatchEvent(new PointerEvent("pointerdown", { bubbles: true }));
      icon("notes.txt")!.click();
    });
    press("F2");
    await settle();
    await answer("ideas.txt", "Rename");
    expect(ctl.calls).toContainEqual([
      "post",
      "/files/move",
      { root: "home", from: "Desktop/notes.txt", to: "Desktop/ideas.txt" },
    ]);
  });

  it("Delete moves the selected items to the Trash", async () => {
    ctl.apps = [app("notepad", "Notepad")];
    ctl.files = { "notes.txt": "hi", Games: null };
    await mount();
    act(() => icon("notes.txt")!.click());
    act(() => {
      icon("Games")!.dispatchEvent(new MouseEvent("click", { bubbles: true, ctrlKey: true }));
    });
    press("Delete", icon("Games")!);
    await settle();
    expect(ctl.calls.filter((c) => c[0] === "delete")).toEqual([
      ["delete", "/files", { params: { root: "home", path: "Desktop/Games", trash: "1" } }],
      ["delete", "/files", { params: { root: "home", path: "Desktop/notes.txt", trash: "1" } }],
    ]);
    expect(useNotificationStore.getState().notifications[0]).toMatchObject({ title: "Moved 2 items to Trash" });
  });

  describe("copy, cut and paste", () => {
    const NOTES = { name: "notes.txt", path: "Desktop/notes.txt" };
    const held = () => fileClipboard.get();
    const sent = () => ctl.calls.filter((c) => c[0] === "post" && String(c[1]).startsWith("/files/"));
    const said = () => useNotificationStore.getState().notifications[0]?.title;
    const key = (letter: string, target: EventTarget = document.body, more: KeyboardEventInit = {}) => {
      const e = new KeyboardEvent("keydown", { key: letter, ctrlKey: true, bubbles: true, cancelable: true, ...more });
      act(() => void target.dispatchEvent(e));
      return e.defaultPrevented;
    };
    const pressOn = (el: Element) =>
      act(() => void el.dispatchEvent(new PointerEvent("pointerdown", { bubbles: true, button: 1 })));

    beforeEach(async () => {
      fileClipboard.clear();
      ctl.apps = [app("notepad", "Notepad")];
      ctl.files = { "notes.txt": "hi", Games: null };
      await mount();
      act(() => icon("notes.txt")!.click());
    });

    it("the icon's menu holds every selected item, and Paste in the background's menu puts them here", async () => {
      rightClick(background());
      await settle();
      expect(row("Paste")!.getAttribute("aria-disabled")).toBe("true");
      act(() => void icon("Games")!.dispatchEvent(new MouseEvent("click", { bubbles: true, ctrlKey: true })));
      rightClick(icon("notes.txt")!);
      await settle();
      act(() => row("Copy 2 items")!.click());
      expect(held()).toEqual({
        root: "home",
        mode: "copy",
        entries: [{ name: "Games", path: "Desktop/Games" }, NOTES],
      });
      rightClick(background());
      await settle();
      act(() => row("Paste")!.click());
      await settle();
      expect(sent()).toEqual([
        ["post", "/files/copy", { root: "home", from: "Desktop/Games", to: "Desktop/Games", numbered: true }],
        ["post", "/files/copy", { root: "home", from: NOTES.path, to: NOTES.path, numbered: true }],
      ]);
      expect(held()?.entries).toHaveLength(2);
    });

    it("Ctrl+C, Ctrl+X and Ctrl+V work on an icon, and Ctrl+V on the desktop with none selected", async () => {
      expect(key("c", icon("notes.txt")!)).toBe(true);
      expect(held()).toEqual({ root: "home", mode: "copy", entries: [NOTES] });
      expect(key("X", icon("notes.txt")!)).toBe(true);
      expect(held()).toEqual({ root: "home", mode: "cut", entries: [NOTES] });
      fileClipboard.hold("home", "copy", [{ name: "a.txt", path: "docs/a.txt" }]);
      press("Escape");
      expect(container.querySelector('[role=button][aria-pressed="true"]')).toBeNull();
      pressOn(background());
      expect(key("c")).toBe(false);
      expect(key("v")).toBe(true);
      await settle();
      expect(sent()).toEqual([["post", "/files/copy", { root: "home", from: "docs/a.txt", to: "Desktop/a.txt" }]]);
    });

    it.each([
      ["a text field", () => document.createElement("input")],
      ["a text area", () => document.createElement("textarea")],
      ["a window", () => Object.assign(document.createElement("div"), { tabIndex: 0 })],
    ])("the keys stay with %s", async (_what, make) => {
      fileClipboard.hold("home", "copy", [NOTES]);
      const before = held();
      const el = make();
      document.body.appendChild(el);
      pressOn(background());
      for (const letter of ["c", "x", "v"]) expect(key(letter, el)).toBe(false);
      pressOn(el);
      for (const letter of ["c", "x", "v"]) expect(key(letter)).toBe(false);
      await settle();
      el.remove();
      expect(held()).toBe(before);
      expect(sent()).toEqual([]);
    });

    it("a window that opened in front has the keys, though the icon still has the focus", async () => {
      const it = icon("notes.txt")!;
      pressOn(it);
      act(() => it.focus());
      expect(key("c", it)).toBe(true);
      const size = { width: 400, height: 300 };
      let id = "";
      act(() => {
        id = useWindowStore.getState().openWindow("some-app", "Writer", size, size);
      });
      expect(document.activeElement).toBe(it);
      for (const letter of ["c", "x", "v"]) expect(key(letter, it)).toBe(false);
      press("Delete", it);
      press("F2", it);
      await settle();
      expect(ctl.calls.filter((c) => c[0] === "delete")).toEqual([]);
      expect(document.querySelector('[role="dialog"] input')).toBeNull();
      pressOn(it);
      expect(key("v", it)).toBe(true);
      await settle();
      expect(sent()).toHaveLength(1);
      act(() => useWindowStore.getState().closeWindow(id));
    });

    it("leaves Ctrl+Shift+V and Ctrl+Alt+C alone", () => {
      expect(key("v", icon("notes.txt")!, { shiftKey: true })).toBe(false);
      expect(key("c", icon("notes.txt")!, { altKey: true })).toBe(false);
      expect(held()).toBeNull();
    });

    it("a cut is moved once, though it is pasted twice, and Files reads both folders again", async () => {
      const read = vi.spyOn(queryClient, "invalidateQueries");
      fileClipboard.hold("home", "cut", [{ name: "a.txt", path: "docs/a.txt" }]);
      pressOn(background());
      key("v");
      key("v");
      await settle();
      key("v");
      await settle();
      expect(sent()).toEqual([["post", "/files/move", { root: "home", from: "docs/a.txt", to: "Desktop/a.txt" }]]);
      expect(held()).toBeNull();
      expect(read.mock.calls.map(([what]) => what?.queryKey)).toEqual([
        ["fs-list", "home", "Desktop"],
        ["fs-list", "home", "docs"],
      ]);
      read.mockRestore();
    });

    it("what can't be moved stays cut and is named; a cut from here pasted here does nothing", async () => {
      ctl.refuse = ["Desktop/b.txt"];
      fileClipboard.hold("home", "cut", [
        { name: "a.txt", path: "docs/a.txt" },
        { name: "b.txt", path: "docs/b.txt" },
      ]);
      pressOn(background());
      key("v");
      await settle();
      expect(held()).toEqual({ root: "home", mode: "cut", entries: [{ name: "b.txt", path: "docs/b.txt" }] });
      expect(said()).toBe("Could not move 1 of 2 items.");
      fileClipboard.hold("home", "copy", [{ name: "b.txt", path: "docs/b.txt" }]);
      key("v");
      await settle();
      expect(said()).toBe("Could not paste “b.txt”.");
      const calls = sent().length;
      fileClipboard.hold("home", "cut", [NOTES]);
      key("v");
      await settle();
      expect(said()).toBe("“notes.txt” is already here.");
      expect(sent()).toHaveLength(calls);
      expect(held()?.entries).toEqual([NOTES]);
    });

    it("what was copied in Notes can't be pasted here", async () => {
      fileClipboard.hold("notes", "copy", [{ name: "a.txt", path: "a.txt" }]);
      pressOn(background());
      key("v");
      rightClick(background());
      await settle();
      expect(row("Paste")!.getAttribute("aria-disabled")).toBe("true");
      expect(sent()).toEqual([]);
    });

    it("an icon that was cut leaves the desktop when a window of Files has moved it", async () => {
      key("x", icon("notes.txt")!);
      const end = fileClipboard.startMove(held()!);
      ctl.files = { Games: null };
      await settle();
      expect(icon("notes.txt")).not.toBeNull();
      act(() => end(new Set()));
      await settle();
      expect(icon("notes.txt")).toBeNull();
    });
  });

  it("leaves the selection alone when the last press was outside the desktop", async () => {
    ctl.apps = [app("notepad", "Notepad")];
    ctl.files = { "notes.txt": "hi" };
    await mount();
    const outside = document.createElement("div");
    document.body.appendChild(outside);
    act(() => {
      icon("notes.txt")!.dispatchEvent(new PointerEvent("pointerdown", { bubbles: true }));
      icon("notes.txt")!.click();
    });
    act(() => {
      outside.dispatchEvent(new PointerEvent("pointerdown", { bubbles: true }));
    });
    press("Delete");
    press("F2");
    await settle();
    expect(ctl.calls.filter((c) => c[0] === "delete")).toEqual([]);
    expect(document.querySelector('[role="dialog"]')).toBeNull();

    act(() => {
      icon("notes.txt")!.dispatchEvent(new PointerEvent("pointerdown", { bubbles: true }));
    });
    press("Delete");
    await settle();
    expect(ctl.calls.filter((c) => c[0] === "delete")).toHaveLength(1);
    outside.remove();
  });
});

describe("dragging an icon onto the grid", () => {
  it("moves the auto-placed icons off the one a drag pinned, and never moves the pinned one", async () => {
    ctl.apps = [];
    ctl.files = { Games: null, Music: null, Pictures: null };
    useDesktopStore.setState({ iconPositions: {} });
    await mount();
    const auto = useDesktopStore.getState().iconPositions;
    const dropAt = { x: auto.Music.x + 5, y: auto.Music.y + 3 };

    await act(async () => {
      useDesktopStore.getState().updateIconPosition("Games", dropAt);
      await new Promise((r) => setTimeout(r, 0));
    });

    const after = useDesktopStore.getState().iconPositions;
    expect(after.Games).toEqual({ ...dropAt, pinned: true });
    expect(overlaps(after.Music, after.Games)).toBe(false);
    expect(overlaps(after.Pictures, after.Games)).toBe(false);
  });
});
