// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createSystemHandle } from "./createSystemHandle";
import { useWindowStore } from "../shared/store/windowStore";
import { useIntentStore } from "../shared/store/intentStore";
import { useNotificationStore } from "../shared/store/notificationStore";
import { useShortcutStore } from "../shared/hooks/shortcutRegistry";
import { useSoundStore } from "../shared/store/soundStore";
import { useAppearanceStore } from "../shared/store/appearanceStore";

function openTestWindow(appId: string): string {
  return useWindowStore.getState().openWindow(appId, appId, { width: 400, height: 300 }, { width: 200, height: 150 });
}

beforeEach(() => {
  useWindowStore.setState({ windows: [], nextZIndex: 1, closeGuards: {} });
  useIntentStore.setState({ intents: new Map() });
  useNotificationStore.setState({ notifications: [] });
  useShortcutStore.setState({ shortcuts: {} });
  useSoundStore.setState({ volume: 1, muted: false });
});

describe("window scoping", () => {
  it("window.* acts on the OWN window, never another", () => {
    const mine = openTestWindow("notepad");
    const theirs = openTestWindow("calculator");
    const system = createSystemHandle("notepad", mine);

    system.window.setTitle("mine.txt");
    const wins = useWindowStore.getState().windows;
    expect(wins.find((w) => w.id === mine)?.title).toBe("mine.txt");
    expect(wins.find((w) => w.id === theirs)?.title).toBe("calculator");

    system.window.hide();
    expect(useWindowStore.getState().windows.find((w) => w.id === mine)?.isVisible).toBe(false);
    expect(useWindowStore.getState().windows.find((w) => w.id === theirs)?.isVisible).toBe(true);
  });

  it("isFocused tracks the compositor, not a cached snapshot", () => {
    const a = openTestWindow("notepad");
    const b = openTestWindow("calculator");
    const sysA = createSystemHandle("notepad", a);
    expect(sysA.window.isFocused()).toBe(false);
    useWindowStore.getState().focusWindow(a);
    expect(sysA.window.isFocused()).toBe(true);
    useWindowStore.getState().focusWindow(b);
    expect(sysA.window.isFocused()).toBe(false);
  });

  it("requestClose consults the close guard, same as the title-bar X", () => {
    const id = openTestWindow("notepad");
    const system = createSystemHandle("notepad", id);
    let allow = false;
    system.window.onCloseRequest(() => allow);

    system.window.requestClose();
    expect(useWindowStore.getState().windows).toHaveLength(1);

    allow = true;
    system.window.requestClose();
    expect(useWindowStore.getState().windows).toHaveLength(0);
  });

  describe("window.focus", () => {
    let frames: FrameRequestCallback[];

    beforeEach(() => {
      frames = [];
      vi.stubGlobal("requestAnimationFrame", (cb: FrameRequestCallback) => frames.push(cb));
    });

    afterEach(() => {
      vi.unstubAllGlobals();
      document.body.innerHTML = "";
    });

    function windowDom(id: string): HTMLInputElement {
      const root = document.createElement("div");
      root.setAttribute("data-window-id", id);
      root.innerHTML = '<div data-window-content="" tabindex="-1"><input /></div>';
      document.body.appendChild(root);
      return root.querySelector("input")!;
    }

    it("raises the own window and puts the keyboard in it", () => {
      const mine = openTestWindow("notepad");
      const theirs = openTestWindow("calculator");
      const input = windowDom(mine);
      const elsewhere = windowDom(theirs);
      elsewhere.focus();

      createSystemHandle("notepad", mine).window.focus();
      expect(useWindowStore.getState().windows.find((w) => w.id === mine)?.zIndex).toBe(3);
      for (const cb of frames) cb(0);
      expect(document.activeElement).toBe(input);
    });

    it("moves no focus for a minimised window it cannot show", () => {
      const mine = openTestWindow("notepad");
      const theirs = openTestWindow("calculator");
      windowDom(mine);
      const elsewhere = windowDom(theirs);
      elsewhere.focus();
      useWindowStore.getState().hideWindow(mine);

      createSystemHandle("notepad", mine).window.focus();
      for (const cb of frames) cb(0);
      expect(document.activeElement).toBe(elsewhere);
    });
  });

  it("a windowless handle degrades instead of crashing", () => {
    const system = createSystemHandle("clock", null);
    expect(system.windowId).toBeNull();
    expect(() => system.window.setTitle("x")).not.toThrow();
    expect(system.window.isFocused()).toBe(false);
    expect(system.window.isVisible()).toBe(false);
    expect(() => system.window.onCloseRequest(() => true)()).not.toThrow();
    expect(() => system.window.saveState?.("x")).not.toThrow();
    expect(() => system.window.setUnsaved?.(true)).not.toThrow();
    expect(system.window.savedState?.()).toBeNull();
  });

  it("saveState keeps a value with the OWN window, through a reload of the layout", () => {
    const mine = openTestWindow("repl-interpreter");
    const theirs = openTestWindow("notepad");
    const system = createSystemHandle("repl-interpreter", mine);
    expect(system.window.savedState?.()).toBeNull();

    system.window.saveState?.("shell-token-1");
    expect(system.window.savedState?.()).toBe("shell-token-1");
    expect(createSystemHandle("notepad", theirs).window.savedState?.()).toBeNull();

    useWindowStore.getState().persistLayout();
    useWindowStore.setState({ windows: [] });
    useWindowStore.getState().restoreLayout();
    const back = useWindowStore.getState().windows.find((w) => w.appId === "repl-interpreter");
    expect(back?.id).not.toBe(mine);
    expect(createSystemHandle("repl-interpreter", back?.id ?? null).window.savedState?.()).toBe("shell-token-1");
  });

  it("setProgress and requestAttention reach the OWN window's taskbar button", () => {
    const mine = openTestWindow("repl-interpreter");
    const theirs = openTestWindow("notepad");
    const system = createSystemHandle("repl-interpreter", mine);
    const get = (id: string) => useWindowStore.getState().windows.find((w) => w.id === id);

    system.window.setProgress?.({ state: "paused", value: 70 });
    expect(get(mine)?.progress).toEqual({ state: "paused", value: 70 });
    expect(get(theirs)?.progress).toBeUndefined();
    system.window.setProgress?.({ state: "none" });
    expect(get(mine)?.progress).toBeUndefined();

    system.window.requestAttention?.();
    expect(get(mine)?.attention).toBe(true);
    expect(get(theirs)?.attention).toBeFalsy();
  });

  it("setUnsaved marks the OWN window until it is taken off, and the mark goes with the window", () => {
    const { openWindow, closeWindow } = useWindowStore.getState();
    const size = { width: 640, height: 480 };
    const own = openWindow("notepad", "A", size, size);
    const other = openWindow("notepad", "B", size, size);
    const system = createSystemHandle("notepad", own);
    const marked = () => useWindowStore.getState().windows.flatMap((w) => (w.unsaved ? [w.id] : []));

    system.window.setUnsaved?.(true);
    expect(marked()).toEqual([own]);
    system.window.setUnsaved?.(false);
    expect(marked()).toEqual([]);

    system.window.setUnsaved?.(true);
    closeWindow(own);
    system.window.setUnsaved?.(true);
    expect(useWindowStore.getState().windows.map((w) => w.id)).toEqual([other]);
    expect(marked()).toEqual([]);
  });

  it("saveState(null) forgets, and a value over 512 characters is refused", () => {
    const id = openTestWindow("repl-interpreter");
    const system = createSystemHandle("repl-interpreter", id);
    system.window.saveState?.("kept");
    const warn = vi.spyOn(console, "warn").mockImplementation(() => undefined);
    system.window.saveState?.("x".repeat(513));
    warn.mockRestore();
    expect(system.window.savedState?.()).toBe("kept");
    system.window.saveState?.(null);
    expect(system.window.savedState?.()).toBeNull();
  });
});

describe("notify is stamped", () => {
  it("carries the handle app id — an app cannot toast in another name", () => {
    const system = createSystemHandle("sticky-notes", null);
    system.notify({ title: "saved", level: "success" });
    const items = useNotificationStore.getState().notifications;
    expect(items).toHaveLength(1);
    expect(items[0].appId).toBe("sticky-notes");
  });
});

describe("intents", () => {
  it("onIntent delivers a pending payload immediately, then re-deliveries", () => {
    const id = openTestWindow("file-manager");
    const system = createSystemHandle("file-manager", id);
    useIntentStore.getState().setIntent(id, { openPath: "a.zip", root: "home" });

    const seen: unknown[] = [];
    const off = system.intents.onIntent((p) => seen.push(p));
    expect(seen).toEqual([{ openPath: "a.zip", root: "home" }]);

    useIntentStore.getState().setIntent(id, { openPath: "b.zip", root: "home" });
    expect(seen).toHaveLength(2);

    off();
    useIntentStore.getState().setIntent(id, { openPath: "c.zip", root: "home" });
    expect(seen).toHaveLength(2);
  });

  it("consume drains once and only for the own window", () => {
    const mine = openTestWindow("notepad");
    const theirs = openTestWindow("paint");
    useIntentStore.getState().setIntent(mine, { openPath: "x.txt", root: "home" });
    useIntentStore.getState().setIntent(theirs, { openPath: "y.png", root: "home" });

    const system = createSystemHandle("notepad", mine);
    expect(system.intents.consume()).toEqual({ openPath: "x.txt", root: "home" });
    expect(system.intents.consume()).toBeUndefined();
    expect(useIntentStore.getState().intents.get(theirs)).toEqual({
      openPath: "y.png",
      root: "home",
    });
  });
});

describe("shortcuts", () => {
  it("register binds AND documents; unregister removes both", () => {
    const system = createSystemHandle("games", null);
    let fired = 0;
    const off = system.shortcuts.register([
      {
        id: "games.test",
        keys: "mod+9",
        description: "test",
        scope: "Global",
        handler: () => fired++,
      },
    ]);
    expect(useShortcutStore.getState().shortcuts["games.test"]).toBeDefined();

    window.dispatchEvent(new KeyboardEvent("keydown", { key: "9", ctrlKey: true }));
    expect(fired).toBe(1);

    off();
    expect(useShortcutStore.getState().shortcuts["games.test"]).toBeUndefined();
    window.dispatchEvent(new KeyboardEvent("keydown", { key: "9", ctrlKey: true }));
    expect(fired).toBe(1);
  });
});

describe("events", () => {
  it("visibility fires on minimise and restore, with the new value", () => {
    const id = openTestWindow("media-player");
    const system = createSystemHandle("media-player", id);
    const seen: boolean[] = [];
    const off = system.on("visibility", (v) => seen.push(v));

    useWindowStore.getState().hideWindow(id);
    useWindowStore.getState().showWindow(id);
    expect(seen).toEqual([false, true]);
    off();
  });

  it("focus/blur fire on transitions only", () => {
    const a = openTestWindow("notepad");
    const b = openTestWindow("calculator");
    const system = createSystemHandle("notepad", a);
    let focus = 0;
    let blur = 0;
    system.on("focus", () => focus++);
    system.on("blur", () => blur++);

    useWindowStore.getState().focusWindow(a);
    useWindowStore.getState().focusWindow(b);
    useWindowStore.getState().focusWindow(a);
    expect(focus).toBe(2);
    expect(blur).toBe(1);
  });
});

describe("sound", () => {
  it("reads the tray volume, in any mount", () => {
    useSoundStore.getState().setVolume(0.4);
    expect(createSystemHandle("media-player", null).sound?.get()).toEqual({
      volume: 0.4,
      muted: false,
    });
  });

  it("sound-changed fires with the new volume and mute, and only when they change", () => {
    const system = createSystemHandle("media-player", openTestWindow("media-player"));
    const seen: unknown[] = [];
    const off = system.on("sound-changed", (s) => seen.push(s));

    useSoundStore.getState().setVolume(0.3);
    useSoundStore.getState().setMuted(true);
    useSoundStore.getState().setMuted(true);
    expect(seen).toEqual([
      { volume: 0.3, muted: false },
      { volume: 0.3, muted: true },
    ]);
    off();
    useSoundStore.getState().setMuted(false);
    expect(seen).toHaveLength(2);
  });
});

describe("appearance.fileIconUrl", () => {
  const names = ["image-svg+xml", "image-x-generic"];
  const address = (size: number) => {
    const url = createSystemHandle("file-manager", null).appearance.fileIconUrl?.(names, size);
    return url && url.replace(window.location.origin, "");
  };
  afterEach(() => useAppearanceStore.setState({ icons: "imbatranimos", mode: "light" }));

  it("is null with our own set, in both modes", () => {
    for (const mode of ["light", "dark"] as const) {
      useAppearanceStore.setState({ icons: "imbatranimos", mode });
      expect(address(16)).toBeNull();
    }
  });

  it("is the chosen theme's file for the mode, with the names in order", () => {
    const query = "names=image-svg%2Bxml%2Cimage-x-generic&size=16&kind=file";
    useAppearanceStore.setState({ icons: "whitesur", mode: "light" });
    expect(address(16)).toBe(`/api/linux-apps/theme-icon?theme=WhiteSur-light&${query}`);
    useAppearanceStore.setState({ mode: "dark" });
    expect(address(16)).toBe(`/api/linux-apps/theme-icon?theme=WhiteSur-dark&${query}`);
  });

  it("asks in a size the backend answers: the next one up, and a phone's list in a desktop list's", () => {
    useAppearanceStore.setState({ icons: "fluent" });
    const asked = [14, 16, 20, 24, 32, 40, 48, 64, 300].map((size) => /size=(\d+)/.exec(address(size) ?? "")?.[1]);
    expect(asked).toEqual(["16", "16", "16", "24", "32", "48", "48", "128", "128"]);
  });
});
