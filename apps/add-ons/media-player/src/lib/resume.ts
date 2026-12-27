import { clampSeek } from "./transport";

export const RESUME_MIN_SECONDS = 60;

export const RESUME_TAIL_SECONDS = 15;

export const RESUME_MAX_ENTRIES = 200;

export function resumeKey(root: string, path: string): string {
  return `${root}:${path}`;
}

export function shouldRemember(position: number, duration: number): boolean {
  if (!Number.isFinite(position) || !Number.isFinite(duration)) return false;
  if (position < RESUME_MIN_SECONDS) return false;
  return position <= duration - RESUME_TAIL_SECONDS;
}

export function shouldResume(stored: number | undefined, duration: number): boolean {
  if (stored === undefined) return false;
  if (!Number.isFinite(duration) || duration <= 0) return false;
  return stored >= RESUME_MIN_SECONDS && stored <= duration - RESUME_TAIL_SECONDS;
}

export function rememberPosition(
  map: Readonly<Record<string, number>>,
  key: string,
  position: number,
  cap = RESUME_MAX_ENTRIES,
): Record<string, number> {
  const next: Record<string, number> = {};
  for (const [k, v] of Object.entries(map)) {
    if (k !== key) next[k] = v;
  }
  next[key] = position;
  const keys = Object.keys(next);
  if (keys.length <= cap) return next;
  const trimmed: Record<string, number> = {};
  for (const k of keys.slice(keys.length - cap)) trimmed[k] = next[k];
  return trimmed;
}

export function forgetPosition(map: Readonly<Record<string, number>>, key: string): Record<string, number> {
  const next: Record<string, number> = {};
  for (const [k, v] of Object.entries(map)) {
    if (k !== key) next[k] = v;
  }
  return next;
}

/** Where a track starts once its length is known, and whether that is a place remembered from another time. */
export function firstSecond(
  track: { startAt: number | null; resumeAt: number | null },
  duration: number,
): { second: number; isResumed: boolean } {
  const { startAt, resumeAt } = track;
  if (startAt !== null) return { second: clampSeek(startAt, duration) ?? 0, isResumed: false };
  if (resumeAt === null || !shouldResume(resumeAt, duration)) return { second: 0, isResumed: false };
  return { second: resumeAt, isResumed: true };
}
