import dayjs, { type Dayjs } from "dayjs";

export const WEEKDAY_LABELS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"] as const;

export const HOURS = Array.from({ length: 24 }, (_, i) => i);

export const HOUR_HEIGHT = 48;

export function buildMonthGrid(anchor: Dayjs): Dayjs[][] {
  const startOfMonth = anchor.startOf("month");
  const gridStart = startOfMonth.subtract(startOfMonth.day(), "day");

  const weeks: Dayjs[][] = [];
  let cursor = gridStart;
  for (let w = 0; w < 6; w++) {
    const week: Dayjs[] = [];
    for (let d = 0; d < 7; d++) {
      week.push(cursor);
      cursor = cursor.add(1, "day");
    }
    weeks.push(week);
  }
  return weeks;
}

export function buildWeekDays(anchor: Dayjs): Dayjs[] {
  const start = anchor.startOf("week");
  return Array.from({ length: 7 }, (_, i) => start.add(i, "day"));
}

export function minutesSinceMidnight(ms: number): number {
  const d = dayjs(ms);
  return d.hour() * 60 + d.minute();
}

export function formatHourLabel(hour: number): string {
  if (hour === 0) return "12 AM";
  if (hour === 12) return "12 PM";
  return hour < 12 ? `${hour} AM` : `${hour - 12} PM`;
}
