import { useCallback, useState } from "react";

export type MarkdownViewSettings = {
  splitRatio: number;
  outlineOpen: boolean;
  syncScroll: boolean;
};

const STORAGE_KEY = "imbatranim:notepad:view";

export const MIN_RATIO = 0.2;
export const MAX_RATIO = 0.8;

const DEFAULTS: MarkdownViewSettings = {
  splitRatio: 0.5,
  outlineOpen: false,
  syncScroll: true,
};

export function clampRatio(value: number): number {
  if (!Number.isFinite(value)) return DEFAULTS.splitRatio;
  return Math.min(MAX_RATIO, Math.max(MIN_RATIO, value));
}

function load(): MarkdownViewSettings {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return DEFAULTS;
    const parsed = JSON.parse(raw) as Partial<MarkdownViewSettings>;
    return {
      splitRatio: typeof parsed.splitRatio === "number" ? clampRatio(parsed.splitRatio) : DEFAULTS.splitRatio,
      outlineOpen: typeof parsed.outlineOpen === "boolean" ? parsed.outlineOpen : DEFAULTS.outlineOpen,
      syncScroll: typeof parsed.syncScroll === "boolean" ? parsed.syncScroll : DEFAULTS.syncScroll,
    };
  } catch {
    return DEFAULTS;
  }
}

function save(settings: MarkdownViewSettings): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(settings));
  } catch {
    // A full or blocked storage must not take the editor down with it.
  }
}

export function useMarkdownView() {
  const [settings, setSettings] = useState<MarkdownViewSettings>(load);

  const update = useCallback((patch: Partial<MarkdownViewSettings>) => {
    setSettings((prev) => {
      const next = { ...prev, ...patch };
      save(next);
      return next;
    });
  }, []);

  const dragRatio = useCallback((ratio: number) => {
    setSettings((prev) => ({ ...prev, splitRatio: clampRatio(ratio) }));
  }, []);

  const commitRatio = useCallback(() => {
    setSettings((prev) => {
      save(prev);
      return prev;
    });
  }, []);

  return { settings, update, dragRatio, commitRatio };
}
