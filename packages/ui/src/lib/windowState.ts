import type { FileChoice, SystemWindow } from "../system";

/** The most characters `system.window.saveState` takes. */
const MAX_CHARS = 512;
const MAX_PATH = 1024;
const ROOTS = new Set(["home", "notes"]);

/**
 * Keeps an object with the window: the first of `states` that fits, or nothing when none does. An app whose state can
 * grow past the limit hands over the whole one first and shorter ones after it.
 */
export function keepWindowState(win: SystemWindow, ...states: object[]): void {
  const fits = states.map((state) => JSON.stringify(state)).find((state) => state.length <= MAX_CHARS) ?? null;
  if (fits !== (win.savedState?.() ?? null)) win.saveState?.(fits);
}

/**
 * The object {@link keepWindowState} kept, or null when there is none. The browser's storage holds it, so whoever
 * reads it checks each value: {@link placeFrom} and {@link lineFrom} do that for a file and a line.
 */
export function readWindowState(win: SystemWindow): Record<string, unknown> | null {
  try {
    const kept: unknown = JSON.parse(win.savedState?.() ?? "null");
    return typeof kept === "object" && kept !== null && !Array.isArray(kept) ? (kept as Record<string, unknown>) : null;
  } catch {
    return null;
  }
}

/** A file or folder as a kept state names it, or null when that is no place inside one of the user's roots. */
export function placeFrom(root: unknown, path: unknown): FileChoice | null {
  if (typeof root !== "string" || typeof path !== "string" || !ROOTS.has(root)) return null;
  if (path.length > MAX_PATH || path.startsWith("/") || path.includes("\0")) return null;
  return path.split("/").includes("..") ? null : { root, path };
}

/** A line number as a kept state has it; the first line for anything else. */
export function lineFrom(value: unknown): number {
  return typeof value === "number" && Number.isSafeInteger(value) && value >= 1 ? value : 1;
}
