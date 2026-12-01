import dayjs from "dayjs";
import { occurrenceDateOf } from "./recurrence";
import type { CalendarEvent, CalendarEventInput, EditScope } from "./types";

export type SeriesPlan = {
  patch?: Partial<CalendarEventInput>;
  create?: CalendarEventInput;
  deleteOriginal?: boolean;
};

export type EditedFields = Omit<CalendarEventInput, "recurrence" | "exceptions"> & {
  recurrence?: CalendarEventInput["recurrence"];
};

export type EditedOccurrence = {
  seriesStart: number;
  occurrenceStart: number;
  occurrenceDate: string;
  index: number;
  isFirst: boolean;
};

function dayBefore(date: string): string {
  return dayjs(date).subtract(1, "day").format("YYYY-MM-DD");
}

export function planEdit(
  event: CalendarEvent,
  occurrence: EditedOccurrence,
  edited: EditedFields,
  scope: EditScope,
): SeriesPlan {
  if (!event.recurrence) {
    return { patch: { ...edited, recurrence: edited.recurrence ?? null } };
  }

  if (scope === "all") {
    const shift = edited.start - occurrence.occurrenceStart;
    const duration = edited.end - edited.start;
    const newStart = occurrence.seriesStart + shift;
    return {
      patch: {
        ...edited,
        start: newStart,
        end: newStart + duration,
        recurrence: edited.recurrence !== undefined ? edited.recurrence : event.recurrence,
      },
    };
  }

  if (scope === "single") {
    return {
      patch: { exceptions: [...event.exceptions, occurrence.occurrenceDate] },
      create: { ...edited, recurrence: null, exceptions: [] },
    };
  }

  if (occurrence.isFirst) {
    return planEdit(event, occurrence, edited, "all");
  }

  const cut = occurrence.occurrenceDate;
  const ruleWasEdited = edited.recurrence !== undefined;
  const rule = ruleWasEdited ? edited.recurrence : event.recurrence;
  const remainingCount =
    event.recurrence.count !== undefined ? Math.max(1, event.recurrence.count - occurrence.index) : undefined;

  return {
    patch: {
      recurrence: { ...event.recurrence, until: dayBefore(cut), count: undefined },
      exceptions: event.exceptions.filter((date) => date < cut),
    },
    create: {
      ...edited,
      recurrence: rule
        ? {
            ...rule,
            until: ruleWasEdited ? rule.until : event.recurrence.until,
            count: remainingCount,
          }
        : null,
      exceptions: event.exceptions.filter((date) => date >= cut),
    },
  };
}

export function planDelete(event: CalendarEvent, occurrence: EditedOccurrence, scope: EditScope): SeriesPlan {
  if (!event.recurrence || scope === "all") return { deleteOriginal: true };

  if (scope === "single") {
    return { patch: { exceptions: [...event.exceptions, occurrence.occurrenceDate] } };
  }

  if (occurrence.isFirst) return { deleteOriginal: true };

  const cut = occurrence.occurrenceDate;
  return {
    patch: {
      recurrence: { ...event.recurrence, until: dayBefore(cut), count: undefined },
      exceptions: event.exceptions.filter((date) => date < cut),
    },
  };
}

export function needsScopeChoice(event: CalendarEvent): boolean {
  return event.recurrence !== null;
}

export function occurrenceOf(event: CalendarEvent, start: number, index = 0): EditedOccurrence {
  return {
    seriesStart: event.start,
    occurrenceStart: start,
    occurrenceDate: occurrenceDateOf(start),
    index,
    isFirst: occurrenceDateOf(start) === occurrenceDateOf(event.start),
  };
}
