export const MIN_FONT_SIZE = 8;
export const MAX_FONT_SIZE = 28;
export const DEFAULT_FONT_SIZE = 13;
export const FONT_SIZE_STEP = 1;

const STORAGE_KEY = "imbatranim:terminal:font-size";

export function clampFontSize(size: number): number {
  if (!Number.isFinite(size)) return DEFAULT_FONT_SIZE;
  return Math.min(MAX_FONT_SIZE, Math.max(MIN_FONT_SIZE, Math.round(size)));
}

export function loadFontSize(): number {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw === null) return DEFAULT_FONT_SIZE;
    const parsed = Number(raw);
    if (!Number.isFinite(parsed) || parsed <= 0) return DEFAULT_FONT_SIZE;
    return clampFontSize(parsed);
  } catch {
    return DEFAULT_FONT_SIZE;
  }
}

export function saveFontSize(size: number): void {
  try {
    localStorage.setItem(STORAGE_KEY, String(clampFontSize(size)));
  } catch {
    // quota exceeded or private mode — the size still applies for this session
  }
}

export function stepFontSize(current: number, direction: 1 | -1 | 0): number {
  if (direction === 0) return DEFAULT_FONT_SIZE;
  return clampFontSize(current + direction * FONT_SIZE_STEP);
}
