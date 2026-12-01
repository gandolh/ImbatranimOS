import type { SystemProgress, SystemProgressState } from "@imbatranim/ui";

const STATES: Record<string, SystemProgressState> = {
  "0": "none",
  "1": "normal",
  "2": "error",
  "3": "indeterminate",
  "4": "paused",
};

export function parseProgress(payload: string): SystemProgress | null {
  const [kind, code, percent] = payload.split(";");
  const state = kind === "4" && code !== undefined ? STATES[code] : undefined;
  if (!state) return null;
  const value = Number(percent);
  if (
    state === "none" ||
    state === "indeterminate" ||
    percent === undefined ||
    percent === "" ||
    !Number.isFinite(value)
  ) {
    return { state };
  }
  return { state, value: Math.min(100, Math.max(0, Math.round(value))) };
}

export const PROGRESS_RESET_MS = 15_000;

export type ProgressReporter = {
  report(payload: string): boolean;
  clear(): void;
  dispose(): void;
};

export function progressReporter(show: (progress: SystemProgress) => void): ProgressReporter {
  let timer: ReturnType<typeof setTimeout> | null = null;
  let shown = false;
  const stop = () => {
    if (timer !== null) clearTimeout(timer);
    timer = null;
  };
  const clear = () => {
    stop();
    if (!shown) return;
    shown = false;
    show({ state: "none" });
  };
  return {
    report(payload) {
      const progress = parseProgress(payload);
      if (!progress) return false;
      stop();
      if (progress.state === "none") {
        clear();
        return true;
      }
      shown = true;
      show(progress);
      timer = setTimeout(clear, PROGRESS_RESET_MS);
      return true;
    },
    clear,
    dispose: stop,
  };
}
