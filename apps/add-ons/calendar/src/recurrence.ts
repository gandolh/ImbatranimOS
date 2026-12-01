import dayjs, { type Dayjs } from "dayjs";
import type { CalendarEvent, RecurrenceRule } from "./types";

export type Occurrence = {
  event: CalendarEvent;
  start: number;
  end: number;
  occurrenceDate: string;
  index: number;
  isRepeat: boolean;
};

export const MAX_OCCURRENCES = 750;

export const ISO_DATE = "YYYY-MM-DD";

export function occurrenceDateOf(ms: number): string {
  return dayjs(ms).format(ISO_DATE);
}

export const WEEKDAY_SHORT = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"] as const;

export function describeRule(rule: RecurrenceRule | null): string {
  if (!rule) return "Does not repeat";
  const every = rule.interval > 1 ? `every ${rule.interval} ` : "";
  let base: string;
  switch (rule.freq) {
    case "daily":
      base = rule.interval > 1 ? `Every ${rule.interval} days` : "Daily";
      break;
    case "weekly": {
      const days = rule.byWeekday?.length
        ? rule.byWeekday
            .slice()
            .sort((a, b) => a - b)
            .map((d) => WEEKDAY_SHORT[d])
            .join(", ")
        : null;
      base = days
        ? `${every ? `Every ${rule.interval} weeks` : "Weekly"} on ${days}`
        : every
          ? `Every ${rule.interval} weeks`
          : "Weekly";
      break;
    }
    case "monthly":
      base = rule.interval > 1 ? `Every ${rule.interval} months` : "Monthly";
      break;
    case "yearly":
      base = rule.interval > 1 ? `Every ${rule.interval} years` : "Yearly";
      break;
  }
  if (rule.count) return `${base}, ${rule.count} times`;
  if (rule.until) return `${base}, until ${dayjs(rule.until).format("MMM D, YYYY")}`;
  return base;
}

function* startInstants(first: Dayjs, rule: RecurrenceRule): Generator<Dayjs> {
  const interval = Math.max(1, Math.trunc(rule.interval));

  if (rule.freq === "weekly") {
    const wanted =
      rule.byWeekday && rule.byWeekday.length > 0 ? [...new Set(rule.byWeekday)].sort((a, b) => a - b) : [first.day()];
    let weekStart = first.subtract(first.day(), "day");
    for (;;) {
      for (const day of wanted) {
        const candidate = weekStart.add(day, "day").hour(first.hour()).minute(first.minute()).second(0).millisecond(0);
        if (!candidate.isBefore(first, "minute")) yield candidate;
      }
      weekStart = weekStart.add(interval, "week");
    }
  }

  if (rule.freq === "daily") {
    let cursor = first;
    for (;;) {
      yield cursor;
      cursor = cursor.add(interval, "day");
    }
  }

  if (rule.freq === "monthly") {
    const dayOfMonth = first.date();
    let month = first.startOf("month");
    for (;;) {
      if (month.daysInMonth() >= dayOfMonth) {
        const candidate = month.date(dayOfMonth).hour(first.hour()).minute(first.minute()).second(0).millisecond(0);
        if (!candidate.isBefore(first, "minute")) yield candidate;
      }
      month = month.add(interval, "month");
    }
  }

  if (rule.freq === "yearly") {
    const month = first.month();
    const dayOfMonth = first.date();
    let year = first.startOf("year");
    for (;;) {
      const target = year.month(month);
      if (target.daysInMonth() >= dayOfMonth) {
        const candidate = target.date(dayOfMonth).hour(first.hour()).minute(first.minute()).second(0).millisecond(0);
        if (!candidate.isBefore(first, "minute")) yield candidate;
      }
      year = year.add(interval, "year");
    }
  }
}

export function expandOccurrences(event: CalendarEvent, rangeStart: number, rangeEnd: number): Occurrence[] {
  const durationMs = Math.max(0, event.end - event.start);
  const rule = event.recurrence;

  if (!rule) {
    if (event.end < rangeStart || event.start >= rangeEnd) return [];
    return [
      {
        event,
        start: event.start,
        end: event.end,
        occurrenceDate: occurrenceDateOf(event.start),
        index: 0,
        isRepeat: false,
      },
    ];
  }

  const exceptions = new Set(event.exceptions);
  const first = dayjs(event.start);
  const untilEnd = rule.until ? dayjs(rule.until).endOf("day").valueOf() : null;
  const hasSeriesLimit = rule.count !== undefined || untilEnd !== null;
  const out: Occurrence[] = [];
  let index = 0;

  for (const instant of startInstants(first, rule)) {
    const start = instant.valueOf();
    if (untilEnd !== null && start > untilEnd) break;
    if (rule.count !== undefined && index >= rule.count) break;
    if (hasSeriesLimit ? index >= MAX_OCCURRENCES : out.length >= MAX_OCCURRENCES) break;

    const end = start + durationMs;
    const date = occurrenceDateOf(start);
    const thisIndex = index;
    index++;

    if (exceptions.has(date)) continue;

    if (end < rangeStart) continue;
    if (start >= rangeEnd) break;

    out.push({
      event,
      start,
      end,
      occurrenceDate: date,
      index: thisIndex,
      isRepeat: thisIndex > 0,
    });
  }

  return out;
}

export function expandAll(events: CalendarEvent[], rangeStart: number, rangeEnd: number): Occurrence[] {
  return events
    .flatMap((event) => expandOccurrences(event, rangeStart, rangeEnd))
    .sort((a, b) => a.start - b.start || a.end - b.end);
}

export function occurrencesOnDay(occurrences: Occurrence[], day: Dayjs): Occurrence[] {
  const dayStart = day.startOf("day").valueOf();
  const dayEnd = day.endOf("day").valueOf();
  return occurrences.filter((o) => o.start <= dayEnd && o.end >= dayStart);
}

export function spansMultipleDays(o: Occurrence): boolean {
  return !dayjs(o.start).isSame(dayjs(o.end), "day");
}
