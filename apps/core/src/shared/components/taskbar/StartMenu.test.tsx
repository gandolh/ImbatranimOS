// @vitest-environment jsdom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { LazyMotion } from "framer-motion";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const { launchLinuxApp } = vi.hoisted(() => ({ launchLinuxApp: vi.fn() }));
vi.mock("../../../modules/linux-windows/launchers", () => ({
  launchLinuxApp,
  linuxLauncherActions: (appId: string) =>
    appId === "linux:firefox"
      ? [
          { id: "new-window", name: "New Window" },
          { id: "new-private-window", name: "New Private Window" },
        ]
      : [],
}));
const { searchAllSources, activateItem, enabled } = vi.hoisted(() => ({
  searchAllSources: vi.fn(),
  activateItem: vi.fn(),
  enabled: [
    { id: "linux:firefox", name: "Firefox", description: "A Linux app", icon: () => null },
    { id: "notepad", name: "Notepad", description: "Text", icon: () => null },
    { id: "terminal", name: "Terminal", description: "Shell", icon: () => null },
    { id: "marketplace-app", name: "Zed Draw", description: "Installed", icon: () => null },
    { id: "settings", name: "Settings", description: "Prefs", icon: () => null },
  ] as { id: string; name: string; description: string; icon: () => null }[],
}));
vi.mock("../../registry/enabledApps", () => ({ useEnabledApps: () => [...enabled] }));
vi.mock("../../commands/CommandSourcesRegistry", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../../commands/CommandSourcesRegistry")>()),
  searchAllSources,
  activateItem,
}));
vi.mock("../../commands/coreSources", () => ({
  rankApps: <T extends { group: string }>(items: T[]) => [
    ...items.filter((i) => i.group === "Apps"),
    ...items.filter((i) => i.group !== "Apps"),
  ],
}));
vi.mock("../../../lib/recentFiles", () => ({
  useRecentFilesQuery: () => ({
    data: [{ id: 1, root: "home", path: "Work/kite", appId: "gone", kind: "folder", lastOpened: "" }],
  }),
  clearRecentFiles: vi.fn(),
}));
vi.mock("../brand/Logo", () => ({ Logo: () => null }));
const { addToDesktop } = vi.hoisted(() => ({ addToDesktop: vi.fn(() => Promise.resolve()) }));
vi.mock("../desktop/desktopFolder", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../desktop/desktopFolder")>()),
  addToDesktop,
}));

import { StartMenu } from "./StartMenu";
import { registerCommandSource, unregisterCommandSource } from "../../commands/CommandSourcesRegistry";
import { useAppearanceStore } from "../../store/appearanceStore";
import { DEFAULT_START_PINS, useStartPinsStore } from "../../store/startPinsStore";
import { useDesktopFolderStore } from "../desktop/desktopFolder";
import { motionFeatures } from "../../../lib/motionReady";
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
Element.prototype.getAnimations ??= () => [];

let container: HTMLDivElement;
let root: Root;
const onClose = vi.fn();
const onOpenApp = vi.fn();

function entry(appId: string): HTMLElement {
  return container.querySelector<HTMLElement>(`[data-start-entry="${appId}"]`)!;
}

function rightClick(el: HTMLElement): MouseEvent {
  const ev = new MouseEvent("contextmenu", {
    bubbles: true,
    cancelable: true,
    clientX: 50,
    clientY: 60,
  });
  act(() => {
    el.dispatchEvent(ev);
  });
  return ev;
}

const menuItems = () => [...document.querySelectorAll('[role="menu"][aria-label^="Actions for"] [role="menuitem"]')];

beforeEach(async () => {
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
  onClose.mockReset();
  onOpenApp.mockReset();
  launchLinuxApp.mockReset();
  searchAllSources.mockReset();
  activateItem.mockReset();
  addToDesktop.mockClear();
  useStartPinsStore.setState({ pins: DEFAULT_START_PINS });
  useDesktopFolderStore.setState({
    entries: [],
    launchers: { "Desktop/notepad.desktop": { name: "Notepad", app: "notepad", stamp: "t0" } },
  });
  await act(async () => {
    root.render(<StartMenu onClose={onClose} onOpenApp={onOpenApp} anchorRef={{ current: null }} />);
  });
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
});

describe("Start's entry menu", () => {
  it("lists a Linux entry's actions after Open", async () => {
    const ev = rightClick(entry("linux:firefox"));
    expect(ev.defaultPrevented).toBe(true);
    await act(async () => {});
    expect(menuItems().map((i) => i.textContent)).toEqual([
      "Open",
      "Pin to Start",
      "Add to desktop",
      "New Window",
      "New Private Window",
    ]);
  });

  it("starts the chosen action, and a press in the menu leaves Start open until then", async () => {
    rightClick(entry("linux:firefox"));
    await act(async () => {});
    const newWindow = menuItems().find((i) => i.textContent === "New Window") as HTMLElement;
    act(() => {
      newWindow.dispatchEvent(new MouseEvent("mousedown", { bubbles: true }));
    });
    expect(onClose).not.toHaveBeenCalled();
    await act(async () => newWindow.click());
    expect(launchLinuxApp).toHaveBeenCalledExactlyOnceWith("linux:firefox", "new-window");
    expect(onClose).toHaveBeenCalled();
  });

  it("opens the entry itself from Open", async () => {
    rightClick(entry("linux:firefox"));
    await act(async () => {});
    await act(async () => (menuItems()[0] as HTMLElement).click());
    expect(onOpenApp).toHaveBeenCalledWith("linux:firefox");
    expect(launchLinuxApp).not.toHaveBeenCalled();
  });

  it("offers Open and Unpin on a pinned entry that has no actions", async () => {
    rightClick(entry("notepad"));
    await act(async () => {});
    expect(menuItems().map((i) => i.textContent)).toEqual(["Open", "Unpin", "Add to desktop"]);
  });

  it("adds an app to the desktop, and offers it only to an app with no launcher there", async () => {
    rightClick(entry("notepad"));
    await act(async () => {});
    const onDesktop = menuItems().find((i) => i.textContent === "Add to desktop") as HTMLElement;
    expect(onDesktop.hasAttribute("data-disabled")).toBe(true);

    rightClick(entry("terminal"));
    await act(async () => {});
    const add = menuItems().find((i) => i.textContent === "Add to desktop") as HTMLElement;
    expect(add.hasAttribute("data-disabled")).toBe(false);
    await act(async () => add.click());
    expect(addToDesktop).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({ id: "terminal", name: "Terminal" }));
  });

  it("pins and unpins from the menu", async () => {
    rightClick(entry("linux:firefox"));
    await act(async () => {});
    await act(async () => (menuItems()[1] as HTMLElement).click());
    expect(useStartPinsStore.getState().pins).toContain("linux:firefox");
    rightClick(entry("notepad"));
    await act(async () => {});
    await act(async () => (menuItems()[1] as HTMLElement).click());
    expect(useStartPinsStore.getState().pins).not.toContain("notepad");
  });
});

const pinnedIds = () =>
  [...container.querySelectorAll("[data-start-pinned]")].map((e) => e.getAttribute("data-start-entry"));
const listIds = () =>
  [...container.querySelectorAll("[data-start-list]")].map((e) => e.getAttribute("data-start-entry"));

describe("Start's grid and A-Z list", () => {
  it("pins the default apps that exist and skips the ones that do not", () => {
    expect(pinnedIds()).toEqual(["terminal", "notepad", "settings"]);
  });

  it("lists every app A to Z with letter headers, installed and Linux ones included", () => {
    expect(listIds()).toEqual(["linux:firefox", "notepad", "settings", "terminal", "marketplace-app"]);
    const letters = [...container.querySelectorAll('[role="group"][aria-label]')]
      .map((g) => g.getAttribute("aria-label"))
      .filter((l) => l?.length === 1);
    expect(letters).toEqual(["F", "N", "S", "T", "Z"]);
  });

  it("shows an app that is switched off nowhere", async () => {
    const off = enabled.splice(1, 1)[0];
    try {
      await act(async () => {
        root.render(<StartMenu onClose={onClose} onOpenApp={onOpenApp} anchorRef={{ current: null }} />);
      });
      expect(container.querySelector('[data-start-entry="notepad"]')).toBeNull();
    } finally {
      enabled.splice(1, 0, off);
    }
  });

  it("draws the controls in the order search, grid, list, session", () => {
    const order = [...container.querySelectorAll("[data-start-nav]")].map(
      (e) => e.getAttribute("data-start-entry") ?? e.getAttribute("role"),
    );
    expect(order[0]).toBe("searchbox");
    expect(order.slice(1, 4)).toEqual(["terminal", "notepad", "settings"]);
    expect(order.slice(4, 9)).toEqual(["linux:firefox", "notepad", "settings", "terminal", "marketplace-app"]);
  });
});

function type(input: HTMLInputElement, value: string) {
  const set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!;
  act(() => {
    set.call(input, value);
    input.dispatchEvent(new Event("input", { bubbles: true }));
  });
}
const search = () => container.querySelector<HTMLInputElement>('input[role="searchbox"]')!;
const key = (el: HTMLElement, k: string) =>
  act(() => {
    el.dispatchEvent(new KeyboardEvent("keydown", { key: k, bubbles: true, cancelable: true }));
  });

describe("Start's search", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    searchAllSources.mockResolvedValue([
      { id: "file:home:file:notes/zed.txt", label: "zed.txt", group: "Files" },
      { id: "app:notepad", label: "Notepad", subtitle: "Text", group: "Apps" },
    ]);
  });
  afterEach(() => vi.useRealTimers());

  async function run(q: string) {
    type(search(), q);
    await act(async () => {
      await vi.advanceTimersByTimeAsync(100);
    });
  }

  it("takes the keyboard as Start opens on a device with a physical keyboard", () => {
    expect(document.activeElement).toBe(search());
  });

  it("ranks apps before files and swaps the grid and list for the results", async () => {
    await run("te");
    const rows = [...container.querySelectorAll("[data-start-result]")].map((e) => e.getAttribute("data-start-result"));
    expect(rows).toEqual(["app:notepad", "file:home:file:notes/zed.txt"]);
    expect(container.querySelector("[data-start-pinned]")).toBeNull();
    expect(container.querySelector("[data-start-list]")).toBeNull();
  });

  it("opens the top result on Enter, an app through Start and a file through the palette source", async () => {
    await run("te");
    key(search(), "Enter");
    await act(async () => {});
    expect(onOpenApp).toHaveBeenCalledWith("notepad");
    expect(onClose).toHaveBeenCalled();
    expect(activateItem).not.toHaveBeenCalled();
  });

  it("opens a file result by its source", async () => {
    searchAllSources.mockResolvedValue([{ id: "file:home:file:a.txt", label: "a.txt", group: "Files" }]);
    await run("a.t");
    await act(async () => container.querySelector<HTMLElement>("[data-start-result]")!.click());
    expect(activateItem).toHaveBeenCalledWith(expect.objectContaining({ group: "Files" }));
  });

  it("moves from the search field into the results with the arrow keys", async () => {
    await run("te");
    key(search(), "ArrowDown");
    expect(document.activeElement?.getAttribute("data-start-result")).toBe("app:notepad");
    key(document.activeElement as HTMLElement, "ArrowDown");
    expect(document.activeElement?.getAttribute("data-start-result")).toBe("file:home:file:notes/zed.txt");
  });

  describe("a result's icon", () => {
    const commands = { group: "Shell commands", search: () => Promise.resolve([]), activate() {} };
    const terminal = enabled.find((a) => a.id === "terminal")!;
    const before = terminal.icon;
    beforeEach(() => {
      registerCommandSource(commands, "terminal");
      terminal.icon = (() => <i data-app="terminal" />) as unknown as () => null;
    });
    afterEach(() => {
      unregisterCommandSource(commands);
      terminal.icon = before;
      act(() => {
        useAppearanceStore.setState({ icons: "imbatranimos" });
      });
    });

    const file = (path: string, type = "file") => ({ id: `file:home:${type}:${path}`, label: path, group: "Files" });
    const recent = (path: string) => ({ id: `recent:home:notepad:${path}`, label: path, group: "Recent files" });
    /** What each result's tile holds: the line icon's name, or the app whose icon it is. */
    const tiles = () =>
      [...container.querySelectorAll("[data-start-result]")].map((row) => {
        const drawn = row.querySelector("svg, [data-app]");
        return drawn?.getAttribute("data-app") ?? /lucide-([a-z-]+)/.exec(drawn?.getAttribute("class") ?? "")?.[1];
      });

    it("is the app's for a command, the desktop's for a file or folder, and a magnifier for anything else", async () => {
      searchAllSources.mockResolvedValue([
        { id: "app:terminal", label: "Terminal", group: "Apps" },
        { id: "switch", label: "Screen reader support", group: "Shell commands" },
        file("Work", "directory"),
        file("Work/a: plan.zip"),
        recent("Work/budget.xlsx"),
        recent("Work/kite"),
        { id: "x", label: "Left over", group: "An app that is gone" },
      ]);
      await run("wo");
      expect(tiles()).toEqual([
        "terminal",
        "terminal",
        "folder",
        "file-archive",
        "file-spreadsheet",
        "folder",
        "search",
      ]);
    });

    it("is asked for once under an icon theme, however many files share it, and drawn at the tile's size", async () => {
      act(() => {
        useAppearanceStore.setState({ icons: "fluent", mode: "light" });
      });
      searchAllSources.mockResolvedValue(Array.from({ length: 12 }, (_, i) => file(`Work/page ${i}.pdf`)));
      await run("pa");
      const asked = [...container.querySelectorAll<HTMLImageElement>("[data-start-result] img")];
      expect(asked.map((img) => new URL(img.src).searchParams.get("size"))).toEqual(["32"]);
      act(() => void asked[0]!.dispatchEvent(new Event("load")));
      const drawn = [...container.querySelectorAll("[data-start-result] img")].map((img) => img.getAttribute("width"));
      expect(drawn).toEqual(Array(12).fill("28"));
    });
  });

  it("says so when nothing matches", async () => {
    searchAllSources.mockResolvedValue([]);
    await run("qqq");
    expect(container.textContent).toContain("Nothing found");
  });
});

describe("Start's size", () => {
  it("is two panes as tall as the screen allows above the taskbar, each scrolling inside", () => {
    const menu = container.querySelector<HTMLElement>('[role="menu"][aria-label="Start menu"]')!;
    expect(menu.className).toContain("w-[704px]");
    expect(menu.className).toContain("h-[min(740px,calc(100svh-60px))]");
    expect(menu.className).toContain("max-w-[calc(100vw-16px)]");
    const side = container.querySelector<HTMLElement>('[role="group"][aria-label="Pinned"]')!.parentElement!;
    expect(side.className).toContain("overflow-y-auto");
    expect(side.className).toContain("min-h-0");
    const list = container.querySelector<HTMLElement>('[role="group"][aria-label="F"]')!.parentElement!;
    expect(list.className).toContain("overflow-y-auto");
  });

  it("becomes one scrolling sheet above the taskbar on a phone", () => {
    const menu = container.querySelector<HTMLElement>('[role="menu"][aria-label="Start menu"]')!;
    expect(menu.className).toContain("phone:inset-x-0");
    expect(menu.className).toContain("phone:bottom-[56px]");
    const body = container.querySelector<HTMLElement>('[role="group"][aria-label="Pinned"]')!.parentElement!
      .parentElement!;
    expect(body.className).toContain("phone:overflow-y-auto");
    const list = container.querySelector<HTMLElement>('[role="group"][aria-label="F"]')!.parentElement!;
    expect(list.className).toContain("phone:overflow-visible");
  });
});

// Once the animation code has come it stays, so the test that it never comes for is the first one.
describe("Start and the animation code", () => {
  const menu = () => {
    const el = container.querySelector<HTMLElement>('[role="menu"]');
    if (!el) throw new Error("Start is not open");
    return el;
  };
  const show = (features: () => ReturnType<typeof motionFeatures>, open: boolean) =>
    act(() =>
      root.render(
        <LazyMotion features={features} strict>
          {open && <StartMenu onClose={onClose} onOpenApp={onOpenApp} anchorRef={{ current: null }} />}
        </LazyMotion>,
      ),
    );

  it("shows without that code", () => {
    show(() => new Promise(() => undefined), true);
    expect(menu().style.opacity).toBe("1");
    expect(menu().style.transform).toBe("none");
  });

  it("fades in once the code is there, and stays as it is when it is open by then", async () => {
    let come = () => {};
    const held = new Promise<void>((resolve) => (come = resolve));
    const features = () => held.then(motionFeatures);
    show(features, true);

    const looks = new Set<string>();
    const look = () => looks.add(`${menu().style.opacity} ${menu().style.transform}`);
    look();
    const watch = new MutationObserver(look);
    watch.observe(menu(), { attributeFilter: ["style"] });
    await act(async () => {
      come();
      await vi.dynamicImportSettled();
    });
    // Two frames, in which a fade that started now would show.
    for (let i = 0; i < 2; i++) await new Promise((resolve) => requestAnimationFrame(resolve));
    watch.disconnect();
    expect([...looks]).toEqual(["1 none"]);

    show(features, false);
    show(features, true);
    expect(menu().style.opacity).toBe("0");
    expect(menu().style.transform).toBe("translateY(8px)");
    await vi.waitFor(() => expect(menu().style.opacity).toBe("1"), { timeout: 4000 });
  });
});
