import { Injectable } from "@nestjs/common";
import { DbService } from "../../db/db.service";
import type { ScheduleDomain } from "./dto/claim.dto";

const PRUNE_AFTER_MS = 7 * 24 * 60 * 60 * 1000;

@Injectable()
export class ScheduleService {
  constructor(private readonly db: DbService) {}

  claim(domain: ScheduleDomain, itemId: string, occurrenceMs: number): boolean {
    const now = Date.now();
    this.db.db.prepare(`DELETE FROM schedule_fired WHERE fired_at < ?`).run(now - PRUNE_AFTER_MS);

    const result = this.db.db
      .prepare(
        `INSERT OR IGNORE INTO schedule_fired (domain, item_id, occurrence_ms, fired_at)
         VALUES (?, ?, ?, ?)`,
      )
      .run(domain, itemId, occurrenceMs, now);
    return result.changes === 1;
  }
}
