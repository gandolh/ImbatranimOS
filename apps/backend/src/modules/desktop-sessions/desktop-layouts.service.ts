import { Injectable, OnApplicationBootstrap } from "@nestjs/common";
import { DbService } from "../../db/db.service";
import { DesktopSessions, type DesktopListener } from "./desktop-sessions.service";

/** How long a tab without a windows socket counts as there after it last said so. It says so every 30 seconds. */
const LEASE_MS = 90_000;

/** The most the windows of one desktop may take, in bytes of UTF-8. */
export const MAX_LAYOUT_BYTES = 256 * 1024;

/** A desktop for a tab to go on with. `layout` is what its last tab wrote, by whatever version that tab ran. */
export interface LeftDesktop {
  id: string;
  layout: string;
}

/**
 * The windows of each desktop, one row for each, so that the next tab can go on with the desktop that was left last.
 *
 * A desktop is open while a tab holds its windows socket. A tab that has no such socket, on a machine without the
 * Wayland host, says that it is there with each write, for {@link LEASE_MS}. Everything else is left, and a tab takes
 * it with one statement, so two tabs never get the same one. Only the page that has the desktop writes its row.
 *
 * The rows outlive a restart of the server, as the programs don't. They go with their desktop otherwise: at a log off,
 * when it makes room for another one, at a password change or a restore, and after `DESKTOP_KEEP_HOURS`.
 */
@Injectable()
export class DesktopLayouts implements OnApplicationBootstrap, DesktopListener {
  constructor(
    private readonly db: DbService,
    private readonly desktops: DesktopSessions,
  ) {}

  /** The tabs that were open when the server stopped are most likely on their way back. */
  onApplicationBootstrap(): void {
    this.desktops.listen(this);
    const lease = Date.now() + LEASE_MS;
    this.run("UPDATE desktop_layouts SET left_at = @lease WHERE left_at IS NULL OR left_at > @lease", { lease });
  }

  /** Gives the page `tab` the desktop that was left last. It has {@link LEASE_MS} to open the desktop's socket. */
  takeLeft(tab: string): LeftDesktop | null {
    const now = Date.now();
    this.db.db.prepare("DELETE FROM desktop_layouts WHERE left_at <= ?").run(now - this.desktops.keepMs);
    const taken = this.db.db
      .prepare(
        `UPDATE desktop_layouts SET tab = @tab, left_at = @lease
          WHERE id = (SELECT id FROM desktop_layouts WHERE left_at <= @now ORDER BY left_at DESC LIMIT 1)
          RETURNING id, layout`,
      )
      .get({ tab, now, lease: now + LEASE_MS });
    return (taken as LeftDesktop | undefined) ?? null;
  }

  /**
   * Keeps the desktop's windows as the page `tab` has them; null when nothing is open, which leaves no row. `leaving`
   * says that the page is going away. False when another tab has the desktop.
   */
  save(id: string, tab: string, layout: string | null, leaving: boolean): boolean {
    const holder = this.desktops.windowsTab(id);
    if (holder !== undefined && holder !== tab) return false;
    const now = Date.now();
    const held = holder === undefined ? 0 : 1;
    const mayWrite = "(@held = 1 OR desktop_layouts.tab = @tab OR desktop_layouts.left_at <= @now)";
    if (layout === null) {
      this.db.db.prepare(`DELETE FROM desktop_layouts WHERE id = @id AND ${mayWrite}`).run({ id, tab, now, held });
      return this.db.db.prepare("SELECT 1 FROM desktop_layouts WHERE id = ?").get(id) === undefined;
    }
    const leftAt = held ? null : leaving ? now : now + LEASE_MS;
    const { changes } = this.db.db
      .prepare(
        `INSERT INTO desktop_layouts (id, tab, layout, left_at) VALUES (@id, @tab, @layout, @leftAt)
         ON CONFLICT (id) DO UPDATE SET tab = excluded.tab, layout = excluded.layout, left_at = excluded.left_at
          WHERE ${mayWrite}`,
      )
      .run({ id, tab, layout, leftAt, now, held });
    return changes > 0;
  }

  /** Whether `text` is in what the windows of a desktop keep, of one that a tab shows or that one may go on with. */
  names(text: string): boolean {
    if (!this.usable()) return false;
    const gone = Date.now() - this.desktops.keepMs;
    return (
      this.db.db
        .prepare(
          "SELECT 1 FROM desktop_layouts WHERE (left_at IS NULL OR left_at > ?) AND instr(layout, ?) > 0 LIMIT 1",
        )
        .get(gone, text) !== undefined
    );
  }

  held(id: string, tab: string | null): void {
    this.run("UPDATE desktop_layouts SET left_at = NULL, tab = COALESCE(@tab, tab) WHERE id = @id", { id, tab });
  }

  released(id: string, closedHere: boolean): void {
    const leftAt = Date.now() + (closedHere ? LEASE_MS : 0);
    this.run("UPDATE desktop_layouts SET left_at = @leftAt WHERE id = @id AND left_at IS NULL", { id, leftAt });
  }

  ended(id: string): void {
    this.run("DELETE FROM desktop_layouts WHERE id = @id", { id });
  }

  /** What memory says decides, not the row: after a restore the database is another one. */
  unseenEnded(): void {
    for (const id of this.ids()) if (this.desktops.windowsTab(id) === undefined) this.ended(id);
  }

  private ids(): string[] {
    return this.usable() ? (this.db.db.prepare("SELECT id FROM desktop_layouts").pluck().all() as string[]) : [];
  }

  /** For what happens to a desktop with no request behind it: at a shutdown the database may be closed already. */
  private run(sql: string, values: Record<string, unknown>): void {
    if (this.usable()) this.db.db.prepare(sql).run(values);
  }

  private usable(): boolean {
    return this.db.migrationFailure === null && this.db.db?.open;
  }
}
