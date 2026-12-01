export type Frequency = "daily" | "weekly" | "monthly" | "yearly";

export type RecurrenceRule = {
  freq: Frequency;
  interval: number;
  byWeekday?: number[];
  until?: string;
  count?: number;
};

export type EventColor = "blue" | "green" | "amber" | "red" | "purple" | "slate";

export type CalendarEvent = {
  id: number;
  title: string;
  start: number;
  end: number;
  allDay: boolean;
  notes?: string;
  color?: EventColor;
  reminderMinutes?: number;
  recurrence: RecurrenceRule | null;
  exceptions: string[];
};

export type CalendarEventInput = {
  title: string;
  start: number;
  end: number;
  allDay: boolean;
  notes?: string;
  color?: EventColor;
  reminderMinutes?: number;
  recurrence?: RecurrenceRule | null;
  exceptions?: string[];
};

export type EditScope = "single" | "following" | "all";

export type EventDialogState =
  | { mode: "create"; start: number; end: number; allDay: boolean }
  | {
      mode: "edit";
      event: CalendarEvent;
      occurrenceStart: number;
      occurrenceEnd: number;
      occurrenceDate: string;
      occurrenceIndex: number;
    };
