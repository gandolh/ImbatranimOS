import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";
import { readFirstStorage } from "../../lib/prefs";

/** The set of values the desktop is drawn with. Two ship; Apricot is the default. */
export type ThemeId = "apricot" | "classic";
/** Light or dark, chosen inside a theme. */
export type Mode = "light" | "dark";
/**
 * What the user chose for the mode. `system` follows the device's colour
 * scheme; what is painted is always a `Mode`, never `system`.
 */
export type ModePreference = Mode | "system";

export const MODE_PREFERENCES: readonly ModePreference[] = ["light", "dark", "system"];

export const THEME_IDS: readonly ThemeId[] = ["apricot", "classic"];

/**
 * The set the app icons are drawn from: our own pack, or a Linux icon theme
 * that Settings downloads from the pinned package list.
 */
export type IconSetId = "imbatranimos" | "fluent" | "whitesur";

export const ICON_SET_IDS: readonly IconSetId[] = ["imbatranimos", "fluent", "whitesur"];

export const DEFAULT_ICON_SET: IconSetId = "imbatranimos";

/**
 * What the desktop knows of a Linux icon theme: its name, the folder it
 * installs (with `-light` and `-dark` beside it), the package that brings it
 * and that package's download size at the pin
 * (research-linux-icon-themes.md, section 5).
 *
 * The sizes were read at nixpkgs commit ff8c1669a92f2e940794464130164ea73ed8c9a6.
 * `scripts/icon-set-sizes.test.mjs` compares it with the pin.
 */
export type IconTheme = { name: string; folder: string; attr: string; download: string };

export const ICON_THEMES: Record<Exclude<IconSetId, "imbatranimos">, IconTheme> = {
  fluent: { name: "Fluent", folder: "Fluent", attr: "fluent-icon-theme", download: "4.3 MB" },
  whitesur: { name: "WhiteSur", folder: "WhiteSur", attr: "whitesur-icon-theme", download: "4.9 MB" },
};

/**
 * One accent's colours in one mode. `strong` feeds `primary` (text, focus
 * rings, borders, primary actions) with `strongOn` on it; `soft` feeds
 * `primary-container` (selected and current things) with `softOn` on it.
 */
export type AccentColours = { strong: string; strongOn: string; soft: string; softOn: string };

export type AccentPreset = {
  id: string;
  name: string;
  light: AccentColours;
  dark: AccentColours;
};

const CLASSIC_DARK_ON = "#16161a";

function classic(id: string, name: string, light: string, dark: string): AccentPreset {
  return {
    id,
    name,
    light: { strong: light, strongOn: "#ffffff", soft: light, softOn: "#ffffff" },
    dark: { strong: dark, strongOn: CLASSIC_DARK_ON, soft: dark, softOn: CLASSIC_DARK_ON },
  };
}

const APRICOT_ON = "#33241b";

const APRICOT_DARK_SOFT: Record<string, Pick<AccentColours, "soft" | "softOn">> = {
  apricot: { soft: "#5e3725", softOn: "#ffdcc7" },
  rose: { soft: "#5c2a38", softOn: "#ffd9e2" },
  butter: { soft: "#4f4019", softOn: "#f8e6b5" },
  sage: { soft: "#2f4430", softOn: "#d6ead2" },
  sky: { soft: "#23394f", softOn: "#d5e6f7" },
};

function apricot(id: string, name: string, pastel: string, deep: string): AccentPreset {
  return {
    id,
    name,
    light: { strong: deep, strongOn: "#ffffff", soft: pastel, softOn: APRICOT_ON },
    dark: { strong: pastel, strongOn: APRICOT_ON, ...(APRICOT_DARK_SOFT[id] ?? { soft: pastel, softOn: APRICOT_ON }) },
  };
}

/**
 * Each theme's accents.
 *
 * Classic light: white on each fill clears 4.5:1:
 *   crimson #c0263a ~5.9  ·  cobalt #1f5fd6 ~5.7  ·  emerald #0f7a40 ~5.4  ·  signal #d24317 ~4.6
 * Classic dark, each hue lifted until it reads as text on `high` (it was 2.7 to
 * 3.4:1 there), with the ink on it at ~5.3:1:
 *   crimson #e06474 ~4.66  ·  cobalt #588ae7 ~4.63  ·  emerald #14a154 ~4.66  ·  signal #e96036 ~4.62
 * Apricot: the pastels from the 2026-11-02 canvas. The deep shades keep each
 * pastel's hue, take the canvas's own deep apricot (#a84f25) as the model, and
 * are as light as they can be while clearing 4.5:1 as text on every surface up
 * to `high` and under white text. The canvas's #a84f25 itself reaches only
 * 4.3:1 on `high`, hence #a04b23. contrast.test.ts holds them to it.
 */
/**
 * The colour that stands for a preset in a picker (2026-11-13): Apricot's
 * pastel in both modes, which is light mode's soft and dark mode's strong;
 * Classic's one fill. Dark mode's soft is a deep container, which would make
 * the swatches look disabled.
 */
export function accentSwatch(preset: AccentPreset): { fill: string; on: string } {
  return { fill: preset.light.soft, on: preset.light.softOn };
}

export const ACCENT_PRESETS: Record<ThemeId, AccentPreset[]> = {
  apricot: [
    apricot("apricot", "Apricot", "#f2a97e", "#a04b23"),
    apricot("rose", "Rose", "#eea6b5", "#b23656"),
    apricot("butter", "Butter", "#f3d27a", "#7f5f1b"),
    apricot("sage", "Sage", "#a9c9a4", "#4e6c48"),
    apricot("sky", "Sky", "#a7c7e7", "#376891"),
  ],
  classic: [
    classic("crimson", "Crimson", "#c0263a", "#e06474"),
    classic("cobalt", "Cobalt", "#1f5fd6", "#588ae7"),
    classic("emerald", "Emerald", "#0f7a40", "#14a154"),
    classic("signal", "Signal Orange", "#d24317", "#e96036"),
  ],
};

export const DEFAULT_THEME: ThemeId = "apricot";
export const DEFAULT_MODE: Mode = "light";
export const DEFAULT_MODE_PREFERENCE: ModePreference = "light";
export const DEFAULT_ACCENTS: Record<ThemeId, string> = { apricot: "apricot", classic: "crimson" };

/**
 * What is saved: the theme, the mode preference and the mode it last resolved
 * to, the accent chosen in each theme, and the icon set. `mode` is what is
 * painted.
 */
export type AppearanceState = {
  theme: ThemeId;
  mode: Mode;
  modePreference: ModePreference;
  accents: Record<ThemeId, string>;
  icons: IconSetId;
};

/** What painting needs. */
export type Painted = Pick<AppearanceState, "theme" | "mode" | "accents">;

type AppearanceStore = AppearanceState & {
  setTheme: (t: ThemeId) => void;
  /** Chooses Light or Dark explicitly. */
  setMode: (m: Mode) => void;
  /** Chooses Light, Dark or System; System resolves through the device's colour scheme. */
  setModePreference: (p: ModePreference) => void;
  /** Sets the accent of the current theme. */
  setAccent: (id: string) => void;
  /** Chooses the set the app icons are drawn from. */
  setIcons: (id: IconSetId) => void;
};

function isThemeId(v: unknown): v is ThemeId {
  return v === "apricot" || v === "classic";
}

function isMode(v: unknown): v is Mode {
  return v === "light" || v === "dark";
}

function isModePreference(v: unknown): v is ModePreference {
  return v === "light" || v === "dark" || v === "system";
}

function isIconSetId(v: unknown): v is IconSetId {
  return ICON_SET_IDS.some((id) => id === v);
}

/**
 * The theme folder the backend is asked for icons from, or null for our own
 * pack, which asks for nothing. A theme follows the mode: its `-light` folder
 * in light, its `-dark` folder in dark.
 */
export function iconThemeFolder(state: Pick<AppearanceState, "icons" | "mode">): string | null {
  return state.icons === "imbatranimos" ? null : `${ICON_THEMES[state.icons].folder}-${state.mode}`;
}

/** Whether the backend's list of installed themes, each `id` a folder, holds both variants of a set. */
export function hasIconTheme(set: Exclude<IconSetId, "imbatranimos">, themes: readonly { id: string }[]): boolean {
  const { folder } = ICON_THEMES[set];
  return ["light", "dark"].every((mode) => themes.some((t) => t.id === `${folder}-${mode}`));
}

const DARK_QUERY = "(prefers-color-scheme: dark)";

/** The mode a preference paints right now. System reads the device; with no way to ask, it is light. */
export function resolveMode(preference: ModePreference): Mode {
  if (preference !== "system") return preference;
  if (typeof window === "undefined" || typeof window.matchMedia !== "function") return DEFAULT_MODE;
  return window.matchMedia(DARK_QUERY).matches ? "dark" : "light";
}

/**
 * Keeps `mode` in step with the device while System is chosen. Returns the
 * function that stops watching. Called once, by the app shell.
 */
export function watchSystemMode(): () => void {
  if (typeof window === "undefined" || typeof window.matchMedia !== "function") return () => undefined;
  const query = window.matchMedia(DARK_QUERY);
  const onChange = () => {
    const { modePreference, mode, setModePreference } = useAppearanceStore.getState();
    if (modePreference === "system" && resolveMode("system") !== mode) setModePreference("system");
  };
  onChange();
  query.addEventListener("change", onChange);
  return () => query.removeEventListener("change", onChange);
}

function isAccentOf(theme: ThemeId, id: unknown): id is string {
  return ACCENT_PRESETS[theme].some((p) => p.id === id);
}

/**
 * Read a saved appearance blob of any age.
 *
 * Before themes existed the blob was `{ theme: 'dark' | 'light', accent }`, its
 * `theme` meaning the mode. Such a machine moves to Apricot light once
 * (decisions-themes.md, 2026-11-02), keeping its old accent as Classic's.
 * Anything unreadable falls back to the defaults, per field: an icon set this
 * version doesn't know becomes our own.
 */
export function readAppearance(saved: unknown): AppearanceState {
  const s = (saved ?? {}) as Record<string, unknown>;
  if (isMode(s.theme)) {
    return {
      theme: DEFAULT_THEME,
      mode: DEFAULT_MODE,
      modePreference: DEFAULT_MODE_PREFERENCE,
      accents: {
        ...DEFAULT_ACCENTS,
        classic: isAccentOf("classic", s.accent) ? s.accent : DEFAULT_ACCENTS.classic,
      },
      icons: DEFAULT_ICON_SET,
    };
  }
  const accents = (s.accents ?? {}) as Record<string, unknown>;
  const savedMode = isMode(s.mode) ? s.mode : DEFAULT_MODE;
  const modePreference = isModePreference(s.modePreference) ? s.modePreference : savedMode;
  return {
    theme: isThemeId(s.theme) ? s.theme : DEFAULT_THEME,
    mode: resolveMode(modePreference),
    modePreference,
    accents: {
      apricot: isAccentOf("apricot", accents.apricot) ? accents.apricot : DEFAULT_ACCENTS.apricot,
      classic: isAccentOf("classic", accents.classic) ? accents.classic : DEFAULT_ACCENTS.classic,
    },
    icons: isIconSetId(s.icons) ? s.icons : DEFAULT_ICON_SET,
  };
}

/** The current theme's chosen accent, or its first preset if the saved id is gone. */
export function currentAccent(state: Pick<AppearanceState, "theme" | "accents">): AccentPreset {
  const presets = ACCENT_PRESETS[state.theme];
  return presets.find((p) => p.id === state.accents[state.theme]) ?? presets[0];
}

/** The current accent's colours in the current mode. */
export function accentColours(state: Painted): AccentColours {
  return currentAccent(state)[state.mode];
}

export const useAppearanceStore = create<AppearanceStore>()(
  persist(
    (set) => ({
      theme: DEFAULT_THEME,
      mode: DEFAULT_MODE,
      modePreference: DEFAULT_MODE_PREFERENCE,
      accents: DEFAULT_ACCENTS,
      icons: DEFAULT_ICON_SET,
      setTheme: (theme) => set({ theme }),
      setMode: (mode) => set({ mode, modePreference: mode }),
      setModePreference: (modePreference) => set({ modePreference, mode: resolveMode(modePreference) }),
      setAccent: (id) => set((s) => (isAccentOf(s.theme, id) ? { accents: { ...s.accents, [s.theme]: id } } : s)),
      setIcons: (icons) => set({ icons }),
    }),
    {
      name: "imbatranimos:appearance",
      storage: createJSONStorage(() => readFirstStorage),
      version: 1,
      migrate: (saved) => readAppearance(saved),
      merge: (saved, current) => (saved === undefined ? current : { ...current, ...readAppearance(saved) }),
      partialize: ({ theme, mode, modePreference, accents, icons }) => ({
        theme,
        mode,
        modePreference,
        accents,
        icons,
      }),
    },
  ),
);

/**
 * Push the theme, mode and accent onto the document root so the CSS vars
 * resolve: both accent pairs, strong and soft. `data-theme` keeps its name (the token blocks, the Terminal and the
 * docs site read it) and carries the mode, only ever `light` or `dark`, never
 * the System preference; `data-os-theme` carries the theme.
 */
export function applyAppearance(state: Painted): void {
  const accent = accentColours(state);
  const root = document.documentElement;
  root.setAttribute("data-os-theme", state.theme);
  root.setAttribute("data-theme", state.mode);
  root.style.setProperty("--accent", accent.strong);
  root.style.setProperty("--accent-on", accent.strongOn);
  root.style.setProperty("--accent-soft", accent.soft);
  root.style.setProperty("--accent-soft-on", accent.softOn);
}

/**
 * Paints the page now, and again whenever the theme, the mode or an accent changes. Called before the first render, so
 * a component that reads the colours from the page in an effect finds the new ones there. Returns what ends it.
 */
export function keepAppearanceOnPage(): () => void {
  applyAppearance(useAppearanceStore.getState());
  return useAppearanceStore.subscribe((now, before) => {
    if (now.theme !== before.theme || now.mode !== before.mode || now.accents !== before.accents) applyAppearance(now);
  });
}
