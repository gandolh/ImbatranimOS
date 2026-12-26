import { useCallback, useState } from "react";
import type { SortDir, SortKey } from "../lib/fileSort";

export type ViewMode = "details" | "icons";

export type FileViewSettings = {
  sortKey: SortKey;
  sortDir: SortDir;
  showHidden: boolean;
  viewMode: ViewMode;
};

const STORAGE_KEY = "imbatranim:file-manager:view";

const DEFAULTS: FileViewSettings = {
  sortKey: "name",
  sortDir: "asc",
  showHidden: false,
  viewMode: "details",
};

const SORT_KEYS = new Set<string>(["name", "size", "modified"]);
const SORT_DIRS = new Set<string>(["asc", "desc"]);
const VIEW_MODES = new Set<string>(["details", "icons"]);

function loadSettings(): FileViewSettings {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return DEFAULTS;
    const parsed = JSON.parse(raw) as Partial<FileViewSettings>;
    return {
      sortKey: SORT_KEYS.has(parsed.sortKey as string) ? (parsed.sortKey as SortKey) : DEFAULTS.sortKey,
      sortDir: SORT_DIRS.has(parsed.sortDir as string) ? (parsed.sortDir as SortDir) : DEFAULTS.sortDir,
      showHidden: typeof parsed.showHidden === "boolean" ? parsed.showHidden : DEFAULTS.showHidden,
      viewMode: VIEW_MODES.has(parsed.viewMode as string) ? (parsed.viewMode as ViewMode) : DEFAULTS.viewMode,
    };
  } catch {
    return DEFAULTS;
  }
}

function saveSettings(settings: FileViewSettings): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(settings));
  } catch {
    // quota exceeded or private mode — silently skip
  }
}

/** `kept` is the view the window had before a reload; anything but a view's name is left aside. */
export function useFileViewSettings(kept?: unknown) {
  const [settings, setSettings] = useState<FileViewSettings>(() => {
    const saved = loadSettings();
    return VIEW_MODES.has(kept as string) ? { ...saved, viewMode: kept as ViewMode } : saved;
  });

  const update = useCallback((patch: Partial<FileViewSettings>) => {
    setSettings((prev) => {
      const next = { ...prev, ...patch };
      saveSettings(next);
      return next;
    });
  }, []);

  const setSort = useCallback(
    (next: { key: SortKey; dir: SortDir }) => update({ sortKey: next.key, sortDir: next.dir }),
    [update],
  );
  const toggleHidden = useCallback(
    () =>
      setSettings((prev) => {
        const next = { ...prev, showHidden: !prev.showHidden };
        saveSettings(next);
        return next;
      }),
    [],
  );
  const setViewMode = useCallback((viewMode: ViewMode) => update({ viewMode }), [update]);

  return {
    sort: { key: settings.sortKey, dir: settings.sortDir },
    showHidden: settings.showHidden,
    viewMode: settings.viewMode,
    setSort,
    toggleHidden,
    setViewMode,
  };
}
