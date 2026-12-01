import { currentHHmm } from "./format";

export type DayMask = string;

export const NO_REPEAT: DayMask = "0000000";
export const EVERY_DAY: DayMask = "1111111";
export const WEEKDAYS: DayMask = "1111100";

export const DAY_LABELS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"] as const;
export const DAY_LETTERS = ["M", "T", "W", "T", "F", "S", "S"] as const;

export function isValidDayMask(mask: string): boolean {
  return /^[01]{7}$/.test(mask);
}

export function dayIndex(date: Date): number {
  return (date.getDay() + 6) % 7;
}

export function toggleDay(mask: DayMask, index: number): DayMask {
  const chars = [...(isValidDayMask(mask) ? mask : NO_REPEAT)];
  chars[index] = chars[index] === "1" ? "0" : "1";
  return chars.join("");
}

export function repeatsOn(mask: DayMask, index: number): boolean {
  return isValidDayMask(mask) && mask[index] === "1";
}

export function describeDays(mask: DayMask): string {
  if (!isValidDayMask(mask) || mask === NO_REPEAT) return "Once";
  if (mask === EVERY_DAY) return "Every day";
  if (mask === WEEKDAYS) return "Weekdays";
  if (mask === "0000011") return "Weekends";
  return DAY_LABELS.filter((_, i) => mask[i] === "1").join(", ");
}

export function minuteKey(now: Date): string {
  return `${now.toDateString()} ${currentHHmm(now)}`;
}

export type SchedulableAlarm = {
  time: string;
  enabled: boolean;
  days: DayMask;
  lastFiredAt: string | null;
  snoozedUntil: number | null;
};

export const LATE_FIRE_WINDOW_MS = 90_000;

export type DueOccurrence = {
  reason: "snooze" | "scheduled";
  occurrenceMs: number;
};

export function dueOccurrence(alarm: SchedulableAlarm, now: Date, sinceMs: number): DueOccurrence | null {
  if (!alarm.enabled) return null;

  if (alarm.snoozedUntil !== null) {
    return now.getTime() >= alarm.snoozedUntil ? { reason: "snooze", occurrenceMs: alarm.snoozedUntil } : null;
  }

  const nowMs = now.getTime();
  const [hh, mm] = alarm.time.split(":").map(Number);
  for (const dayOffset of [0, -1]) {
    const day = new Date(now);
    day.setDate(day.getDate() + dayOffset);
    const occurrence = new Date(day.getFullYear(), day.getMonth(), day.getDate(), hh, mm, 0, 0);
    const occurrenceMs = occurrence.getTime();

    if (occurrenceMs <= sinceMs || occurrenceMs > nowMs) continue;
    if (nowMs - occurrenceMs > LATE_FIRE_WINDOW_MS) continue;
    if (alarm.days !== NO_REPEAT && !repeatsOn(alarm.days, dayIndex(occurrence))) continue;
    if (alarm.lastFiredAt === minuteKey(occurrence)) continue;
    return { reason: "scheduled", occurrenceMs };
  }
  return null;
}

export function dueReason(alarm: SchedulableAlarm, now: Date): "snooze" | "scheduled" | null {
  const minuteStart = new Date(now);
  minuteStart.setSeconds(0, 0);
  return dueOccurrence(alarm, now, minuteStart.getTime() - 1)?.reason ?? null;
}

export const SNOOZE_MS = 5 * 60 * 1000;
export const SNOOZE_LABEL = "Snooze 5 min";

export function firedPatch(
  alarm: SchedulableAlarm,
  now: Date,
): { lastFiredAt: string; snoozedUntil: null; enabled?: false } {
  const patch = { lastFiredAt: minuteKey(now), snoozedUntil: null } as const;
  return alarm.days === NO_REPEAT ? { ...patch, enabled: false } : patch;
}

export function snoozePatch(nowMs: number): { enabled: true; snoozedUntil: number } {
  return { enabled: true, snoozedUntil: nowMs + SNOOZE_MS };
}
