import { Injectable } from "@nestjs/common";
import { DbService } from "../../db/db.service";
import type { PrefEntryDto, PrefsMap } from "./dto/prefs.dto";

export type PrefListener = (key: string, value: string | null) => void;

@Injectable()
export class PrefsService {
  private readonly listeners = new Set<PrefListener>();

  constructor(private readonly db: DbService) {}

  onChange(listener: PrefListener): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  private changed(key: string, value: string | null): void {
    for (const listener of this.listeners) {
      try {
        listener(key, value);
      } catch {
        // the write already happened
      }
    }
  }

  all(): PrefsMap {
    const rows = this.db.db.prepare("SELECT key, value FROM prefs").all() as {
      key: string;
      value: string;
    }[];
    const out: PrefsMap = {};
    for (const row of rows) out[row.key] = row.value;
    return out;
  }

  get(key: string): string | null {
    const row = this.db.db.prepare("SELECT value FROM prefs WHERE key = ?").get(key) as { value: string } | undefined;
    return row?.value ?? null;
  }

  put(entries: PrefEntryDto[]): {
    written: number;
    updatedAt: Record<string, string>;
  } {
    const upsert = this.db.db.prepare(
      `INSERT INTO prefs (key, value, updated_at)
       VALUES (@key, @value, CURRENT_TIMESTAMP)
       ON CONFLICT(key) DO UPDATE
         SET value = excluded.value, updated_at = CURRENT_TIMESTAMP`,
    );
    this.db.db.transaction((batch: PrefEntryDto[]) => {
      for (const entry of batch) {
        upsert.run({ key: entry.key, value: entry.value });
      }
    })(entries);

    const updatedAt: Record<string, string> = {};
    if (entries.length > 0) {
      const read = this.db.db.prepare("SELECT updated_at AS updatedAt FROM prefs WHERE key = ?");
      for (const entry of entries) {
        const row = read.get(entry.key) as { updatedAt?: string } | undefined;
        if (row?.updatedAt) updatedAt[entry.key] = row.updatedAt;
      }
    }
    for (const entry of entries) this.changed(entry.key, entry.value);
    return { written: entries.length, updatedAt };
  }

  remove(key: string): void {
    this.db.db.prepare("DELETE FROM prefs WHERE key = ?").run(key);
    this.changed(key, null);
  }
}
