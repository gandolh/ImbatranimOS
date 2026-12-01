import { useEffect } from "react";
import dayjs from "dayjs";
import { useSystem } from "@imbatranim/ui";
import { expandOccurrences } from "./recurrence";
import { peekEvents } from "./queries/calendarQueries";

const CHECK_INTERVAL_MS = 60_000;

const FIRE_WINDOW_MS = 90_000;

const LOOKAHEAD_MS = 31 * 24 * 60 * 60 * 1000;

const notified = new Set<string>();

const MAX_NOTIFIED = 500;

function remember(key: string): void {
  if (notified.size >= MAX_NOTIFIED) {
    const oldest = notified.values().next().value;
    if (oldest !== undefined) notified.delete(oldest);
  }
  notified.add(key);
}

export function useCalendarReminders(): void {
  const system = useSystem();
  useEffect(() => {
    function check() {
      const now = Date.now();
      for (const event of peekEvents()) {
        if (!event.reminderMinutes) continue;
        const offsetMs = event.reminderMinutes * 60_000;

        for (const occurrence of expandOccurrences(event, now, now + LOOKAHEAD_MS)) {
          const trigger = occurrence.start - offsetMs;
          if (now < trigger || now >= trigger + FIRE_WINDOW_MS) continue;

          const key = `${event.id}:${occurrence.occurrenceDate}`;
          if (notified.has(key)) continue;
          remember(key);
          void system.schedule.claim("calendar", String(event.id), trigger).then((claimed) => {
            if (!claimed) return;
            system.notify({
              title: event.title,
              body: event.allDay
                ? `Today · ${dayjs(occurrence.start).format("MMM D")}`
                : `Starting at ${dayjs(occurrence.start).format("HH:mm")}`,
              level: "info",
            });
          });
        }
      }
    }

    check();
    const id = setInterval(check, CHECK_INTERVAL_MS);
    return () => clearInterval(id);
  }, [system]);
}
