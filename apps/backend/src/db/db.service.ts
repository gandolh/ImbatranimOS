import { Injectable, Optional, OnApplicationBootstrap, OnApplicationShutdown, OnModuleInit } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import Database from "better-sqlite3";
import { existsSync, renameSync, rmSync } from "fs";
import { dirname, resolve } from "path";
import type { Env } from "../config/env.schema";
import { homeRoot } from "../modules/app-data/app-data.paths";
import { putDatabaseBack, rollbackFolders, syncFolder, undoCutShortRestores } from "../modules/backup/restore-plan";
import { LogService } from "../modules/logs/log.service";

const DUPLICATE_COLUMN = /duplicate column name/i;
const ALREADY_RENAMED = /no such column/i;

function isAlreadyApplied(err: unknown, pattern: RegExp): boolean {
  return pattern.test(err instanceof Error ? err.message : String(err));
}

/** The newest schema this build knows; a restore refuses anything newer. */
export const LEDGER_VERSION = 21;

@Injectable()
export class DbService implements OnModuleInit, OnApplicationBootstrap, OnApplicationShutdown {
  db: Database.Database;

  /**
   * Set when a migration step failed; null while the schema is sound. Read by
   * the storage guard (every API request 503s) and by `/health`.
   */
  migrationFailure: string | null = null;

  /** Whether this start undid at least one restore that the person has to be told about. */
  restoreUndone = false;

  constructor(
    private readonly config: ConfigService<Env, true>,
    @Optional() private readonly logs?: LogService,
  ) {}

  onModuleInit() {
    try {
      this.undoCutShortRestore();
      this.refuseUnfinishedRestore();
      this.open({ mustExist: false });
    } catch (err) {
      this.reportUnopened(err);
    }
  }

  /** The system log takes no entry yet while the database opens, so a start that stays closed says it here. */
  onApplicationBootstrap() {
    this.recordClosed();
  }

  /** The old files go back before the database opens, or it would be the wrong one. */
  private undoCutShortRestore(): void {
    const { undone, failure } = undoCutShortRestores(homeRoot(), resolve(this.path()));
    this.restoreUndone = undone;
    if (failure !== null) throw new Error(failure);
  }

  /**
   * No database is a new machine, unless a restore's folder of old files is there: then the
   * machine has an owner already, and their database is in that folder.
   */
  private refuseUnfinishedRestore(): void {
    if (existsSync(this.path())) return;
    const folders = rollbackFolders(homeRoot());
    if (folders.length === 0) return;
    throw new Error(
      `it is missing, and a restore did not finish. The files from before the restore are in ${folders.join(", ")}, in the home folder. Put them back, then start the system again.`,
    );
  }

  /** A database that doesn't open is state too, as a failed migration is ({@link reportMigrationFailure}). */
  private reportUnopened(err: unknown): void {
    this.migrationFailure = `the database could not be opened: ${err instanceof Error ? err.message : String(err)}`;
    console.error(`[db] ${this.migrationFailure}`);
  }

  private recordClosed(): void {
    if (this.migrationFailure) this.logs?.record("error", "db.closed", this.migrationFailure);
  }

  /** Open `DB_PATH` in WAL mode and bring it to the newest schema. Only a start may make the file. */
  private open({ mustExist }: { mustExist: boolean }): void {
    this.db = new Database(this.path(), { fileMustExist: mustExist });
    this.db.pragma("journal_mode = WAL");
    this.migrate();
  }

  /**
   * Close and reopen `DB_PATH`. A restore that put the previous tree back
   * calls this: the old connection may point at a file that has
   * since moved. It never makes the file: without one the desktop closes, and this throws.
   */
  reopen(): void {
    if (this.db?.open) this.db.close();
    try {
      this.refuseUnfinishedRestore();
      this.open({ mustExist: true });
    } catch (err) {
      this.reportUnopened(err);
      this.recordClosed();
      throw err;
    }
  }

  /** Where the database file lives. Backup and restore both need this. */
  path(): string {
    return this.config.get("DB_PATH");
  }

  /**
   * Write a **consistent** copy of the database to `destPath`.
   *
   * The database sits inside the home volume that a backup tars up, and it is in
   * WAL mode. Copying `db.sqlite` with `tar` while the process is writing gives a
   * torn file *and* silently omits the `-wal` — the archive would look fine and
   * restore to a database missing the most recent writes, or refusing to open.
   *
   * `VACUUM INTO` is SQLite's own answer: it builds a fresh, checkpointed,
   * single-file database from a read transaction, so the snapshot is a valid
   * point-in-time copy with no sidecar files to keep together. The destination
   * is **bound as a parameter**, not interpolated into the SQL text.
   *
   * The desktops' windows stay out of the copy: a desktop ends with a restore, so it is in no backup.
   */
  snapshotTo(destPath: string): void {
    this.db.prepare("VACUUM INTO ?").run(destPath);
    const copy = new Database(destPath, { fileMustExist: true });
    try {
      copy.pragma("secure_delete = ON");
      copy.exec("DELETE FROM desktop_layouts");
    } finally {
      copy.close();
    }
  }

  /**
   * Swap the live database file for `sourcePath` and reopen (backup and restore's restore).
   *
   * Renaming a file out from under an open SQLite connection does **not** switch
   * the connection to the new file: the descriptor follows the inode, so every
   * later query would read and write a ghost that no longer has a name. The
   * connection therefore has to be closed, the file replaced, and a new
   * connection opened — which is safe for callers because every service reaches
   * the handle through `this.db.db` at call time rather than capturing it.
   *
   * The `-wal`/`-shm` sidecars of the *old* database are removed: they belong to
   * the file being replaced, and leaving them next to a different database is how
   * you get a "file is not a database" on the next boot. Their rows are in the
   * file by then ({@link emptyLog}). When no file lies here, the old one has moved
   * along with its folder and its sidecars. `migrate()` runs after reopening so a
   * backup taken by an older image is brought forward.
   *
   * With `keepAt`, the old database stays there, for {@link putBack}.
   */
  replaceWith(sourcePath: string, keepAt?: string): void {
    const target = this.path();
    const previous = keepAt ?? `${target}.previous`;
    const hadPrevious = existsSync(target);
    if (hadPrevious) this.emptyLog();
    this.db.close();
    for (const suffix of ["-wal", "-shm"]) {
      rmSync(target + suffix, { force: true });
    }
    if (hadPrevious) renameSync(target, previous);
    try {
      renameSync(sourcePath, target);
      syncFolder(dirname(target));
      this.open({ mustExist: true });
      if (this.migrationFailure) throw new Error(this.migrationFailure);
    } catch (err) {
      if (this.db?.open) this.db.close();
      for (const suffix of ["", "-wal", "-shm"]) {
        rmSync(target + suffix, { force: true });
      }
      if (hadPrevious) {
        renameSync(previous, target);
        this.open({ mustExist: true });
      }
      throw err;
    }
    if (hadPrevious && keepAt === undefined) rmSync(previous, { force: true });
  }

  /**
   * Write every row of the `-wal` into the database file. Closing does that only when no other
   * program has the database open. Throws when one is in the middle of a read or a write; SQLite
   * waits for it first, as long as for any lock.
   */
  private emptyLog(): void {
    const busy = this.db.pragma("wal_checkpoint(TRUNCATE)", { simple: true });
    if (busy !== 0) throw new Error("another program is using the database, so its log can't be emptied");
  }

  /**
   * Run `write` so that what it commits is on the disk when this returns. Any other commit is there
   * when the system writes SQLite's log out, or at the next checkpoint.
   */
  writeThrough(write: () => void): void {
    const level = Number(this.db.pragma("synchronous", { simple: true }));
    this.db.pragma("synchronous = FULL");
    try {
      write();
    } finally {
      this.db.pragma(`synchronous = ${level}`);
    }
  }

  /** Undo a {@link replaceWith} that kept the old database at `keptAt`. The caller opens it again. */
  putBack(keptAt: string): void {
    if (this.db?.open) this.db.close();
    putDatabaseBack(keptAt, this.path());
  }

  /**
   * Close the better-sqlite3 handle on shutdown so WAL is checkpointed and the
   * file descriptor is released. This is NestJS's last hook, after every other
   * service has ended and the HTTP server too, so no request finds the database
   * closed. Guarded against a double-close (shutdown hooks can fire more than
   * once) — better-sqlite3 throws if `close()` is called on an already-closed
   * handle.
   */
  onApplicationShutdown() {
    if (this.db?.open) {
      this.db.close();
    }
  }

  /**
   * Create anything missing and repair anything stale.
   *
   * Public and **idempotent**: `CREATE TABLE IF NOT EXISTS`, each `ALTER TABLE`
   * guarded by try/catch, and the position backfill only touching a table that
   * needs it. Called on boot, and callable again — which is how the migration is
   * tested without reopening the connection (a `:memory:` database is per
   * connection, so re-running `onModuleInit` would silently hand back an empty
   * one).
   */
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
      {
        toVersion: 20,
        name: "desktop-layouts",
        run: () => this.stepDesktopLayouts(),
      },
      {
        toVersion: 21,
        name: "marketplace-installs",
        run: () => this.stepMarketplaceInstalls(),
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

  /**
   * A failed migration is STATE, not a crash.
   *
   * Throwing out of `onModuleInit` gives a restart-looping container with no
   * UI — and, for someone who reaches the OS only through a browser, no host shell
   * to read why, which is the system log's founding rationale. So boot continues,
   * the flag makes every API request answer an honest 503, and the reason is recorded where it can be read.
   */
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

  /** Step 1 — the baseline schema, plus the recent-files service's recent_files reshape. */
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

  /** Step 2 — the sticky-notes work's sticky-note desktop columns. */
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

  /** Step 3 — the todo dates work's todo columns. */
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

  /** Step 4 — the bookmarks model's bookmark rename, columns and index. */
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

  /** Step 5 — TOTP replay protection column. */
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

  /**
   * Step 7 — drop the credential tables from before 2026-09-06.
   *
   * Nothing has read `auth_user` or `auth_sessions` since identity moved out
   * of this app on 2026-09-06, but every install from before it still held the owner's
   * password hash and TOTP secret there, and every backup (a `VACUUM INTO` of
   * this file) carried them off the machine. A restored old backup is migrated
   * by `replaceWith`, so it is scrubbed too. Steps 1 and 5 still create and
   * alter the tables: the ledger replays history, and rewriting old steps
   * would make fresh and migrated databases diverge. No catch:
   * `IF EXISTS` is the whole expected-skip.
   */
  /**
   * Step 8 — the local sign-in's tables (option C).
   *
   * New names, not the dropped `auth_user`/`auth_sessions`: those were a
   * different design (TOTP, argon2) and step 7 removes them on every database
   * that still has them. `local_owner` is single-row by its CHECK, as the old store was. Sessions
   * store only a SHA-256 of the cookie's random token, so a database copy (a
   * backup included) yields no usable cookie. The owner's password hash does
   * travel in a backup, as it did before 2026-09-06; a restore therefore
   * revokes every session (`BackupService.installDatabase`).
   */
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

  /** Step 9 — the Browser's encrypted cookie jar. One row: one machine, one profile. */
  private stepBrowserProfile() {
    this.db.exec(`
      CREATE TABLE IF NOT EXISTS browser_profile (
        id INTEGER PRIMARY KEY CHECK (id = 1),
        blob BLOB NOT NULL,
        updated_at INTEGER NOT NULL
      );
    `);
  }

  /**
   * Step 10 — installed marketplace apps: which build of each is
   * live. The builds themselves are directories beside the database.
   */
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

  /**
   * Step 11 — apps installed from a URL. `runtime` says how the
   * desktop runs an app: every row before this one is a catalog app, so the
   * default keeps it native. `sandboxed` was a prebuilt app from a URL; that
   * path is retired, and such a row is only listed for its uninstall. A URL app has no descriptor to read again, so
   * its resolved source and its manifest are stored with it, as JSON.
   */
  private stepMarketplaceUrlApps() {
    for (const column of ["runtime TEXT NOT NULL DEFAULT 'native'", "source TEXT", "manifest TEXT"]) {
      try {
        this.db.exec(`ALTER TABLE marketplace_apps ADD COLUMN ${column}`);
      } catch (err) {
        if (!isAlreadyApplied(err, DUPLICATE_COLUMN)) throw err;
      }
    }
  }

  /**
   * Step 12 — one descriptor, several apps. `entries` is JSON,
   * app id → that app's module inside the build's output, written when a
   * version 2 descriptor's build succeeds. Every row before this step, and
   * every version 1 or URL app's row after it, leaves it null and keeps using
   * `entry`.
   */
  private stepMarketplaceEntries() {
    try {
      this.db.exec("ALTER TABLE marketplace_apps ADD COLUMN entries TEXT");
    } catch (err) {
      if (!isAlreadyApplied(err, DUPLICATE_COLUMN)) throw err;
    }
  }

  /**
   * Step 13 — the owner and Unix mode of a path in the apps' data area. The
   * container has one Linux user, so app identities can't be Linux owners:
   * the OS keeps them here and checks them in its own file API. A path with
   * no row belongs to the user, as everything in home did before this step,
   * so a database migrating to it needs no backfill. `owner` is an app id, or
   * NULL for the user; `mode` holds the permission bits plus setuid, setgid
   * and sticky (0 to 0o7777).
   */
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

  /**
   * Step 14 — the files and folders each running copy of an app was given
   * (a file opened with it, or one picked in the OS's dialog). Keyed by the
   * copy's instance id (its window's id) and the absolute path; `kind` says
   * whether the grant is one file or a folder and what is under it. Kept on
   * disk so an open window keeps its file across a backend restart.
   */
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

  /**
   * Step 15 — two more kinds of grant: `listing`, an opened file's folder,
   * given to an app that declares it reads one (listing the folder, reading
   * the files directly in it), and `read`, a file an app hands on that it
   * may only read. SQLite can't widen a CHECK in place, so the table is made
   * again and the grants copied over.
   */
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

  /**
   * Step 19 — one more kind of grant: `assets`, an `assets/` folder beside an
   * opened file that an app declaring it may add to (make the folder, list
   * it, read and make new files in it, never write over or remove one). The
   * table is made again, as in step 15, and the grants copied over.
   */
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

  /**
   * Step 16 — which app remembered each recent repository, so an app sees
   * and reopens only its own (a recent repo is a folder the app may give a
   * window of its own again). Rows from before are Git GUI's, the one app
   * that records them; null is a repo the user recorded.
   */
  private stepGitRecentApp() {
    try {
      this.db.exec("ALTER TABLE git_recent_repos ADD COLUMN app_id TEXT");
    } catch (err) {
      if (!isAlreadyApplied(err, /duplicate column name/i)) throw err;
    }
    this.db.exec("UPDATE git_recent_repos SET app_id = 'git-gui' WHERE app_id IS NULL");
  }

  /**
   * Step 17 — whether an app's recent file was one it could write when it
   * recorded it. An app reopening its own recent in a new window gets no
   * more than that: one it could only read (a file beside one it was opened
   * with) reopens read only.
   *
   * Rows from before start as read only. The table doesn't say who recorded
   * a row (the user, through Files or Start, or the app itself with its
   * token, which needed only read), so none can be trusted to have been
   * writable. Reopening one from Files or Start records it again as the
   * user's, writable.
   */
  private stepRecentWritable() {
    try {
      this.db.exec("ALTER TABLE recent_files ADD COLUMN writable INTEGER NOT NULL DEFAULT 0");
    } catch (err) {
      if (!isAlreadyApplied(err, /duplicate column name/i)) throw err;
    }
    this.db.exec("UPDATE recent_files SET writable = 0");
  }

  /**
   * Step 18 — whether a recent is a file or a folder. Git GUI's recent
   * repositories are the app's own recents now, folders it may give a window
   * of its own again; the file picker leaves them out. Rows from before are
   * files.
   */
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

  /**
   * Step 20 — each desktop's windows, for the tab that continues it. `layout` is the desktop's own JSON, `tab` the page
   * that may write it. `left_at` is when its last tab went, in epoch milliseconds: NULL while a tab holds the desktop's
   * windows socket, and a time to come while a tab without that socket keeps saying it is there.
   */
  private stepDesktopLayouts() {
    this.db.exec(`
      CREATE TABLE IF NOT EXISTS desktop_layouts (
        id TEXT PRIMARY KEY,
        tab TEXT NOT NULL,
        layout TEXT NOT NULL,
        left_at INTEGER
      )
    `);
  }

  /**
   * Step 21 — the Marketplace installs that were accepted and have not ended as an installed app, by the descriptor's
   * id, so that one a restart cut off can say so. For an app from a URL, `source` and `manifest` are what
   * `marketplace_apps` would keep; `manifest` is NULL as long as the build has not read it.
   */
  private stepMarketplaceInstalls() {
    this.db.exec(`
      CREATE TABLE IF NOT EXISTS marketplace_installs (
        id TEXT PRIMARY KEY,
        accepted_at INTEGER NOT NULL,
        source TEXT,
        manifest TEXT
      )
    `);
  }

  private stepDropOldAuth() {
    this.db.exec("DROP TABLE IF EXISTS auth_sessions; DROP TABLE IF EXISTS auth_user;");
  }

  /** Step 6 — the one-time repairs. Their recurring causes are fixed in the services. */
  private stepBackfills() {
    this.backfillTodoPositions();
    this.backfillBookmarkPositions();
    this.adoptOrphanedBookmarkLinks();
  }

  /**
   * Give every todo a unique position, ordered by whatever order it has now.
   *
   * The `position` column was added to a live table with `DEFAULT 0`, so every
   * row that predates it shares position 0 — `ORDER BY position` then falls back
   * to whatever SQLite feels like, and a drag-to-reorder writes 1..N over the top
   * of ties. This normalises to 1..N by (position, id), so pre-existing todos keep
   * their insertion order and everything reordered since keeps its order too.
   *
   * Runs only when it has something to fix (a zero, or two rows sharing a
   * position), so a healthy table costs one SELECT at boot.
   */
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

  /**
   * Give bookmark folders and links unique positions within their parent.
   *
   * Same shape as {@link backfillTodoPositions} and the same reason — `position`
   * arrived with `DEFAULT 0` on live tables, so every pre-existing row ties and a
   * reorder would write over the ties. Numbering is **per parent** here rather
   * than global, because order only means anything among siblings.
   */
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

  /**
   * Delete bookmark links whose folder is gone.
   *
   * This repairs the bug the todo dates work handed to the bookmarks model. `bookmark_links.group_id`
   * declares `ON DELETE CASCADE`, and `deleteGroup` even carried a comment saying
   * SQLite handled it — but `PRAGMA foreign_keys` is **never enabled on this
   * connection**, so the constraint was decorative and every folder deletion left
   * its links behind. They were invisible (the read path buckets links by an
   * existing folder id) and accumulated forever.
   *
   * They are deleted rather than rescued into a "Recovered" folder: the user
   * confirmed "Delete group and all its links?", so the links were meant to go.
   * Resurrecting them would be undoing a decision the user already made.
   */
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
