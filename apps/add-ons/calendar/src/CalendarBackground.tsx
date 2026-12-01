import { useCalendarReminders } from "./reminders";
import { useEventsQuery } from "./queries/calendarQueries";

const EVENTS_REFETCH_MS = 60_000;

export function CalendarBackground() {
  useEventsQuery({ refetchIntervalMs: EVENTS_REFETCH_MS });
  useCalendarReminders();
  return null;
}
