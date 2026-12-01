export type TimerEntry = {
  id: string;
  label: string;
  durationMs: number;
  endAt: number | null;
  pausedRemainingMs: number;
  running: boolean;
  fired: boolean;
};

export const DEFAULT_TIMER_MS = 5 * 60 * 1000;

export function createTimer(id: string, label: string, durationMs: number): TimerEntry {
  return {
    id,
    label,
    durationMs,
    endAt: null,
    pausedRemainingMs: durationMs,
    running: false,
    fired: false,
  };
}

export function remainingMs(timer: TimerEntry, now: number): number {
  if (timer.running && timer.endAt !== null) {
    return Math.min(timer.durationMs, Math.max(0, timer.endAt - now));
  }
  return timer.pausedRemainingMs;
}

export function isDue(timer: TimerEntry, now: number): boolean {
  return timer.running && timer.endAt !== null && !timer.fired && now >= timer.endAt;
}

export function start(timer: TimerEntry, now: number): TimerEntry {
  if (timer.running) return timer;
  const remaining = timer.pausedRemainingMs > 0 ? timer.pausedRemainingMs : timer.durationMs;
  return {
    ...timer,
    running: true,
    fired: false,
    endAt: now + remaining,
    pausedRemainingMs: remaining,
  };
}

export function pause(timer: TimerEntry, now: number): TimerEntry {
  if (!timer.running || timer.endAt === null) return timer;
  return {
    ...timer,
    running: false,
    endAt: null,
    pausedRemainingMs: Math.max(0, timer.endAt - now),
  };
}

export function reset(timer: TimerEntry): TimerEntry {
  return {
    ...timer,
    running: false,
    endAt: null,
    pausedRemainingMs: timer.durationMs,
    fired: false,
  };
}

export function setDuration(timer: TimerEntry, durationMs: number): TimerEntry {
  if (timer.running) return timer;
  return { ...timer, durationMs, pausedRemainingMs: durationMs, fired: false };
}

export function complete(timer: TimerEntry): TimerEntry {
  return { ...timer, running: false, endAt: null, pausedRemainingMs: 0, fired: true };
}

export const MAX_TIMER_MS = 24 * 60 * 60 * 1000;

export function parseDurationInput(text: string): number | null {
  const trimmed = text.trim();
  if (trimmed === "") return null;

  if (trimmed.includes(":")) {
    const parts = trimmed.split(":");
    if (parts.length > 3) return null;
    if (!parts.every((p) => /^\d{1,3}$/.test(p.trim()))) return null;
    const numbers = parts.map((p) => Number(p.trim()));
    const [h, m, s] = parts.length === 3 ? numbers : [0, ...numbers];
    if (parts.length === 3 && (m > 59 || s > 59)) return null;
    if (parts.length === 2 && s > 59) return null;
    const ms = (h * 3600 + m * 60 + s) * 1000;
    if (ms <= 0 || ms > MAX_TIMER_MS) return null;
    return ms;
  }

  const minutes = Number(trimmed);
  if (!Number.isFinite(minutes) || minutes <= 0) return null;
  const ms = Math.round(minutes * 60_000);
  if (ms <= 0 || ms > MAX_TIMER_MS) return null;
  return ms;
}

export function completionBody(timer: TimerEntry, formatted: string): string {
  return timer.label ? `“${timer.label}” (${formatted}) reached zero.` : `Your ${formatted} countdown reached zero.`;
}
