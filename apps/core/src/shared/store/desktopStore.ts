import { create } from "zustand";
import { createJSONStorage, persist, type StateStorage } from "zustand/middleware";
import { prefsHydrated, prefsStorage } from "../../lib/prefs";

type IconPosition = {
  x: number;
  y: number;
  /**
   * True once the user has dragged this icon. Pinned icons keep their exact
   * coordinates forever; auto-placed icons are free to reflow when the viewport
   * changes or the app roster changes. Without this distinction the layout has
   * no way to tell "the user put it here" from "we computed this once at a
   * different window size", which is how stale coordinates ended up colliding
   * with freshly computed ones and icons drew on top of each other.
   */
  pinned?: boolean;
};

type DesktopStore = {
  iconPositions: Record<string, IconPosition>;
  seeded: boolean;
  launched: string[];
  /** A user drag — pins the icon. */
  updateIconPosition: (key: string, position: { x: number; y: number }) => void;
  /** An auto-layout placement — does not pin, and never overwrites a pin. */
  setAutoPositions: (positions: Record<string, { x: number; y: number }>) => void;
  /**
   * Auto-arrange: forget every user pin so the next layout pass
   * places all icons on the grid. Same persisted shape — un-pinning is the
   * whole verb, no "arranged" mode flag to keep in sync.
   */
  clearPins: () => void;
  /** Items that left the desktop: their records go with them. */
  forgetIcons: (keys: readonly string[]) => void;
  noteLaunched: (appIds: readonly string[], seeded?: boolean) => void;
};

type PersistedDesktop = Pick<DesktopStore, "iconPositions" | "seeded" | "launched">;

const LAUNCHER_SUFFIX = ".desktop";

export function launcherFileName(appId: string): string {
  return `${appId.replace(/[:/]/g, "-")}${LAUNCHER_SUFFIX}`;
}

/**
 * The fields of a saved value that can be used, each checked on its own: a damaged one is left out,
 * and so is an icon whose place isn't two numbers. The desktop draws from these without a check.
 */
function readDesktop(saved: unknown): Partial<PersistedDesktop> {
  const state = (saved ?? {}) as Record<keyof PersistedDesktop, unknown>;
  const good: Partial<PersistedDesktop> = {};
  if (typeof state.iconPositions === "object" && state.iconPositions !== null) {
    good.iconPositions = {};
    for (const [key, value] of Object.entries(state.iconPositions)) {
      const { x, y, pinned } = (value ?? {}) as Record<keyof IconPosition, unknown>;
      if (typeof x === "number" && typeof y === "number") good.iconPositions[key] = { x, y, pinned: pinned === true };
    }
  }
  if (typeof state.seeded === "boolean") good.seeded = state.seeded;
  if (Array.isArray(state.launched)) {
    good.launched = state.launched.filter((id: unknown): id is string => typeof id === "string");
  }
  return good;
}

export function migrateDesktopStore(persisted: unknown, version: number): PersistedDesktop {
  const state = readDesktop(persisted);
  const iconPositions: Record<string, IconPosition> = {};
  for (const [key, pos] of Object.entries(state.iconPositions ?? {})) {
    const pinned = version >= 1 && pos.pinned === true;
    const name = version < 2 && !key.endsWith(LAUNCHER_SUFFIX) ? launcherFileName(key) : key;
    if (iconPositions[name]?.pinned && !pinned) continue;
    iconPositions[name] = { x: pos.x, y: pos.y, pinned };
  }
  return {
    iconPositions,
    seeded: version >= 2 && state.seeded === true,
    launched: (version >= 2 && state.launched) || [],
  };
}

/**
 * zustand's persist writes a migrated state straight back, and that happens
 * at import, from the local mirror, before sign-in has read the server's copy.
 */
const desktopStorage: StateStorage = {
  getItem: (key) => prefsStorage.getItem(key),
  setItem: (key, value) => {
    if (prefsHydrated()) return prefsStorage.setItem(key, value);
  },
  removeItem: (key) => prefsStorage.removeItem(key),
};

export const useDesktopStore = create<DesktopStore>()(
  persist(
    (set) => ({
      iconPositions: {},
      seeded: false,
      launched: [],

      updateIconPosition: (key, position) =>
        set((state) => ({
          iconPositions: {
            ...state.iconPositions,
            [key]: { ...position, pinned: true },
          },
        })),

      setAutoPositions: (positions) =>
        set((state) => {
          const next = { ...state.iconPositions };
          let changed = false;
          for (const [key, pos] of Object.entries(positions)) {
            const prev = next[key];
            if (prev?.pinned) continue;
            if (prev && prev.x === pos.x && prev.y === pos.y) continue;
            next[key] = { ...pos, pinned: false };
            changed = true;
          }
          return changed ? { iconPositions: next } : state;
        }),

      forgetIcons: (keys) =>
        set((state) => {
          if (!keys.some((k) => k in state.iconPositions)) return state;
          const next = { ...state.iconPositions };
          for (const k of keys) delete next[k];
          return { iconPositions: next };
        }),

      clearPins: () =>
        set((state) => {
          const next: Record<string, IconPosition> = {};
          let changed = false;
          for (const [key, pos] of Object.entries(state.iconPositions)) {
            next[key] = pos.pinned ? { ...pos, pinned: false } : pos;
            if (pos.pinned) changed = true;
          }
          return changed ? { iconPositions: next } : state;
        }),

      noteLaunched: (appIds, seeded) =>
        set((state) => {
          const added = appIds.filter((id) => !state.launched.includes(id));
          const seededNow = seeded === true && !state.seeded;
          if (added.length === 0 && !seededNow) return state;
          return {
            launched: added.length === 0 ? state.launched : [...state.launched, ...added],
            seeded: state.seeded || seededNow,
          };
        }),
    }),
    {
      name: "desktop-storage",
      storage: createJSONStorage(() => desktopStorage),
      version: 2,
      merge: (saved, current) => ({ ...current, ...readDesktop(saved) }),
      partialize: (state): PersistedDesktop => ({
        iconPositions: state.iconPositions,
        seeded: state.seeded,
        launched: state.launched,
      }),
      migrate: (persisted, version) => migrateDesktopStore(persisted, version) as DesktopStore,
    },
  ),
);
