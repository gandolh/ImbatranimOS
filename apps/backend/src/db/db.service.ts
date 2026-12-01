import { Injectable, Optional, OnModuleInit, OnModuleDestroy } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import Database from "better-sqlite3";
import { existsSync, renameSync, rmSync } from "fs";
import type { Env } from "../config/env.schema";
import { LogService } from "../modules/logs/log.service";

const DUPLICATE_COLUMN = /duplicate column name/i;
const ALREADY_RENAMED = /no such column/i;

function isAlreadyApplied(err: unknown, pattern: RegExp): boolean {
  return pattern.test(err instanceof Error ? err.message : String(err));
}

export const LEDGER_VERSION = 19;

@Injectable()
export class DbService implements OnModuleInit, OnModuleDestroy {
  db: Database.Database;

  migrationFailure: string | null = null;

  constructor(
    private readonly config: ConfigService<Env, true>,
    @Optional() private readonly logs?: LogService,
  ) {}

  onModuleInit() {
    try {
      this.open();
    } catch (err) {
      this.migrationFailure = `the database could not be opened: ${err instanceof Error ? err.message : String(err)}`;
      console.error(`[db] ${this.migrationFailure}`);
    }
  }

  private open(): void {
    this.db = new Database(this.config.get("DB_PATH"));
    this.db.pragma("journal_mode = WAL");
    this.migrate();
  }

  reopen(): void {
    if (this.db?.open) this.db.close();
    this.open();
  }

  path(): string {
    return this.config.get("DB_PATH");
  }

  snapshotTo(destPath: string): void {
    this.db.prepare("VACUUM INTO ?").run(destPath);
  }

  replaceWith(sourcePath: string): void {
    const target = this.path();
    const previous = `${target}.previous`;
    this.db.close();
    const hadPrevious = existsSync(target);
    for (const suffix of ["-wal", "-shm"]) {
      rmSync(target + suffix, { force: true });
    }
    if (hadPrevious) renameSync(target, previous);
    try {
      renameSync(sourcePath, target);
      this.open();
      if (this.migrationFailure) throw new Error(this.migrationFailure);
    } catch (err) {
      if (this.db?.open) this.db.close();
      for (const suffix of ["", "-wal", "-shm"]) {
        rmSync(target + suffix, { force: true });
      }
      if (hadPrevious) {
        renameSync(previous, target);
        this.open();
      }
      throw err;
    }
    if (hadPrevious) rmSync(previous, { force: true });
  }

  onModuleDestroy() {
    if (this.db?.open) {
      this.db.close();
    }
  }

  migrate() {
    const steps: { toVersion: number; name: string; run: () => void }[] = [
      { toVersion: 1, name: "baseline", run: () => this.stepBaseline() },
      {
        toVersion: 2,
        name: "sticky-note-columns",
        run: () => this.stepStickyNoteColumns(),
      },
      { toVersion: 3, name: "todo-columns", run: () => this.stepTodoColumns() },
      {
        toVersion: 4,
        name: "bookmark-shape",
        run: () => this.stepBookmarkShape(),
      },
      {
        toVersion: 5,
        name: "totp-last-step",
        run: () => this.stepTotpLastStep(),
      },
      { toVersion: 6, name: "backfills", run: () => this.stepBackfills() },
      {
        toVersion: 7,
        name: "drop-old-auth",
        run: () => this.stepDropOldAuth(),
      },
      {
        toVersion: 8,
        name: "local-identity",
        run: () => this.stepLocalIdentity(),
      },
      {
        toVersion: 9,
        name: "browser-profile",
        run: () => this.stepBrowserProfile(),
      },
      {
        toVersion: 10,
        name: "marketplace-apps",
        run: () => this.stepMarketplaceApps(),
      },
      {
        toVersion: 11,
        name: "marketplace-url-apps",
        run: () => this.stepMarketplaceUrlApps(),
      },
      {
        toVersion: 12,
        name: "marketplace-entries",
        run: () => this.stepMarketplaceEntries(),
      },
      { toVersion: 13, name: "file-modes", run: () => this.stepFileModes() },
      { toVersion: 14, name: "file-grants", run: () => this.stepFileGrants() },
      {
        toVersion: 15,
        name: "file-grant-listing",
        run: () => this.stepFileGrantListing(),
      },
      {
        toVersion: 16,
        name: "git-recent-app",
        run: () => this.stepGitRecentApp(),
      },
      {
        toVersion: 17,
        name: "recent-writable",
        run: () => this.stepRecentWritable(),
      },
      { toVersion: 18, name: "recent-kind", run: () => this.stepRecentKind() },
      {
        toVersion: 19,
        name: "file-grant-assets",
        run: () => this.stepFileGrantAssets(),
      },
    ];

    const current = Number(this.db.pragma("user_version", { simple: true }));
    for (const step of steps) {
      if (step.toVersion <= current) continue;
      try {
        this.db.transaction(() => {
          step.run();
          this.db.pragma(`user_version = ${step.toVersion}`);
        })();
      } catch (err) {
        this.reportMigrationFailure(step.toVersion, step.name, err);
        return;
      }
    }
    this.migrationFailure = null;
  }

  private reportMigrationFailure(toVersion: number, name: string, err: unknown): void {
    const code = (err as { code?: string } | undefined)?.code ?? "unknown";
    const message = err instanceof Error ? err.message : String(err);
    this.migrationFailure = `migration ${toVersion} (${name}) failed: ${code} — ${message}`;

    console.error(`[db] ${this.migrationFailure}`);
    try {
      this.logs?.record("error", "db.migrate.failed", this.migrationFailure, {
        toVersion,
        step: name,
        code,
      });
    } catch {
      // The log table may itself be the casualty. The flag and the stdout
      // line above are the durable record in that case.
    }
  }

  private stepBaseline() {
    const recentCols = this.db.prepare(`PRAGMA table_info(recent_files)`).all() as { name: string }[];
    if (recentCols.length > 0 && !recentCols.some((c) => c.name === "root")) {
      this.db.exec(`DROP TABLE recent_files`);
    }

    this.db.exec(`
      CREATE TABLE IF NOT EXISTS sticky_notes (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        content TEXT NOT NULL DEFAULT '',
        pos_x INTEGER NOT NULL DEFAULT 100,
        pos_y INTEGER NOT NULL DEFAULT 100,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
      );

      CREATE TABLE IF NOT EXISTS todos (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        text TEXT NOT NULL,
        completed INTEGER NOT NULL DEFAULT 0,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
      );

      CREATE TABLE IF NOT EXISTS bookmark_groups (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        name TEXT NOT NULL,
        icon TEXT
      );

      CREATE TABLE IF NOT EXISTS bookmark_links (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        group_id INTEGER NOT NULL REFERENCES bookmark_groups(id) ON DELETE CASCADE,
        title TEXT NOT NULL,
        href TEXT NOT NULL,
        icon TEXT
      );

      -- Speeds up the per-group link lookup and the ON DELETE CASCADE fan-out.
      CREATE INDEX IF NOT EXISTS idx_bookmark_links_group
        ON bookmark_links(group_id);

      -- Clock: world clocks + alarms, moved out of the viewing
      -- browser's localStorage so they belong to the container. The stopwatch
      -- and countdown timers are session state and deliberately absent.
      CREATE TABLE IF NOT EXISTS clock_world_clocks (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        label TEXT NOT NULL,
        time_zone TEXT NOT NULL,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP
      );

      -- time_of_day rather than time: a 24h "HH:mm" string in the viewer's
      -- local wall-clock time, compared as text (which sorts correctly because
      -- it is zero-padded). days is a 7-char '0'/'1' weekday mask,
      -- Monday-first; all zeros means "ring once, then disable yourself".
      CREATE TABLE IF NOT EXISTS clock_alarms (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        label TEXT NOT NULL DEFAULT '',
        time_of_day TEXT NOT NULL,
        enabled INTEGER NOT NULL DEFAULT 1,
        days TEXT NOT NULL DEFAULT '0000000',
        last_fired_at TEXT,
        snoozed_until INTEGER,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP
      );

      -- Calendar: events moved out of the viewing browser's
      -- localStorage, sharing Clock's shape. Recurrence is stored as a RULE, not
      -- as materialised instances -- a weekly standup is one row, and the client
      -- expands only the range it is painting. rrule_* are all NULL for a
      -- one-off. rrule_by_weekday is a comma-joined Sunday-first index list
      -- ("1,3,5"); exceptions is comma-joined YYYY-MM-DD start days that were
      -- deleted or detached from the series. Times are epoch ms with local
      -- wall-clock meaning; there is deliberately no timezone column.
      CREATE TABLE IF NOT EXISTS calendar_events (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        title TEXT NOT NULL,
        start_ms INTEGER NOT NULL,
        end_ms INTEGER NOT NULL,
        all_day INTEGER NOT NULL DEFAULT 0,
        notes TEXT,
        color TEXT,
        reminder_minutes INTEGER,
        rrule_freq TEXT,
        rrule_interval INTEGER,
        rrule_by_weekday TEXT,
        rrule_until TEXT,
        rrule_count INTEGER,
        exceptions TEXT NOT NULL DEFAULT '',
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
      );

      CREATE INDEX IF NOT EXISTS idx_calendar_events_start
        ON calendar_events(start_ms);

      -- Git repos the user has opened. A table of its own rather than
      -- reusing recent_files: that one is Notes' (a bare path, no root), and
      -- folding two meanings into one table is the shapeless-blob-store pattern
      -- this repo has refused since the clock fixes. UNIQUE(root, path) makes "open it
      -- again" an upsert of the timestamp rather than a duplicate row.
      CREATE TABLE IF NOT EXISTS git_recent_repos (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        root TEXT NOT NULL,
        path TEXT NOT NULL,
        last_opened DATETIME DEFAULT CURRENT_TIMESTAMP,
        UNIQUE(root, path)
      );

      -- OS-wide recent files. Replaces Notepad's private recents:
      -- every opener records (root, path, appId), and the Start menu, file
      -- picker and palette consume. UNIQUE(root, path) makes reopening an
      -- upsert of the timestamp; app_id remembers which app to reopen with.
      -- Dotfiles: durable user config, keyed by store name and
      -- holding that store's serialised state as JSON. The SSH analogy the
      -- layering grill settled on: your window layout is the session and dies
      -- with the tab, but your wallpaper and accent are dotfiles -- they belong
      -- to the account and follow you to any browser. Single user, so no owner
      -- column; the global SessionGuard is the whole access story.
      CREATE TABLE IF NOT EXISTS prefs (
        key TEXT PRIMARY KEY,
        value TEXT NOT NULL,
        updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
      );

      CREATE TABLE IF NOT EXISTS recent_files (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        root TEXT NOT NULL,
        path TEXT NOT NULL,
        app_id TEXT NOT NULL,
        last_opened DATETIME DEFAULT CURRENT_TIMESTAMP,
        UNIQUE(root, path)
      );

      -- Scheduler claims: which alarm/reminder/due occurrences have
      -- already produced a toast. The PRIMARY KEY makes "claim" an atomic
      -- INSERT-or-lose, so with two desktop tabs polling, exactly one wins the
      -- notification. Rows are dedupe state, not history — pruned after days.
      CREATE TABLE IF NOT EXISTS schedule_fired (
        domain TEXT NOT NULL,
        item_id TEXT NOT NULL,
        occurrence_ms INTEGER NOT NULL,
        fired_at INTEGER NOT NULL,
        PRIMARY KEY (domain, item_id, occurrence_ms)
      );

      -- Auth: single-user credential store. The CHECK (id = 1)
      -- enforces "single user" at the schema level — at most one row.
      CREATE TABLE IF NOT EXISTS auth_user (
        id INTEGER PRIMARY KEY CHECK (id = 1),
        password_hash TEXT NOT NULL,
        totp_secret TEXT,
        totp_enabled INTEGER NOT NULL DEFAULT 0,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
      );

      -- Sessions: cookie carries a raw random token; only its SHA-256 is
      -- stored, so a DB leak does not yield usable session cookies. Times are
      -- epoch-millis integers to keep TTL math in JS, not SQLite datetime.
      CREATE TABLE IF NOT EXISTS auth_sessions (
        token_hash TEXT PRIMARY KEY,
        created_at INTEGER NOT NULL,
        last_seen  INTEGER NOT NULL,
        expires_at INTEGER NOT NULL
      );
    `);

    this.db.exec(`
      CREATE TABLE IF NOT EXISTS todo_lists (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        name TEXT NOT NULL,
        position INTEGER NOT NULL DEFAULT 0,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP
      );
    `);
  }

  private stepStickyNoteColumns() {
    for (const column of [
      "width INTEGER NOT NULL DEFAULT 200",
      "height INTEGER NOT NULL DEFAULT 180",
      "color TEXT",
      "on_desktop INTEGER NOT NULL DEFAULT 0",
    ]) {
      try {
        this.db.exec(`ALTER TABLE sticky_notes ADD COLUMN ${column}`);
      } catch (err) {
        if (!isAlreadyApplied(err, DUPLICATE_COLUMN)) throw err;
      }
    }
  }

  private stepTodoColumns() {
    for (const column of [
      "position INTEGER NOT NULL DEFAULT 0",
      "due_at INTEGER",
      "priority INTEGER NOT NULL DEFAULT 0",
      "list_id INTEGER",
    ]) {
      try {
        this.db.exec(`ALTER TABLE todos ADD COLUMN ${column}`);
      } catch (err) {
        if (!isAlreadyApplied(err, DUPLICATE_COLUMN)) throw err;
      }
    }
  }

  private stepBookmarkShape() {
    try {
      this.db.exec("ALTER TABLE bookmark_links RENAME COLUMN href TO url");
    } catch (err) {
      if (!isAlreadyApplied(err, ALREADY_RENAMED)) throw err;
    }

    for (const column of ["parent_id INTEGER", "position INTEGER NOT NULL DEFAULT 0"]) {
      try {
        this.db.exec(`ALTER TABLE bookmark_groups ADD COLUMN ${column}`);
      } catch (err) {
        if (!isAlreadyApplied(err, DUPLICATE_COLUMN)) throw err;
      }
    }
    try {
      this.db.exec("ALTER TABLE bookmark_links ADD COLUMN position INTEGER NOT NULL DEFAULT 0");
    } catch (err) {
      if (!isAlreadyApplied(err, DUPLICATE_COLUMN)) throw err;
    }

    this.db.exec("CREATE INDEX IF NOT EXISTS idx_bookmark_groups_parent ON bookmark_groups(parent_id)");
  }

  private stepTotpLastStep() {
    // TOTP replay protection (RFC 6238 §5.2): the highest time-step already
    // accepted. A verify is rejected when its step <= this, so a code cannot be
    // used twice within its window. NULL until the first successful verify.
    try {
      this.db.exec("ALTER TABLE auth_user ADD COLUMN totp_last_step INTEGER");
    } catch (err) {
      if (!isAlreadyApplied(err, DUPLICATE_COLUMN)) throw err;
    }
  }

  private stepLocalIdentity() {
    this.db.exec(`
      CREATE TABLE IF NOT EXISTS local_owner (
        id INTEGER PRIMARY KEY CHECK (id = 1),
        username TEXT NOT NULL,
        password_hash TEXT NOT NULL,
        created_at INTEGER NOT NULL,
        updated_at INTEGER NOT NULL
      );
      CREATE TABLE IF NOT EXISTS local_session (
        token_hash TEXT PRIMARY KEY,
        created_at INTEGER NOT NULL,
        last_seen INTEGER NOT NULL,
        expires_at INTEGER NOT NULL
      );
    `);
  }

  private stepBrowserProfile() {
    this.db.exec(`
      CREATE TABLE IF NOT EXISTS browser_profile (
        id INTEGER PRIMARY KEY CHECK (id = 1),
        blob BLOB NOT NULL,
        updated_at INTEGER NOT NULL
      );
    `);
  }

  private stepMarketplaceApps() {
    this.db.exec(`
      CREATE TABLE IF NOT EXISTS marketplace_apps (
        id TEXT PRIMARY KEY,
        ref TEXT NOT NULL,
        build_id TEXT NOT NULL,
        root TEXT NOT NULL,
        entry TEXT NOT NULL,
        installed_at INTEGER NOT NULL
      );
    `);
  }

  private stepMarketplaceUrlApps() {
    for (const column of ["runtime TEXT NOT NULL DEFAULT 'native'", "source TEXT", "manifest TEXT"]) {
      try {
        this.db.exec(`ALTER TABLE marketplace_apps ADD COLUMN ${column}`);
      } catch (err) {
        if (!isAlreadyApplied(err, DUPLICATE_COLUMN)) throw err;
      }
    }
  }

  private stepMarketplaceEntries() {
    try {
      this.db.exec("ALTER TABLE marketplace_apps ADD COLUMN entries TEXT");
    } catch (err) {
      if (!isAlreadyApplied(err, DUPLICATE_COLUMN)) throw err;
    }
  }

  private stepFileModes() {
    this.db.exec(`
      CREATE TABLE IF NOT EXISTS file_modes (
        path TEXT PRIMARY KEY,
        owner TEXT,
        group_name TEXT NOT NULL,
        mode INTEGER NOT NULL CHECK (mode BETWEEN 0 AND 4095),
        updated_at INTEGER NOT NULL
      );
    `);
  }

  private stepFileGrants() {
    this.db.exec(`
      CREATE TABLE IF NOT EXISTS file_grants (
        instance_id TEXT NOT NULL,
        app_id TEXT NOT NULL,
        path TEXT NOT NULL,
        kind TEXT NOT NULL CHECK (kind IN ('file', 'folder')),
        created_at INTEGER NOT NULL,
        PRIMARY KEY (instance_id, path)
      );
      CREATE INDEX IF NOT EXISTS file_grants_created_at
        ON file_grants (created_at);
    `);
  }

  private stepFileGrantListing() {
    this.db.exec(`
      CREATE TABLE file_grants_next (
        instance_id TEXT NOT NULL,
        app_id TEXT NOT NULL,
        path TEXT NOT NULL,
        kind TEXT NOT NULL CHECK (kind IN ('file', 'read', 'folder', 'listing')),
        created_at INTEGER NOT NULL,
        PRIMARY KEY (instance_id, path)
      );
      INSERT INTO file_grants_next (instance_id, app_id, path, kind, created_at)
        SELECT instance_id, app_id, path, kind, created_at FROM file_grants;
      DROP TABLE file_grants;
      ALTER TABLE file_grants_next RENAME TO file_grants;
      CREATE INDEX IF NOT EXISTS file_grants_created_at
        ON file_grants (created_at);
    `);
  }

  private stepFileGrantAssets() {
    this.db.exec(`
      CREATE TABLE file_grants_next (
        instance_id TEXT NOT NULL,
        app_id TEXT NOT NULL,
        path TEXT NOT NULL,
        kind TEXT NOT NULL
          CHECK (kind IN ('file', 'read', 'folder', 'listing', 'assets')),
        created_at INTEGER NOT NULL,
        PRIMARY KEY (instance_id, path)
      );
      INSERT INTO file_grants_next (instance_id, app_id, path, kind, created_at)
        SELECT instance_id, app_id, path, kind, created_at FROM file_grants;
      DROP TABLE file_grants;
      ALTER TABLE file_grants_next RENAME TO file_grants;
      CREATE INDEX IF NOT EXISTS file_grants_created_at
        ON file_grants (created_at);
    `);
  }

  private stepGitRecentApp() {
    try {
      this.db.exec("ALTER TABLE git_recent_repos ADD COLUMN app_id TEXT");
    } catch (err) {
      if (!isAlreadyApplied(err, /duplicate column name/i)) throw err;
    }
    this.db.exec("UPDATE git_recent_repos SET app_id = 'git-gui' WHERE app_id IS NULL");
  }

  private stepRecentWritable() {
    try {
      this.db.exec("ALTER TABLE recent_files ADD COLUMN writable INTEGER NOT NULL DEFAULT 0");
    } catch (err) {
      if (!isAlreadyApplied(err, /duplicate column name/i)) throw err;
    }
    this.db.exec("UPDATE recent_files SET writable = 0");
  }

  private stepRecentKind() {
    try {
      this.db.exec(
        `ALTER TABLE recent_files ADD COLUMN kind TEXT NOT NULL DEFAULT 'file'
           CHECK (kind IN ('file', 'folder'))`,
      );
    } catch (err) {
      if (!isAlreadyApplied(err, /duplicate column name/i)) throw err;
    }
  }

  private stepDropOldAuth() {
    this.db.exec("DROP TABLE IF EXISTS auth_sessions; DROP TABLE IF EXISTS auth_user;");
  }

  private stepBackfills() {
    this.backfillTodoPositions();
    this.backfillBookmarkPositions();
    this.adoptOrphanedBookmarkLinks();
  }

  private backfillTodoPositions() {
    const check = this.db
      .prepare(
        `SELECT COUNT(*) AS total,
                COUNT(DISTINCT position) AS distinct_positions,
                SUM(CASE WHEN position = 0 THEN 1 ELSE 0 END) AS zeros
           FROM todos`,
      )
      .get() as { total: number; distinct_positions: number; zeros: number };

    if (check.total === 0) return;
    if (check.zeros === 0 && check.distinct_positions === check.total) return;

    const rows = this.db.prepare("SELECT id FROM todos ORDER BY position ASC, id ASC").all() as { id: number }[];
    const update = this.db.prepare("UPDATE todos SET position = @position WHERE id = @id");
    this.db.transaction(() => {
      rows.forEach((row, index) => {
        update.run({ position: index + 1, id: row.id });
      });
    })();
  }

  private backfillBookmarkPositions() {
    const groups = this.db.prepare("SELECT id, parent_id FROM bookmark_groups ORDER BY position ASC, id ASC").all() as {
      id: number;
      parent_id: number | null;
    }[];
    const links = this.db.prepare("SELECT id, group_id FROM bookmark_links ORDER BY position ASC, id ASC").all() as {
      id: number;
      group_id: number;
    }[];
    if (groups.length === 0 && links.length === 0) return;

    const groupUpdate = this.db.prepare("UPDATE bookmark_groups SET position = @position WHERE id = @id");
    const linkUpdate = this.db.prepare("UPDATE bookmark_links SET position = @position WHERE id = @id");
    const nextIn = (seen: Map<number | null, number>, key: number | null) => {
      const next = (seen.get(key) ?? 0) + 1;
      seen.set(key, next);
      return next;
    };

    this.db.transaction(() => {
      const groupSeen = new Map<number | null, number>();
      for (const group of groups) {
        groupUpdate.run({
          position: nextIn(groupSeen, group.parent_id),
          id: group.id,
        });
      }
      const linkSeen = new Map<number | null, number>();
      for (const link of links) {
        linkUpdate.run({
          position: nextIn(linkSeen, link.group_id),
          id: link.id,
        });
      }
    })();
  }

  private adoptOrphanedBookmarkLinks() {
    this.db.exec(
      `DELETE FROM bookmark_links
         WHERE group_id NOT IN (SELECT id FROM bookmark_groups)`,
    );
    this.db.exec(
      `UPDATE bookmark_groups
          SET parent_id = NULL
        WHERE parent_id IS NOT NULL
          AND parent_id NOT IN (SELECT id FROM bookmark_groups)`,
    );
  }
}
