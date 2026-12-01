import { Injectable, NotFoundException } from "@nestjs/common";
import { DbService } from "../../db/db.service";
import { CreateAlarmDto, CreateWorldClockDto, ImportClockStateDto, UpdateAlarmDto } from "./dto/clock.dto";

export interface WorldClock {
  id: number;
  label: string;
  timeZone: string;
}

export interface Alarm {
  id: number;
  label: string;
  time: string;
  enabled: boolean;
  days: string;
  lastFiredAt: string | null;
  snoozedUntil: number | null;
}

interface WorldClockRow {
  id: number;
  label: string;
  time_zone: string;
}

interface AlarmRow {
  id: number;
  label: string;
  time_of_day: string;
  enabled: number;
  days: string;
  last_fired_at: string | null;
  snoozed_until: number | null;
}

const NO_REPEAT = "0000000";

function toWorldClock(row: WorldClockRow): WorldClock {
  return { id: row.id, label: row.label, timeZone: row.time_zone };
}

function toAlarm(row: AlarmRow): Alarm {
  return {
    id: row.id,
    label: row.label,
    time: row.time_of_day,
    enabled: row.enabled === 1,
    days: row.days,
    lastFiredAt: row.last_fired_at,
    snoozedUntil: row.snoozed_until,
  };
}

@Injectable()
export class ClockService {
  constructor(private readonly db: DbService) {}

  findWorldClocks(): WorldClock[] {
    const rows = this.db.db
      .prepare("SELECT id, label, time_zone FROM clock_world_clocks ORDER BY id ASC")
      .all() as WorldClockRow[];
    return rows.map(toWorldClock);
  }

  createWorldClock(dto: CreateWorldClockDto): WorldClock {
    const info = this.db.db
      .prepare("INSERT INTO clock_world_clocks (label, time_zone) VALUES (@label, @timeZone)")
      .run({ label: dto.label, timeZone: dto.timeZone });
    return this.getWorldClock(Number(info.lastInsertRowid));
  }

  removeWorldClock(id: number): void {
    const info = this.db.db.prepare("DELETE FROM clock_world_clocks WHERE id = ?").run(id);
    if (info.changes === 0) {
      throw new NotFoundException(`World clock ${id} not found`);
    }
  }

  private getWorldClock(id: number): WorldClock {
    const row = this.db.db
      .prepare("SELECT id, label, time_zone FROM clock_world_clocks WHERE id = ?")
      .get(id) as WorldClockRow;
    return toWorldClock(row);
  }

  findAlarms(): Alarm[] {
    const rows = this.db.db
      .prepare(
        `SELECT id, label, time_of_day, enabled, days, last_fired_at, snoozed_until
           FROM clock_alarms ORDER BY time_of_day ASC, id ASC`,
      )
      .all() as AlarmRow[];
    return rows.map(toAlarm);
  }

  createAlarm(dto: CreateAlarmDto): Alarm {
    const info = this.db.db
      .prepare(
        `INSERT INTO clock_alarms (label, time_of_day, days)
         VALUES (@label, @time, @days)`,
      )
      .run({
        label: dto.label ?? "",
        time: dto.time,
        days: dto.days ?? NO_REPEAT,
      });
    return this.getAlarm(Number(info.lastInsertRowid));
  }

  updateAlarm(id: number, dto: UpdateAlarmDto): Alarm {
    const existing = this.db.db.prepare("SELECT id FROM clock_alarms WHERE id = ?").get(id);
    if (!existing) throw new NotFoundException(`Alarm ${id} not found`);

    const fields: string[] = [];
    const values: Record<string, unknown> = { id };

    if (dto.label !== undefined) {
      fields.push("label = @label");
      values.label = dto.label;
    }
    if (dto.time !== undefined) {
      fields.push("time_of_day = @time");
      values.time = dto.time;
    }
    if (dto.enabled !== undefined) {
      fields.push("enabled = @enabled");
      values.enabled = dto.enabled ? 1 : 0;
    }
    if (dto.days !== undefined) {
      fields.push("days = @days");
      values.days = dto.days;
    }
    if (dto.lastFiredAt !== undefined) {
      fields.push("last_fired_at = @lastFiredAt");
      values.lastFiredAt = dto.lastFiredAt;
    }
    if (dto.snoozedUntil !== undefined) {
      fields.push("snoozed_until = @snoozedUntil");
      values.snoozedUntil = dto.snoozedUntil;
    }

    if (fields.length > 0) {
      this.db.db.prepare(`UPDATE clock_alarms SET ${fields.join(", ")} WHERE id = @id`).run(values);
    }
    return this.getAlarm(id);
  }

  removeAlarm(id: number): void {
    const info = this.db.db.prepare("DELETE FROM clock_alarms WHERE id = ?").run(id);
    if (info.changes === 0) {
      throw new NotFoundException(`Alarm ${id} not found`);
    }
  }

  private getAlarm(id: number): Alarm {
    const row = this.db.db
      .prepare(
        `SELECT id, label, time_of_day, enabled, days, last_fired_at, snoozed_until
           FROM clock_alarms WHERE id = ?`,
      )
      .get(id) as AlarmRow;
    return toAlarm(row);
  }

  importState(dto: ImportClockStateDto): {
    imported: boolean;
    worldClocks: number;
    alarms: number;
  } {
    const run = this.db.db.transaction(() => {
      let worldClocks = 0;
      let alarms = 0;

      const clockCount = this.count("clock_world_clocks");
      if (clockCount === 0 && dto.worldClocks?.length) {
        const insert = this.db.db.prepare("INSERT INTO clock_world_clocks (label, time_zone) VALUES (?, ?)");
        for (const w of dto.worldClocks) {
          insert.run(w.label, w.timeZone);
          worldClocks++;
        }
      }

      const alarmCount = this.count("clock_alarms");
      if (alarmCount === 0 && dto.alarms?.length) {
        const insert = this.db.db.prepare(
          `INSERT INTO clock_alarms (label, time_of_day, enabled, days)
           VALUES (?, ?, ?, ?)`,
        );
        for (const a of dto.alarms) {
          insert.run(a.label ?? "", a.time, a.enabled === false ? 0 : 1, a.days ?? "1111111");
          alarms++;
        }
      }

      return {
        imported: worldClocks + alarms > 0,
        worldClocks,
        alarms,
      };
    });
    return run();
  }

  private count(table: "clock_world_clocks" | "clock_alarms"): number {
    const row = this.db.db.prepare(`SELECT COUNT(*) AS n FROM ${table}`).get() as { n: number };
    return row.n;
  }
}
