import dayjs, { type Dayjs } from "dayjs";
import { CalendarClock, Repeat } from "lucide-react";
import { cn } from "@imbatranim/ui";
import { eventColorClass } from "../eventStyle";
import type { Occurrence } from "../recurrence";

type AgendaViewProps = {
  anchor: Dayjs;
  occurrences: Occurrence[];
  onOpen: (occurrence: Occurrence) => void;
  query: string;
};

export function AgendaView({ anchor, occurrences, onOpen, query }: AgendaViewProps) {
  const today = dayjs();

  const groups = new Map<string, Occurrence[]>();
  for (const occurrence of occurrences) {
    const key = dayjs(occurrence.start).format("YYYY-MM-DD");
    const existing = groups.get(key);
    if (existing) existing.push(occurrence);
    else groups.set(key, [occurrence]);
  }

  if (groups.size === 0) {
    return (
      <div className="text-on-surface-variant flex h-full flex-col items-center justify-center gap-1 px-6 text-center">
        <CalendarClock size={20} />
        <p className="text-control">
          {query
            ? `Nothing matches “${query}” in this range.`
            : `Nothing scheduled from ${anchor.format("MMM D, YYYY")} onwards.`}
        </p>
        {!query && <p className="text-label">Switch to Month or Week to add something.</p>}
      </div>
    );
  }

  return (
    <div className="h-full overflow-y-auto">
      {[...groups.entries()].map(([key, dayOccurrences]) => {
        const day = dayjs(key);
        const isToday = day.isSame(today, "day");
        return (
          <div key={key}>
            <div className="border-outline-variant bg-surface-container-low sticky top-0 z-10 flex items-center gap-2 border-y px-3 py-1">
              <span
                className={cn(
                  "text-label flex h-5 min-w-5 items-center justify-center px-1 font-semibold",
                  isToday ? "bg-primary text-on-primary" : "text-on-surface",
                )}
              >
                {day.date()}
              </span>
              <span className="text-on-surface-variant text-label font-semibold tracking-wide uppercase">
                {day.format("ddd, MMMM YYYY")}
              </span>
              {isToday && <span className="text-primary text-label font-semibold">Today</span>}
            </div>

            {dayOccurrences.map((occurrence) => {
              const { event } = occurrence;
              const multiDay = !dayjs(occurrence.start).isSame(dayjs(occurrence.end), "day");
              return (
                <button
                  key={`${event.id}-${occurrence.occurrenceDate}`}
                  type="button"
                  onClick={() => onOpen(occurrence)}
                  className="border-outline-variant hover:bg-surface-container focus-visible:ring-primary flex w-full items-start gap-2 border-b px-3 py-1.5 text-left outline-none focus-visible:ring-2 focus-visible:ring-inset"
                >
                  <span
                    className={cn(
                      "text-label mt-0.5 w-16 shrink-0 border-l-2 px-1 tabular-nums",
                      eventColorClass(event.color),
                    )}
                  >
                    {event.allDay ? "All day" : dayjs(occurrence.start).format("HH:mm")}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="text-on-surface text-control block truncate font-semibold">{event.title}</span>
                    <span className="text-on-surface-variant text-label flex flex-wrap items-center gap-x-2">
                      {!event.allDay && (
                        <span>
                          until{" "}
                          {multiDay
                            ? dayjs(occurrence.end).format("MMM D, HH:mm")
                            : dayjs(occurrence.end).format("HH:mm")}
                        </span>
                      )}
                      {event.allDay && multiDay && <span>through {dayjs(occurrence.end).format("MMM D")}</span>}
                      {event.recurrence && (
                        <span className="flex items-center gap-0.5">
                          <Repeat size={9} />
                          repeats
                        </span>
                      )}
                      {event.notes && <span className="truncate">{event.notes}</span>}
                    </span>
                  </span>
                </button>
              );
            })}
          </div>
        );
      })}
    </div>
  );
}
