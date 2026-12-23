import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";
import { prefsStorage } from "../../lib/prefs";

type StartupStore = {
  /** App ids, in the order they should open. */
  apps: string[];
  /** Add or remove one app, keeping the rest of the order intact. */
  toggle: (id: string) => void;
  /** Move an entry one place earlier or later. A no-op at either end. */
  move: (id: string, delta: -1 | 1) => void;
  /** Replace the list wholesale — used by "Use my current windows". */
  setApps: (ids: string[]) => void;
  clear: () => void;
};

function unique(ids: string[]): string[] {
  return [...new Set(ids)];
}

export const useStartupStore = create<StartupStore>()(
  persist(
    (set) => ({
      apps: [],
      toggle: (id) =>
        set((s) => ({
          apps: s.apps.includes(id) ? s.apps.filter((a) => a !== id) : [...s.apps, id],
        })),
      move: (id, delta) =>
        set((s) => {
          const from = s.apps.indexOf(id);
          const to = from + delta;
          if (from === -1 || to < 0 || to >= s.apps.length) return s;
          const next = [...s.apps];
          [next[from], next[to]] = [next[to], next[from]];
          return { apps: next };
        }),
      setApps: (ids) => set({ apps: unique(ids) }),
      clear: () => set({ apps: [] }),
    }),
    {
      name: "imbatranimos:startup",
      storage: createJSONStorage(() => prefsStorage),
      // A damaged saved value leaves the store as it is.
      merge: (saved, current) =>
        Array.isArray((saved as Partial<StartupStore> | undefined)?.apps)
          ? { ...current, ...(saved as Partial<StartupStore>) }
          : current,
    },
  ),
);
