// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const get = vi.fn();
const put = vi.fn();

vi.mock("../../lib/axios", () => ({
  api: {
    get: (...args: unknown[]) => get(...args) as unknown,
    put: (...args: unknown[]) => put(...args) as unknown,
    delete: () => Promise.resolve({ data: null }),
  },
}));

const APPEARANCE = "imbatranimos:appearance";
const WALLPAPER = "wallpaper-storage";

const loaded: { resetPrefsForTest: () => void }[] = [];

async function load() {
  vi.resetModules();
  const prefs = await import("../../lib/prefs");
  loaded.push(prefs);
  const setItem = vi.spyOn(prefs.prefsStorage, "setItem");
  const appearance = await import("./appearanceStore");
  const wallpaper = await import("./wallpaperStore");
  return { prefs, setItem, ...appearance, ...wallpaper };
}

function written(setItem: { mock: { calls: [string, string][] } }, key: string): unknown[] {
  return setItem.mock.calls.filter(([k]) => k === key).map(([, v]) => JSON.parse(v) as unknown);
}

beforeEach(() => {
  localStorage.clear();
  get.mockReset();
  put.mockReset();
  get.mockResolvedValue({ data: {} });
  put.mockResolvedValue({ data: { written: 0 } });
  document.documentElement.removeAttribute("data-theme");
  document.documentElement.removeAttribute("data-os-theme");
});

afterEach(() => {
  for (const mod of loaded.splice(0)) mod.resetPrefsForTest();
});

describe("the appearance store", () => {
  it("starts in Apricot light when nothing is saved, and writes nothing", async () => {
    const { useAppearanceStore, setItem } = await load();
    const { theme, mode, accents } = useAppearanceStore.getState();
    expect({ theme, mode, accents }).toEqual({
      theme: "apricot",
      mode: "light",
      accents: { apricot: "apricot", classic: "crimson" },
    });
    expect(useAppearanceStore.getState().modePreference).toBe("light");
    expect(setItem).not.toHaveBeenCalled();
  });

  it("moves a blob from before themes to Apricot light once, keeping its accent as Classic’s", async () => {
    localStorage.setItem(APPEARANCE, JSON.stringify({ state: { theme: "dark", accent: "cobalt" }, version: 0 }));
    const { useAppearanceStore, setItem } = await load();

    const { theme, mode, accents } = useAppearanceStore.getState();
    expect({ theme, mode, accents }).toEqual({
      theme: "apricot",
      mode: "light",
      accents: { apricot: "apricot", classic: "cobalt" },
    });
    expect(written(setItem, APPEARANCE)).toEqual([
      {
        state: {
          theme: "apricot",
          mode: "light",
          modePreference: "light",
          accents: { apricot: "apricot", classic: "cobalt" },
          icons: "imbatranimos",
        },
        version: 1,
      },
    ]);

    await useAppearanceStore.persist.rehydrate();
    expect(written(setItem, APPEARANCE)).toHaveLength(1);
  });

  it("migrates the server’s copy too, when it arrives after sign-in", async () => {
    get.mockResolvedValue({
      data: {
        [APPEARANCE]: JSON.stringify({ state: { theme: "light", accent: "emerald" }, version: 0 }),
      },
    });
    const { useAppearanceStore, prefs, setItem } = await load();

    await prefs.hydratePrefs();
    await useAppearanceStore.persist.rehydrate();

    expect(useAppearanceStore.getState().accents.classic).toBe("emerald");
    expect(useAppearanceStore.getState().theme).toBe("apricot");
    expect(JSON.parse(prefs.pendingPrefsForTest()[APPEARANCE])).toMatchObject({ version: 1 });
    expect(written(setItem, APPEARANCE)).toHaveLength(1);
  });

  it("leaves a version-1 blob exactly as saved", async () => {
    const saved = {
      state: { theme: "classic", mode: "dark", accents: { apricot: "sky", classic: "signal" } },
      version: 1,
    };
    localStorage.setItem(APPEARANCE, JSON.stringify(saved));
    const { useAppearanceStore, setItem } = await load();

    const { theme, mode, accents } = useAppearanceStore.getState();
    expect({ theme, mode, accents }).toEqual(saved.state);
    expect(setItem).not.toHaveBeenCalled();
  });

  it("sets the accent of the current theme only", async () => {
    const { useAppearanceStore } = await load();
    useAppearanceStore.getState().setAccent("rose");
    useAppearanceStore.getState().setTheme("classic");
    useAppearanceStore.getState().setAccent("emerald");
    useAppearanceStore.getState().setAccent("sky");
    expect(useAppearanceStore.getState().accents).toEqual({ apricot: "rose", classic: "emerald" });
  });

  it("paints both attributes and the accent onto <html>", async () => {
    const { applyAppearance } = await load();
    const root = document.documentElement;

    applyAppearance({
      theme: "classic",
      mode: "dark",
      accents: { apricot: "apricot", classic: "cobalt" },
    });
    expect(root.getAttribute("data-os-theme")).toBe("classic");
    expect(root.getAttribute("data-theme")).toBe("dark");
    expect(root.style.getPropertyValue("--accent")).toBe("#588ae7");

    applyAppearance({
      theme: "classic",
      mode: "light",
      accents: { apricot: "apricot", classic: "cobalt" },
    });
    expect(root.getAttribute("data-os-theme")).toBe("classic");
    expect(root.getAttribute("data-theme")).toBe("light");
    expect(root.style.getPropertyValue("--accent")).toBe("#1f5fd6");
  });
});

function mockDevice(dark: boolean) {
  const listeners = new Set<() => void>();
  let isDark = dark;
  const mql = {
    get matches() {
      return isDark;
    },
    addEventListener: (_: string, fn: () => void) => listeners.add(fn),
    removeEventListener: (_: string, fn: () => void) => listeners.delete(fn),
  };
  vi.stubGlobal(
    "matchMedia",
    vi.fn(() => mql),
  );
  window.matchMedia = globalThis.matchMedia;
  return {
    set(next: boolean) {
      isDark = next;
      listeners.forEach((fn) => fn());
    },
  };
}

describe("the icon set", () => {
  it("is our own when nothing is saved, and asks no theme folder", async () => {
    const { useAppearanceStore, iconThemeFolder } = await load();

    expect(useAppearanceStore.getState().icons).toBe("imbatranimos");
    expect(iconThemeFolder(useAppearanceStore.getState())).toBeNull();
  });

  it("turns a saved choice this version doesn't know into our own, and keeps the rest", async () => {
    const state = { theme: "classic", mode: "dark", accents: { apricot: "sky", classic: "signal" }, icons: "papirus" };
    localStorage.setItem(APPEARANCE, JSON.stringify({ state, version: 1 }));
    const { useAppearanceStore } = await load();

    const { theme, mode, icons } = useAppearanceStore.getState();
    expect({ theme, mode, icons }).toEqual({ theme: "classic", mode: "dark", icons: "imbatranimos" });
  });

  it("keeps a saved theme, and names its folder for the mode that is painted", async () => {
    const state = { theme: "apricot", mode: "dark", accents: { apricot: "sky", classic: "signal" }, icons: "whitesur" };
    localStorage.setItem(APPEARANCE, JSON.stringify({ state, version: 1 }));
    const { useAppearanceStore, iconThemeFolder } = await load();

    expect(useAppearanceStore.getState().icons).toBe("whitesur");
    expect(iconThemeFolder(useAppearanceStore.getState())).toBe("WhiteSur-dark");
    useAppearanceStore.getState().setMode("light");
    expect(iconThemeFolder(useAppearanceStore.getState())).toBe("WhiteSur-light");
  });

  it("saves the choice beside the theme and the mode", async () => {
    const { useAppearanceStore, setItem, iconThemeFolder } = await load();

    useAppearanceStore.getState().setIcons("fluent");

    expect(iconThemeFolder(useAppearanceStore.getState())).toBe("Fluent-light");
    expect(written(setItem, APPEARANCE).at(-1)).toMatchObject({
      state: { theme: "apricot", mode: "light", icons: "fluent" },
    });
  });
});

describe("the System mode", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    // @ts-expect-error jsdom has no matchMedia of its own
    delete window.matchMedia;
  });

  it("paints light on a first visit, even on a dark device", async () => {
    mockDevice(true);
    const { useAppearanceStore, applyAppearance } = await load();
    expect(useAppearanceStore.getState().modePreference).toBe("light");
    applyAppearance(useAppearanceStore.getState());
    expect(document.documentElement.getAttribute("data-theme")).toBe("light");
  });

  it("follows a dark device once System is chosen, and a change event flips it", async () => {
    const device = mockDevice(true);
    const { useAppearanceStore, applyAppearance, watchSystemMode } = await load();
    const stop = watchSystemMode();

    useAppearanceStore.getState().setModePreference("system");
    expect(useAppearanceStore.getState().mode).toBe("dark");
    applyAppearance(useAppearanceStore.getState());
    expect(document.documentElement.getAttribute("data-theme")).toBe("dark");

    device.set(false);
    expect(useAppearanceStore.getState().mode).toBe("light");
    applyAppearance(useAppearanceStore.getState());
    expect(document.documentElement.getAttribute("data-theme")).toBe("light");
    expect(useAppearanceStore.getState().modePreference).toBe("system");

    useAppearanceStore.getState().setModePreference("dark");
    device.set(false);
    expect(useAppearanceStore.getState().mode).toBe("dark");
    stop();
  });

  it("keeps an old saved light or dark exactly as it was", async () => {
    mockDevice(true);
    for (const saved of ["light", "dark"] as const) {
      localStorage.setItem(
        APPEARANCE,
        JSON.stringify({
          state: { theme: "classic", mode: saved, accents: { apricot: "sky", classic: "signal" } },
          version: 1,
        }),
      );
      const { useAppearanceStore, setItem } = await load();
      expect(useAppearanceStore.getState().mode).toBe(saved);
      expect(useAppearanceStore.getState().modePreference).toBe(saved);
      expect(setItem).not.toHaveBeenCalled();
    }
  });

  it("remembers System across a reload and resolves it against the device then", async () => {
    mockDevice(false);
    const first = await load();
    first.useAppearanceStore.getState().setModePreference("system");
    expect(written(first.setItem, APPEARANCE).at(-1)).toMatchObject({ state: { modePreference: "system" } });

    mockDevice(true);
    const second = await load();
    expect(second.useAppearanceStore.getState().modePreference).toBe("system");
    expect(second.useAppearanceStore.getState().mode).toBe("dark");
  });
});

describe("the wallpaper store", () => {
  it("starts each theme on its default", async () => {
    const { useWallpaperStore } = await load();
    expect(useWallpaperStore.getState().wallpapers).toEqual({
      apricot: "sunset-hills",
      classic: "dots",
    });
  });

  it("moves a blob from before themes once, keeping its wallpaper as Classic’s", async () => {
    localStorage.setItem(WALLPAPER, JSON.stringify({ state: { wallpaper: "grid" }, version: 0 }));
    const { useWallpaperStore, setItem } = await load();

    expect(useWallpaperStore.getState().wallpapers).toEqual({
      apricot: "sunset-hills",
      classic: "grid",
    });
    expect(written(setItem, WALLPAPER)).toEqual([
      { state: { wallpapers: { apricot: "sunset-hills", classic: "grid" } }, version: 1 },
    ]);
    await useWallpaperStore.persist.rehydrate();
    expect(written(setItem, WALLPAPER)).toHaveLength(1);
  });

  it("sets the wallpaper of the current theme, and only from its own set", async () => {
    const { useWallpaperStore, useAppearanceStore } = await load();
    useWallpaperStore.getState().setWallpaper("plain");
    useAppearanceStore.getState().setTheme("classic");
    useWallpaperStore.getState().setWallpaper("linen");
    useWallpaperStore.getState().setWallpaper("soft-dots");
    expect(useWallpaperStore.getState().wallpapers).toEqual({ apricot: "plain", classic: "linen" });
  });
});
