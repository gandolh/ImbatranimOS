import { useCallback, useState } from "react";
import { PLAYBACK_RATES } from "../lib/transport";
import { forgetPosition, rememberPosition, resumeKey, shouldRemember } from "../lib/resume";
import type { RepeatMode } from "../lib/queueOrder";

export type MediaPrefs = {
  volume: number;
  muted: boolean;
  rate: number;
  repeat: RepeatMode;
  shuffle: boolean;
  resume: Record<string, number>;
};

const STORAGE_KEY = "imbatranim:media-player:prefs";

const DEFAULTS: MediaPrefs = {
  volume: 1,
  muted: false,
  rate: 1,
  repeat: "off",
  shuffle: false,
  resume: {},
};

const REPEATS = new Set<string>(["off", "one", "all"]);

function validResume(value: unknown): Record<string, number> {
  if (typeof value !== "object" || value === null) return {};
  const out: Record<string, number> = {};
  for (const [key, seconds] of Object.entries(value as Record<string, unknown>)) {
    if (typeof seconds === "number" && Number.isFinite(seconds) && seconds > 0) {
      out[key] = seconds;
    }
  }
  return out;
}

function load(): MediaPrefs {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return DEFAULTS;
    const parsed = JSON.parse(raw) as Partial<MediaPrefs>;
    return {
      volume:
        typeof parsed.volume === "number" && parsed.volume >= 0 && parsed.volume <= 1 ? parsed.volume : DEFAULTS.volume,
      muted: typeof parsed.muted === "boolean" ? parsed.muted : DEFAULTS.muted,
      rate: PLAYBACK_RATES.includes(parsed.rate as (typeof PLAYBACK_RATES)[number])
        ? (parsed.rate as number)
        : DEFAULTS.rate,
      repeat: REPEATS.has(parsed.repeat as string) ? (parsed.repeat as RepeatMode) : DEFAULTS.repeat,
      shuffle: typeof parsed.shuffle === "boolean" ? parsed.shuffle : DEFAULTS.shuffle,
      resume: validResume(parsed.resume),
    };
  } catch {
    return DEFAULTS;
  }
}

function save(prefs: MediaPrefs): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(prefs));
  } catch {
    // A full or blocked storage must not take playback down with it.
  }
}

export function useMediaPrefs() {
  const [prefs, setPrefs] = useState<MediaPrefs>(load);

  const update = useCallback((patch: Partial<MediaPrefs>) => {
    setPrefs((prev) => {
      const next = { ...prev, ...patch };
      save(next);
      return next;
    });
  }, []);

  const rememberProgress = useCallback((root: string, path: string, position: number, duration: number) => {
    const key = resumeKey(root, path);
    setPrefs((prev) => {
      const keep = shouldRemember(position, duration);
      const resume = keep ? rememberPosition(prev.resume, key, Math.floor(position)) : forgetPosition(prev.resume, key);
      if (resume === prev.resume) return prev;
      if (Object.keys(resume).length === Object.keys(prev.resume).length && resume[key] === prev.resume[key]) {
        return prev;
      }
      const next = { ...prev, resume };
      save(next);
      return next;
    });
  }, []);

  const clearProgress = useCallback((root: string, path: string) => {
    setPrefs((prev) => {
      const next = { ...prev, resume: forgetPosition(prev.resume, resumeKey(root, path)) };
      save(next);
      return next;
    });
  }, []);

  return { prefs, update, rememberProgress, clearProgress };
}
