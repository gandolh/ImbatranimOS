import type { CalendarEventInput } from "./types";

export const LEGACY_KEY = "imbatranimos:calendar";

const MAX_TITLE = 300;
const MAX_NOTES = 10_000;

const MAX_REMINDER_MINUTES = 40_320;

export type LegacyState = {
  events: CalendarEventInput[];
  skipped: number;
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function finiteInt(value: unknown): number | null {
  return typeof value === "number" && Number.isFinite(value) ? Math.trunc(value) : null;
}

export function readLegacyCalendarState(raw: string | null): LegacyState | null {
  if (!raw) return null;

  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return null;
  }
  if (!isRecord(parsed)) return null;

  const state = isRecord(parsed.state) ? parsed.state : parsed;
  if (!Array.isArray(state.events)) return null;

  const events: CalendarEventInput[] = [];
  let skipped = 0;

  for (const entry of state.events) {
    if (!isRecord(entry)) {
      skipped++;
      continue;
    }
    const title = typeof entry.title === "string" ? entry.title.trim() : "";
    const start = finiteInt(entry.start);
    const end = finiteInt(entry.end);
    if (title === "" || start === null) {
      skipped++;
      continue;
    }

    const allDay = entry.allDay === true;
    const safeEnd = end !== null && end >= start ? end : start + 60 * 60_000;

    const notes = typeof entry.notes === "string" ? entry.notes.slice(0, MAX_NOTES).trim() : "";
    const reminder = finiteInt(entry.reminderMinutes);

    events.push({
      title: title.slice(0, MAX_TITLE),
      start,
      end: safeEnd,
      allDay,
      ...(notes ? { notes } : {}),
      ...(reminder !== null && reminder > 0 && reminder <= MAX_REMINDER_MINUTES ? { reminderMinutes: reminder } : {}),
      recurrence: null,
      exceptions: [],
    });
  }

  if (events.length === 0 && skipped === 0) return null;
  return { events, skipped };
}

export function describeMigration(count: number): string {
  return `${count} event${count === 1 ? "" : "s"} moved out of this browser and into your computer, so your calendar is the same from anywhere you open it.`;
}
