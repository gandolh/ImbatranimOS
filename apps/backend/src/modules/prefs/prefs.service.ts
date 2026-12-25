import { BadRequestException, Injectable } from "@nestjs/common";
import { DbService } from "../../db/db.service";
import { MAX_PREF_KEYS, type PrefEntryDto, type PrefsMap } from "./dto/prefs.dto";

/** Told after a dotfile is written (value) or reset (null). */
export type PrefListener = (key: string, value: string | null) => void;

/**
 * Durable user config — the dotfiles half of the ephemeral-session work's split.
 *
 * The layering grill settled the model as SSH: a **session** is per-tab and dies
 * with the tab, while **user config** belongs to the account and follows you to
 * any browser, the way `.bashrc` follows you to any login. Wallpaper, accent,
 * icon positions and the disabled-app set were in `localStorage`, which is
 * neither — tied to one browser, lost on a different device or cleared storage,
 * and shared between tabs that should not share anything.
 *
 * **The value is opaque here on purpose.** The server stores whatever JSON a
 * store hands it and never parses or validates the shape. Giving the backend a
 * schema for every client store would mean a backend change every time a store
 * gains a field, and a version skew bug the first time the two disagreed. The
 * client owns the meaning; this owns durability and access control.
 */
@Injectable()
export class PrefsService {
  private readonly listeners = new Set<PrefListener>();

  constructor(private readonly db: DbService) {}

  /**
   * Hear every write and reset, as the key and the new value (null once
   * reset). Returns the way to stop listening. A listener that throws
   * never fails the write.
   */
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

  /** Every dotfile, key → serialised JSON. */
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

  /**
   * Upsert a batch, in one transaction.
   *
   * One transaction rather than a loop of writes because a desktop change often
   * touches two stores at once (switching theme rewrites appearance; dragging an
   * icon rewrites the desktop layout) and a half-applied batch would leave the
   * next boot hydrating an inconsistent pair.
   *
   * The response echoes each key's `updated_at`. The column already
   * existed and the client ignored it; returning it gives a two-browser
   * conflict a timestamp to reason with. Whole-key last-writer-wins stays the
   * merge rule — this is durability information, not a version check.
   *
   * A batch that adds a key past {@link MAX_PREF_KEYS} is refused whole. A
   * change of a key that is there goes through, also in a store that holds
   * more than that.
   */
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
    const count = this.db.db.prepare("SELECT COUNT(*) FROM prefs").pluck();
    this.db.db.transaction((batch: PrefEntryDto[]) => {
      const before = count.get() as number;
      for (const entry of batch) {
        upsert.run({ key: entry.key, value: entry.value });
      }
      const after = count.get() as number;
      if (after > before && after > MAX_PREF_KEYS) {
        throw new BadRequestException(`The settings hold at most ${MAX_PREF_KEYS} keys`);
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
