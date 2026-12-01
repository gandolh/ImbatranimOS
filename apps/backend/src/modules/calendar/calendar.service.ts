import { Injectable, NotFoundException } from "@nestjs/common";
import { DbService } from "../../db/db.service";
import { CreateEventDto, ImportEventsDto, RecurrenceDto, UpdateEventDto } from "./dto/calendar.dto";

export interface Recurrence {
  freq: "daily" | "weekly" | "monthly" | "yearly";
  interval: number;
  byWeekday?: number[];
  until?: string;
  count?: number;
}

export interface CalendarEvent {
  id: number;
  title: string;
  start: number;
  end: number;
  allDay: boolean;
  notes?: string;
  color?: string;
  reminderMinutes?: number;
  recurrence: Recurrence | null;
  exceptions: string[];
}

interface EventRow {
  id: number;
  title: string;
  start_ms: number;
  end_ms: number;
  all_day: number;
  notes: string | null;
  color: string | null;
  reminder_minutes: number | null;
  rrule_freq: string | null;
  rrule_interval: number | null;
  rrule_by_weekday: string | null;
  rrule_until: string | null;
  rrule_count: number | null;
  exceptions: string;
}

function splitList(value: string | null): string[] {
  if (!value) return [];
  return value.split(",").filter((part) => part !== "");
}

function toEvent(row: EventRow): CalendarEvent {
  const recurrence: Recurrence | null = row.rrule_freq
    ? {
        freq: row.rrule_freq as Recurrence["freq"],
        interval: row.rrule_interval ?? 1,
        ...(row.rrule_by_weekday ? { byWeekday: splitList(row.rrule_by_weekday).map(Number) } : {}),
        ...(row.rrule_until ? { until: row.rrule_until } : {}),
        ...(row.rrule_count !== null ? { count: row.rrule_count } : {}),
      }
    : null;

  return {
    id: row.id,
    title: row.title,
    start: row.start_ms,
    end: row.end_ms,
    allDay: row.all_day === 1,
    ...(row.notes ? { notes: row.notes } : {}),
    ...(row.color ? { color: row.color } : {}),
    ...(row.reminder_minutes !== null ? { reminderMinutes: row.reminder_minutes } : {}),
    recurrence,
    exceptions: splitList(row.exceptions),
  };
}

function recurrenceValues(recurrence: RecurrenceDto | null | undefined) {
  if (!recurrence) {
    return {
      rrule_freq: null,
      rrule_interval: null,
      rrule_by_weekday: null,
      rrule_until: null,
      rrule_count: null,
    };
  }
  return {
    rrule_freq: recurrence.freq,
    rrule_interval: recurrence.interval,
    rrule_by_weekday: recurrence.byWeekday?.length ? recurrence.byWeekday.join(",") : null,
    rrule_until: recurrence.until ?? null,
    rrule_count: recurrence.count ?? null,
  };
}

const SELECT_COLUMNS = `id, title, start_ms, end_ms, all_day, notes, color,
       reminder_minutes, rrule_freq, rrule_interval, rrule_by_weekday,
       rrule_until, rrule_count, exceptions`;

@Injectable()
export class CalendarService {
  constructor(private readonly db: DbService) {}

  findAll(): CalendarEvent[] {
    const rows = this.db.db
      .prepare(`SELECT ${SELECT_COLUMNS} FROM calendar_events ORDER BY start_ms ASC, id ASC`)
      .all() as EventRow[];
    return rows.map(toEvent);
  }

  create(dto: CreateEventDto): CalendarEvent {
    const info = this.insert(dto);
    return this.get(Number(info));
  }

  private insert(dto: CreateEventDto): number | bigint {
    const info = this.db.db
      .prepare(
        `INSERT INTO calendar_events (
           title, start_ms, end_ms, all_day, notes, color, reminder_minutes,
           rrule_freq, rrule_interval, rrule_by_weekday, rrule_until, rrule_count,
           exceptions
         ) VALUES (
           @title, @start_ms, @end_ms, @all_day, @notes, @color, @reminder_minutes,
           @rrule_freq, @rrule_interval, @rrule_by_weekday, @rrule_until, @rrule_count,
           @exceptions
         )`,
      )
      .run({
        title: dto.title,
        start_ms: dto.start,
        end_ms: dto.end,
        all_day: dto.allDay ? 1 : 0,
        notes: dto.notes ?? null,
        color: dto.color ?? null,
        reminder_minutes: dto.reminderMinutes ?? null,
        ...recurrenceValues(dto.recurrence),
        exceptions: (dto.exceptions ?? []).join(","),
      });
    return info.lastInsertRowid;
  }

  update(id: number, dto: UpdateEventDto): CalendarEvent {
    const existing = this.db.db.prepare("SELECT id FROM calendar_events WHERE id = ?").get(id);
    if (!existing) throw new NotFoundException(`Event ${id} not found`);

    const fields: string[] = [];
    const values: Record<string, unknown> = { id };

    const set = (column: string, key: string, value: unknown) => {
      fields.push(`${column} = @${key}`);
      values[key] = value;
    };

    if (dto.title !== undefined) set("title", "title", dto.title);
    if (dto.start !== undefined) set("start_ms", "start_ms", dto.start);
    if (dto.end !== undefined) set("end_ms", "end_ms", dto.end);
    if (dto.allDay !== undefined) set("all_day", "all_day", dto.allDay ? 1 : 0);
    if (dto.notes !== undefined) set("notes", "notes", dto.notes ?? null);
    if (dto.color !== undefined) set("color", "color", dto.color ?? null);
    if (dto.reminderMinutes !== undefined) set("reminder_minutes", "reminder_minutes", dto.reminderMinutes ?? null);
    if (dto.exceptions !== undefined) set("exceptions", "exceptions", dto.exceptions.join(","));

    if (dto.recurrence !== undefined) {
      const recurrence = recurrenceValues(dto.recurrence);
      for (const [column, value] of Object.entries(recurrence)) {
        set(column, column, value);
      }
    }

    if (fields.length > 0) {
      fields.push("updated_at = CURRENT_TIMESTAMP");
      this.db.db.prepare(`UPDATE calendar_events SET ${fields.join(", ")} WHERE id = @id`).run(values);
    }
    return this.get(id);
  }

  remove(id: number): void {
    const info = this.db.db.prepare("DELETE FROM calendar_events WHERE id = ?").run(id);
    if (info.changes === 0) {
      throw new NotFoundException(`Event ${id} not found`);
    }
  }

  private get(id: number): CalendarEvent {
    const row = this.db.db.prepare(`SELECT ${SELECT_COLUMNS} FROM calendar_events WHERE id = ?`).get(id) as EventRow;
    return toEvent(row);
  }

  importEvents(dto: ImportEventsDto): {
    imported: number;
    skipped: "not-empty" | null;
  } {
    const run = this.db.db.transaction(() => {
      if (dto.onlyIfEmpty) {
        const row = this.db.db.prepare("SELECT COUNT(*) AS n FROM calendar_events").get() as { n: number };
        if (row.n > 0) return { imported: 0, skipped: "not-empty" as const };
      }
      let imported = 0;
      for (const event of dto.events) {
        this.insert(event);
        imported++;
      }
      return { imported, skipped: null };
    });
    return run();
  }
}
