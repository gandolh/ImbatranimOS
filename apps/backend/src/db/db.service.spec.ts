import type { ConfigService } from "@nestjs/config";
import Database from "better-sqlite3";
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, renameSync, rmSync, writeFileSync } from "fs";
import { tmpdir } from "os";
import { join } from "path";
import { DbService, LEDGER_VERSION } from "./db.service";
import { StorageHealthGuard } from "./storage-health.guard";
import type { Env } from "../config/env.schema";

function configFor(path: string): ConfigService<Env, true> {
  return {
    get: (key: string) => (key === "DB_PATH" ? path : undefined),
  } as unknown as ConfigService<Env, true>;
}

function openService(path: string): DbService {
  const svc = new DbService(configFor(path));
  svc.onModuleInit();
  return svc;
}

function schemaDump(db: Database.Database): string {
  const tables = (
    db
      .prepare(`SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%' ORDER BY name`)
      .all() as { name: string }[]
  ).map((t) => t.name);
  return tables
    .map((name) => {
      const cols = (
        db.prepare(`PRAGMA table_info(${name})`).all() as {
          name: string;
          type: string;
        }[]
      )
        .map((c) => `${c.name}:${c.type}`)
        .sort()
        .join(",");
      return `${name}(${cols})`;
    })
    .join("\n");
}

describe("DbService migration ledger", () => {
  let dir: string;

  beforeEach(() => {
    dir = mkdtempSync(join(tmpdir(), "imb-b110-"));
  });

  afterEach(() => {
    rmSync(dir, { recursive: true, force: true });
  });

  it("a fresh database ends stamped at the newest version", () => {
    const svc = openService(join(dir, "fresh.sqlite"));
    expect(Number(svc.db.pragma("user_version", { simple: true }))).toBe(LEDGER_VERSION);
    expect(svc.migrationFailure).toBeNull();
    svc.onApplicationShutdown();
  });

  it("an OLD-shape database migrates to exactly the fresh schema", () => {
    const oldPath = join(dir, "old.sqlite");
    const raw = new Database(oldPath);
    raw.exec(`
      CREATE TABLE recent_files (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        path TEXT NOT NULL UNIQUE,
        last_opened DATETIME DEFAULT CURRENT_TIMESTAMP
      );
      CREATE TABLE todos (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        text TEXT NOT NULL,
        completed INTEGER NOT NULL DEFAULT 0,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
      );
      CREATE TABLE bookmark_groups (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        name TEXT NOT NULL,
        icon TEXT
      );
      CREATE TABLE bookmark_links (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        group_id INTEGER,
        title TEXT NOT NULL,
        href TEXT NOT NULL,
        icon TEXT
      );
    `);
    raw.prepare(`INSERT INTO todos (text) VALUES ('carried over')`).run();
    expect(Number(raw.pragma("user_version", { simple: true }))).toBe(0);
    raw.close();

    const migrated = openService(oldPath);
    const fresh = openService(join(dir, "fresh.sqlite"));

    expect(migrated.migrationFailure).toBeNull();
    expect(Number(migrated.db.pragma("user_version", { simple: true }))).toBe(LEDGER_VERSION);
    expect(schemaDump(migrated.db)).toBe(schemaDump(fresh.db));
    expect(migrated.db.prepare(`SELECT text FROM todos`).all()).toEqual([{ text: "carried over" }]);
    const recentCols = (
      migrated.db.prepare(`PRAGMA table_info(recent_files)`).all() as {
        name: string;
      }[]
    ).map((c) => c.name);
    expect(recentCols).toContain("root");

    migrated.onApplicationShutdown();
    fresh.onApplicationShutdown();
  });

  it("an already-migrated PRE-LEDGER database converts, then runs nothing", () => {
    const path = join(dir, "current.sqlite");
    const first = openService(path);
    first.db.pragma("user_version = 0");
    const before = schemaDump(first.db);

    first.migrate();
    expect(first.migrationFailure).toBeNull();
    expect(Number(first.db.pragma("user_version", { simple: true }))).toBe(LEDGER_VERSION);
    expect(schemaDump(first.db)).toBe(before);

    first.migrate();
    expect(Number(first.db.pragma("user_version", { simple: true }))).toBe(LEDGER_VERSION);
    first.onApplicationShutdown();
  });

  it("a REAL failure is recorded, does not stamp past the step, and 503s", () => {
    const path = join(dir, "broken.sqlite");
    const raw = new Database(path);
    raw.exec(`CREATE TABLE t (a INTEGER); CREATE VIEW sticky_notes AS SELECT * FROM t`);
    raw.close();

    const svc = openService(path);
    expect(svc.migrationFailure).toMatch(/migration 2 \(sticky-note-columns\)/);
    expect(svc.migrationFailure).toMatch(/Cannot add a column to a view/);
    expect(Number(svc.db.pragma("user_version", { simple: true }))).toBe(1);

    const guard = new StorageHealthGuard(svc);
    expect(() => guard.canActivate()).toThrow(/System storage needs attention/);

    svc.db.exec("DROP VIEW sticky_notes");
    svc.db.pragma("user_version = 0");
    svc.migrate();
    expect(svc.migrationFailure).toBeNull();
    expect(Number(svc.db.pragma("user_version", { simple: true }))).toBe(LEDGER_VERSION);
    expect(new StorageHealthGuard(svc).canActivate()).toBe(true);
    svc.onApplicationShutdown();
  });

  it("a VACUUM INTO snapshot carries the stamp (so restores stay current)", () => {
    const svc = openService(join(dir, "src.sqlite"));
    const snap = join(dir, "snap.sqlite");
    svc.snapshotTo(snap);

    const copy = new Database(snap);
    expect(Number(copy.pragma("user_version", { simple: true }))).toBe(
      Number(svc.db.pragma("user_version", { simple: true })),
    );
    copy.close();
    svc.onApplicationShutdown();
  });
});

describe("DbService — the old credential tables are dropped", () => {
  let dir: string;

  beforeEach(() => {
    dir = mkdtempSync(join(tmpdir(), "imb-b150-"));
  });

  afterEach(() => {
    rmSync(dir, { recursive: true, force: true });
  });

  const tables = (db: Database.Database) =>
    (db.prepare(`SELECT name FROM sqlite_master WHERE type = 'table'`).all() as { name: string }[]).map((t) => t.name);

  it("a pre-ledger database holding a password hash migrates to 7 without either table", () => {
    const path = join(dir, "upgraded.sqlite");
    const old = new Database(path);
    old.exec(`
      CREATE TABLE auth_user (
        id INTEGER PRIMARY KEY CHECK (id = 1),
        username TEXT NOT NULL,
        password_hash TEXT NOT NULL,
        totp_secret TEXT,
        totp_enabled INTEGER NOT NULL DEFAULT 0,
        created_at TEXT NOT NULL DEFAULT (datetime('now'))
      );
      CREATE TABLE auth_sessions (
        token TEXT PRIMARY KEY,
        created_at TEXT NOT NULL,
        expires_at TEXT NOT NULL
      );
      INSERT INTO auth_user (id, username, password_hash, totp_secret, totp_enabled)
        VALUES (1, 'owner', 'hash-of-the-owners-password', 'JBSWY3DPEHPK3PXP', 1);
      INSERT INTO auth_sessions VALUES ('tok', datetime('now'), datetime('now', '+1 day'));
    `);
    old.close();

    const svc = openService(path);
    expect(svc.migrationFailure).toBeNull();
    expect(Number(svc.db.pragma("user_version", { simple: true }))).toBe(LEDGER_VERSION);
    expect(tables(svc.db)).not.toContain("auth_user");
    expect(tables(svc.db)).not.toContain("auth_sessions");
    expect(tables(svc.db)).toContain("local_owner");
    expect(tables(svc.db)).toContain("local_session");

    const snap = join(dir, "snap.sqlite");
    svc.snapshotTo(snap);
    const copy = new Database(snap, { readonly: true });
    expect(tables(copy)).not.toContain("auth_user");
    expect(tables(copy)).not.toContain("auth_sessions");
    copy.close();
    svc.onApplicationShutdown();
  });

  it("a fresh database ends without them too", () => {
    const svc = openService(join(dir, "fresh.sqlite"));
    expect(tables(svc.db)).not.toContain("auth_user");
    expect(tables(svc.db)).not.toContain("auth_sessions");
    svc.onApplicationShutdown();
  });
});

describe("DbService — a database that will not open", () => {
  let dir: string;

  beforeEach(() => {
    dir = mkdtempSync(join(tmpdir(), "imb-b154-db-"));
  });

  afterEach(() => {
    rmSync(dir, { recursive: true, force: true });
  });

  it("boots degraded instead of throwing when the file is not a database", () => {
    const path = join(dir, "corrupt.sqlite");
    writeFileSync(path, Buffer.alloc(8192, 7));
    const svc = new DbService(configFor(path));
    const error = jest.spyOn(console, "error").mockImplementation(() => undefined);
    try {
      expect(() => svc.onModuleInit()).not.toThrow();
    } finally {
      error.mockRestore();
    }
    expect(svc.migrationFailure).toMatch(/could not be opened/);
    const guard = new StorageHealthGuard(svc);
    expect(() => guard.canActivate()).toThrow();
    svc.onApplicationShutdown();
  });

  it("replaceWith puts the previous database back when the new one will not open", () => {
    const svc = openService(join(dir, "live.sqlite"));
    svc.db.prepare("INSERT INTO todos (text) VALUES ('keep me')").run();
    const bad = join(dir, "incoming.sqlite");
    writeFileSync(bad, Buffer.alloc(8192, 7));

    expect(() => svc.replaceWith(bad)).toThrow();

    const rows = svc.db.prepare("SELECT text FROM todos").all() as {
      text: string;
    }[];
    expect(rows.map((r) => r.text)).toEqual(["keep me"]);
    expect(svc.migrationFailure).toBeNull();
    svc.onApplicationShutdown();
  });

  describe("replaceWith while another program has the database open", () => {
    let svc: DbService;
    let other: Database.Database;
    const keptAt = () => join(dir, "kept.sqlite");
    const incoming = () => join(dir, "incoming.sqlite");
    const texts = (db: Database.Database) => db.prepare("SELECT text FROM todos").pluck().all();
    const add = (text: string) => svc.db.prepare("INSERT INTO todos (text) VALUES (?)").run(text);
    /** Each file with its bytes, but the `-shm`, which only says who reads what. */
    const files = () =>
      Object.fromEntries(
        readdirSync(dir)
          .filter((name) => !name.endsWith("-shm"))
          .map((name) => [name, readFileSync(join(dir, name)).toString("base64")]),
      );

    beforeEach(() => {
      svc = openService(join(dir, "live.sqlite"));
      add("in the new one too");
      svc.snapshotTo(incoming());
      other = new Database(join(dir, "live.sqlite"));
      other.prepare("SELECT * FROM todos").all();
    });

    afterEach(() => {
      other.close();
      svc.onApplicationShutdown();
    });

    it("keeps the old one with the row written last", () => {
      add("written last");
      svc.replaceWith(incoming(), keptAt());

      expect(texts(svc.db)).toEqual(["in the new one too"]);
      const kept = new Database(keptAt(), { readonly: true });
      expect(texts(kept)).toEqual(["in the new one too", "written last"]);
      kept.close();
    });

    it.each([
      ["reads", "BEGIN; SELECT * FROM todos"],
      ["writes", "BEGIN IMMEDIATE; INSERT INTO todos (text) VALUES ('not done yet')"],
    ])("closes, deletes and moves nothing while it %s", (_, sql) => {
      add("written last");
      other.exec(sql);
      svc.db.pragma("busy_timeout = 0");
      const before = files();
      expect(Object.keys(before).sort()).toEqual(["incoming.sqlite", "live.sqlite", "live.sqlite-wal"]);

      expect(() => svc.replaceWith(incoming(), keptAt())).toThrow("another program is using the database");

      expect(svc.db.open).toBe(true);
      // SQLite may have copied some of the log into the database already.
      expect({ ...files(), "live.sqlite": "" }).toEqual({ ...before, "live.sqlite": "" });
      expect(texts(svc.db)).toEqual(["in the new one too", "written last"]);
      other.exec("ROLLBACK");
      svc.replaceWith(incoming(), keptAt());
      expect(texts(svc.db)).toEqual(["in the new one too"]);
    });
  });

  it("the exported ledger version is the one a fresh database ends at", () => {
    const svc = openService(join(dir, "fresh.sqlite"));
    expect(Number(svc.db.pragma("user_version", { simple: true }))).toBe(LEDGER_VERSION);
    svc.onApplicationShutdown();
  });
});

describe("DbService — a database that is missing", () => {
  let dir: string;
  const prevRoot = process.env.FILES_ROOT;
  const home = () => join(dir, "home");
  const path = () => join(dir, "data", "db.sqlite");

  beforeEach(() => {
    dir = mkdtempSync(join(tmpdir(), "imb-missing-db-"));
    mkdirSync(home());
    mkdirSync(join(dir, "data"));
    process.env.FILES_ROOT = home();
    jest.spyOn(console, "error").mockImplementation(() => undefined);
  });

  afterEach(() => {
    jest.restoreAllMocks();
    if (prevRoot === undefined) delete process.env.FILES_ROOT;
    else process.env.FILES_ROOT = prevRoot;
    rmSync(dir, { recursive: true, force: true });
  });

  it("reopen makes no file, closes the desktop, and opens it again once the file is back", () => {
    const svc = openService(path());
    svc.db.prepare("INSERT INTO todos (text) VALUES ('keep me')").run();
    svc.db.close();
    renameSync(path(), join(dir, "elsewhere.sqlite"));
    const guard = new StorageHealthGuard(svc);

    expect(() => svc.reopen()).toThrow();

    expect(existsSync(path())).toBe(false);
    expect(() => guard.canActivate()).toThrow("the database could not be opened");

    renameSync(join(dir, "elsewhere.sqlite"), path());
    svc.reopen();
    expect(guard.canActivate()).toBe(true);
    expect(svc.db.prepare("SELECT text FROM todos").all()).toEqual([{ text: "keep me" }]);
    svc.onApplicationShutdown();
  });

  it("a database kept outside the home is looked for in the same way", () => {
    mkdirSync(join(home(), ".imbatranim-rollback-1"));

    const svc = openService(path());

    expect(svc.migrationFailure).toContain(".imbatranim-rollback-1");
    expect(existsSync(path())).toBe(false);
  });

  it("a folder an earlier restore left doesn't close a machine that has its database", () => {
    openService(path()).onApplicationShutdown();
    mkdirSync(join(home(), ".imbatranim-rollback-1"));

    const svc = openService(path());

    expect(svc.migrationFailure).toBeNull();
    svc.onApplicationShutdown();
  });
});

const FILE_MODES_STEP = 13;

describe("DbService — the file modes table", () => {
  let dir: string;

  beforeEach(() => {
    dir = mkdtempSync(join(tmpdir(), "imb-modes-"));
  });

  afterEach(() => {
    rmSync(dir, { recursive: true, force: true });
  });

  it("a live database one step behind gains the table and keeps its data", () => {
    const path = join(dir, "live.sqlite");
    const first = openService(path);
    first.db.prepare("INSERT INTO todos (text) VALUES ('still here')").run();
    first.db
      .prepare(
        `INSERT INTO marketplace_apps (id, ref, build_id, root, entry, installed_at)
         VALUES ('imbatranim-office', 'abc', 'b1', '/x', 'dist/a.js', 1)`,
      )
      .run();
    first.db.exec("DROP TABLE file_modes");
    first.db.pragma(`user_version = ${FILE_MODES_STEP - 1}`);
    first.onApplicationShutdown();

    const svc = openService(path);
    expect(svc.migrationFailure).toBeNull();
    expect(Number(svc.db.pragma("user_version", { simple: true }))).toBe(LEDGER_VERSION);
    expect(svc.db.prepare("SELECT text FROM todos").all()).toEqual([{ text: "still here" }]);
    expect(svc.db.prepare("SELECT id FROM marketplace_apps").all()).toEqual([{ id: "imbatranim-office" }]);
    const cols = (
      svc.db.prepare("PRAGMA table_info(file_modes)").all() as {
        name: string;
      }[]
    ).map((c) => c.name);
    expect(cols).toEqual(["path", "owner", "group_name", "mode", "updated_at"]);
    svc.onApplicationShutdown();
  });

  it("running the step again keeps the rows already there", () => {
    const svc = openService(join(dir, "again.sqlite"));
    svc.db
      .prepare(
        `INSERT INTO file_modes (path, owner, group_name, mode, updated_at)
         VALUES ('/home/imbatranim/.local/share/imbatranim/notes', 'notes', 'notes', 448, 1)`,
      )
      .run();
    svc.db.pragma(`user_version = ${FILE_MODES_STEP - 1}`);
    svc.migrate();
    expect(svc.migrationFailure).toBeNull();
    expect(svc.db.prepare("SELECT owner, mode FROM file_modes").all()).toEqual([{ owner: "notes", mode: 448 }]);
    svc.onApplicationShutdown();
  });

  it("refuses a mode outside 0 to 0o7777", () => {
    const svc = openService(join(dir, "check.sqlite"));
    const insert = svc.db.prepare(
      `INSERT INTO file_modes (path, owner, group_name, mode, updated_at)
       VALUES (?, NULL, 'system', ?, 1)`,
    );
    expect(() => insert.run("/a", 0o10000)).toThrow(/CHECK constraint/);
    expect(() => insert.run("/b", -1)).toThrow(/CHECK constraint/);
    svc.onApplicationShutdown();
  });
});

describe("DbService — the file grants table", () => {
  let dir: string;

  beforeEach(() => {
    dir = mkdtempSync(join(tmpdir(), "imb-grants-"));
  });

  afterEach(() => {
    rmSync(dir, { recursive: true, force: true });
  });

  it("a live database one step behind gains the table and keeps its modes", () => {
    const path = join(dir, "live.sqlite");
    const first = openService(path);
    first.db
      .prepare(
        `INSERT INTO file_modes (path, owner, group_name, mode, updated_at)
         VALUES ('/home/imbatranim/.config/imbatranim/notepad', 'notepad', 'notepad', 448, 1)`,
      )
      .run();
    first.db.exec("DROP TABLE file_grants");
    first.db.pragma("user_version = 13");
    first.onApplicationShutdown();

    const svc = openService(path);
    expect(svc.migrationFailure).toBeNull();
    expect(Number(svc.db.pragma("user_version", { simple: true }))).toBe(LEDGER_VERSION);
    expect(svc.db.prepare("SELECT owner FROM file_modes").all()).toEqual([{ owner: "notepad" }]);
    const cols = (
      svc.db.prepare("PRAGMA table_info(file_grants)").all() as {
        name: string;
      }[]
    ).map((c) => c.name);
    expect(cols).toEqual(["instance_id", "app_id", "path", "kind", "created_at"]);
    svc.onApplicationShutdown();
  });

  it("running the step again keeps the grants already there, and refuses an unknown kind", () => {
    const svc = openService(join(dir, "again.sqlite"));
    const insert = svc.db.prepare(
      `INSERT INTO file_grants (instance_id, app_id, path, kind, created_at)
       VALUES (?, 'notepad', ?, ?, 1)`,
    );
    insert.run("w1", "/home/imbatranim/a.txt", "file");
    svc.db.pragma("user_version = 13");
    svc.migrate();
    expect(svc.migrationFailure).toBeNull();
    expect(svc.db.prepare("SELECT path FROM file_grants").all()).toEqual([{ path: "/home/imbatranim/a.txt" }]);
    expect(() => insert.run("w1", "/b", "everything")).toThrow(/CHECK constraint/);
    svc.onApplicationShutdown();
  });

  it("a database at step 16 reads its recent files as read only", () => {
    const svc = openService(join(dir, "recents.sqlite"));
    svc.db.exec(`
      DROP TABLE recent_files;
      CREATE TABLE recent_files (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        root TEXT NOT NULL,
        path TEXT NOT NULL,
        app_id TEXT NOT NULL,
        last_opened DATETIME DEFAULT CURRENT_TIMESTAMP,
        UNIQUE(root, path)
      );
      INSERT INTO recent_files (root, path, app_id) VALUES ('home', 'a.txt', 'notepad');
    `);
    svc.db.pragma("user_version = 16");
    svc.migrate();
    expect(svc.migrationFailure).toBeNull();
    expect(svc.db.prepare("SELECT path, writable FROM recent_files").all()).toEqual([{ path: "a.txt", writable: 0 }]);
    svc.db.exec("UPDATE recent_files SET writable = 1");
    svc.db.pragma("user_version = 16");
    svc.migrate();
    expect(svc.migrationFailure).toBeNull();
    expect(svc.db.prepare("SELECT path, writable FROM recent_files").all()).toEqual([{ path: "a.txt", writable: 0 }]);
    svc.onApplicationShutdown();
  });

  it("a database at step 15 gives its recent repos to Git GUI", () => {
    const svc = openService(join(dir, "repos.sqlite"));
    svc.db.exec(`
      DROP TABLE git_recent_repos;
      CREATE TABLE git_recent_repos (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        root TEXT NOT NULL,
        path TEXT NOT NULL,
        last_opened DATETIME DEFAULT CURRENT_TIMESTAMP,
        UNIQUE(root, path)
      );
      INSERT INTO git_recent_repos (root, path) VALUES ('home', 'repo');
    `);
    svc.db.pragma("user_version = 15");
    svc.migrate();
    expect(svc.migrationFailure).toBeNull();
    expect(svc.db.prepare("SELECT root, path, app_id FROM git_recent_repos").all()).toEqual([
      { root: "home", path: "repo", app_id: "git-gui" },
    ]);
    svc.db.pragma("user_version = 15");
    svc.migrate();
    expect(svc.migrationFailure).toBeNull();
    svc.onApplicationShutdown();
  });

  it("a database at step 14 keeps its grants and takes a listing grant", () => {
    const svc = openService(join(dir, "listing.sqlite"));
    svc.db.exec(`
      DROP TABLE file_grants;
      CREATE TABLE file_grants (
        instance_id TEXT NOT NULL,
        app_id TEXT NOT NULL,
        path TEXT NOT NULL,
        kind TEXT NOT NULL CHECK (kind IN ('file', 'folder')),
        created_at INTEGER NOT NULL,
        PRIMARY KEY (instance_id, path)
      );
    `);
    const insert = svc.db.prepare(
      `INSERT INTO file_grants (instance_id, app_id, path, kind, created_at)
       VALUES (?, 'notepad', ?, ?, 1)`,
    );
    insert.run("w1", "/home/imbatranim/a.txt", "file");
    insert.run("w1", "/home/imbatranim/Pictures", "folder");
    expect(() => insert.run("w1", "/home/imbatranim", "listing")).toThrow(/CHECK constraint/);
    svc.db.pragma("user_version = 14");
    svc.migrate();
    expect(svc.migrationFailure).toBeNull();
    expect(Number(svc.db.pragma("user_version", { simple: true }))).toBe(LEDGER_VERSION);
    expect(svc.db.prepare("SELECT path, kind FROM file_grants ORDER BY path").all()).toEqual([
      { path: "/home/imbatranim/Pictures", kind: "folder" },
      { path: "/home/imbatranim/a.txt", kind: "file" },
    ]);
    svc.db
      .prepare(
        `INSERT INTO file_grants (instance_id, app_id, path, kind, created_at)
         VALUES ('w1', 'notepad', '/home/imbatranim', 'listing', 1),
                ('w1', 'notepad', '/home/imbatranim/b.md', 'read', 1)`,
      )
      .run();
    svc.onApplicationShutdown();
  });

  it("a database at step 18 keeps its grants and takes an assets grant", () => {
    const svc = openService(join(dir, "assets.sqlite"));
    svc.db.exec(`
      DROP TABLE file_grants;
      CREATE TABLE file_grants (
        instance_id TEXT NOT NULL,
        app_id TEXT NOT NULL,
        path TEXT NOT NULL,
        kind TEXT NOT NULL CHECK (kind IN ('file', 'read', 'folder', 'listing')),
        created_at INTEGER NOT NULL,
        PRIMARY KEY (instance_id, path)
      );
    `);
    const insert = svc.db.prepare(
      `INSERT INTO file_grants (instance_id, app_id, path, kind, created_at)
       VALUES (?, 'notepad', ?, ?, 1)`,
    );
    insert.run("w1", "/home/imbatranim/a.md", "file");
    insert.run("w1", "/home/imbatranim", "listing");
    expect(() => insert.run("w1", "/home/imbatranim/assets", "assets")).toThrow(/CHECK constraint/);
    svc.db.pragma("user_version = 18");
    svc.migrate();
    expect(svc.migrationFailure).toBeNull();
    expect(Number(svc.db.pragma("user_version", { simple: true }))).toBe(LEDGER_VERSION);
    expect(svc.db.prepare("SELECT path, kind FROM file_grants ORDER BY path").all()).toEqual([
      { path: "/home/imbatranim", kind: "listing" },
      { path: "/home/imbatranim/a.md", kind: "file" },
    ]);
    const indexes = (
      svc.db.prepare("PRAGMA index_list(file_grants)").all() as {
        name: string;
      }[]
    ).map((i) => i.name);
    expect(indexes).toContain("file_grants_created_at");
    svc.db
      .prepare(
        `INSERT INTO file_grants (instance_id, app_id, path, kind, created_at)
         VALUES ('w1', 'notepad', '/home/imbatranim/assets', 'assets', 1)`,
      )
      .run();
    expect(() =>
      svc.db
        .prepare(
          `INSERT INTO file_grants (instance_id, app_id, path, kind, created_at)
           VALUES ('w1', 'notepad', '/b', 'everything', 1)`,
        )
        .run(),
    ).toThrow(/CHECK constraint/);
    svc.onApplicationShutdown();
  });

  it("a database at step 19 keeps its rows and takes the windows of a desktop", () => {
    const path = join(dir, "layouts.sqlite");
    const svc = openService(path);
    svc.db.exec(`
      DROP TABLE desktop_layouts;
      INSERT INTO sticky_notes (content, pos_x, pos_y) VALUES ('milk', 12, 34);
      INSERT INTO prefs (key, value) VALUES ('imbatranimos:sound', '{"volume":0.4}');
      INSERT INTO recent_files (root, path, app_id) VALUES ('home', 'a.md', 'notepad');
      PRAGMA user_version = 19;
    `);
    const before = schemaDump(svc.db);
    svc.onApplicationShutdown();

    const next = openService(path);
    expect(next.migrationFailure).toBeNull();
    expect(Number(next.db.pragma("user_version", { simple: true }))).toBe(LEDGER_VERSION);
    expect(next.db.prepare("SELECT content, pos_x, pos_y FROM sticky_notes").all()).toEqual([
      { content: "milk", pos_x: 12, pos_y: 34 },
    ]);
    expect(next.db.prepare("SELECT value FROM prefs").pluck().all()).toEqual(['{"volume":0.4}']);
    expect(next.db.prepare("SELECT path, app_id FROM recent_files").all()).toEqual([
      { path: "a.md", app_id: "notepad" },
    ]);
    const added = schemaDump(next.db)
      .split("\n")
      .filter((table) => !before.includes(table));
    expect(added).toEqual(["desktop_layouts(id:TEXT,layout:TEXT,left_at:INTEGER,tab:TEXT)"]);
    next.onApplicationShutdown();
  });

  it("a database at step 20 keeps its rows and takes the accepted installs", () => {
    const path = join(dir, "installs.sqlite");
    const svc = openService(path);
    svc.db.exec(`
      DROP TABLE marketplace_installs;
      INSERT INTO marketplace_apps (id, ref, build_id, root, entry, installed_at)
        VALUES ('demo', 'c1', 'c1-1', '', 'dist/app.mjs', 7);
      INSERT INTO desktop_layouts (id, tab, layout) VALUES ('d1', 'p1', '{}');
      INSERT INTO sticky_notes (content) VALUES ('milk');
      PRAGMA user_version = 20;
    `);
    const before = schemaDump(svc.db);
    svc.onApplicationShutdown();

    const next = openService(path);
    expect(next.migrationFailure).toBeNull();
    expect(Number(next.db.pragma("user_version", { simple: true }))).toBe(LEDGER_VERSION);
    expect(next.db.prepare("SELECT id, build_id, installed_at, runtime FROM marketplace_apps").all()).toEqual([
      { id: "demo", build_id: "c1-1", installed_at: 7, runtime: "native" },
    ]);
    expect(next.db.prepare("SELECT id, tab, layout FROM desktop_layouts").all()).toEqual([
      { id: "d1", tab: "p1", layout: "{}" },
    ]);
    expect(next.db.prepare("SELECT content FROM sticky_notes").pluck().all()).toEqual(["milk"]);
    const added = schemaDump(next.db)
      .split("\n")
      .filter((table) => !before.includes(table));
    expect(added).toEqual(["marketplace_installs(accepted_at:INTEGER,id:TEXT,manifest:TEXT,source:TEXT)"]);
    next.onApplicationShutdown();
  });

  it("a database of a newer build opens as it is, so that a rollback keeps what it holds", () => {
    const path = join(dir, "newer.sqlite");
    const newer = openService(path);
    newer.db.exec(`
      CREATE TABLE made_later (id TEXT PRIMARY KEY);
      INSERT INTO made_later VALUES ('x');
      INSERT INTO sticky_notes (content) VALUES ('milk');
      PRAGMA user_version = ${LEDGER_VERSION + 1};
    `);
    newer.onApplicationShutdown();

    const older = openService(path);
    expect(older.migrationFailure).toBeNull();
    expect(Number(older.db.pragma("user_version", { simple: true }))).toBe(LEDGER_VERSION + 1);
    older.db.exec("INSERT INTO sticky_notes (content) VALUES ('bread')");
    expect(older.db.prepare("SELECT content FROM sticky_notes ORDER BY id").pluck().all()).toEqual(["milk", "bread"]);
    expect(older.db.prepare("SELECT id FROM made_later").pluck().all()).toEqual(["x"]);
    older.onApplicationShutdown();
  });

  it("the copy for a backup has no desktop's windows, and the database keeps them", () => {
    const svc = openService(join(dir, "live.sqlite"));
    svc.db.exec(`
      INSERT INTO desktop_layouts (id, tab, layout, left_at) VALUES ('d1', 'p1', 'the words of a window title', 1);
      INSERT INTO sticky_notes (content) VALUES ('milk');
    `);
    const path = join(dir, "copy.sqlite");
    svc.snapshotTo(path);
    expect(readFileSync(path).includes("the words of a window title")).toBe(false);
    const copy = new Database(path, { readonly: true });
    expect(copy.prepare("SELECT count(*) FROM desktop_layouts").pluck().get()).toBe(0);
    expect(copy.prepare("SELECT content FROM sticky_notes").pluck().all()).toEqual(["milk"]);
    copy.close();
    expect(svc.db.prepare("SELECT id FROM desktop_layouts").pluck().all()).toEqual(["d1"]);
    svc.onApplicationShutdown();
  });
});
