import { ConflictException, Injectable, Logger, OnApplicationBootstrap, Optional } from "@nestjs/common";

import * as fs from "fs/promises";
import { join } from "path";

import { DbService } from "../../db/db.service";
import { FilesService } from "../files/files.service";
import { MAX_FOLDER_RECENTS_PER_APP, RecentService } from "../files/recent.service";
import { LogService } from "../logs/log.service";
import type { AppIdentity } from "../app-identity/app-identity.types";
import { AppDataService } from "./app-data.service";
import type { DataKind } from "./app-data.paths";

export type TableSource = (table: string) => string | null;

const live: TableSource = (table) => table;

type Move = {
  appId: string;
  group: string;
  name: string;
  tables: readonly string[];
  kind: DataKind;
  files(): { files: Map<string, string>; summary: string } | Promise<{ files: Map<string, string>; summary: string }>;
  keep?(): void;
};

const json = (doc: unknown) => `${JSON.stringify(doc, null, 2)}\n`;

type TodoRow = {
  id: number;
  text: string;
  completed: number;
  position: number;
  due_at: number | null;
  priority: number;
  list_id: number | null;
  created_at: string;
  updated_at: string;
};
type ListRow = { id: number; name: string; position: number };
type GroupRow = {
  id: number;
  name: string;
  icon: string | null;
  parent_id: number | null;
  position: number;
};
type RepoRow = { root: string; path: string; last_opened: string | null };
type LinkRow = {
  id: number;
  group_id: number;
  title: string;
  url: string;
  icon: string | null;
  position: number;
};

@Injectable()
export class DataMovesService implements OnApplicationBootstrap {
  private readonly logger = new Logger(DataMovesService.name);

  constructor(
    private readonly dbs: DbService,
    private readonly data: AppDataService,
    private readonly fileRoots: FilesService,
    private readonly recent: RecentService,
    @Optional() private readonly logs?: LogService,
  ) {}

  async onApplicationBootstrap(): Promise<void> {
    await this.run();
  }

  private running: Promise<unknown> = Promise.resolve();

  run(): Promise<void> {
    return this.queued(() => this.runOnce());
  }

  queued<T>(work: () => Promise<T>): Promise<T> {
    const next = this.running.then(work, work);
    this.running = next.catch(() => undefined);
    return next;
  }

  movedTables(): { appId: string; name: string; tables: readonly string[] }[] {
    return this.moves().map(({ appId, name, tables }) => ({
      appId,
      name,
      tables,
    }));
  }

  async filesFrom(appId: string, from: TableSource): Promise<Map<string, string>> {
    const move = this.moves(from, true).find((m) => m.appId === appId);
    if (!move) return new Map();
    return (await move.files()).files;
  }

  private moves(from: TableSource = live, keepGone = false): Move[] {
    return [this.todoMove(from), this.bookmarksMove(from), this.gitRecentsMove(from, keepGone)];
  }

  private async runOnce(): Promise<void> {
    if (this.dbs.migrationFailure || !this.dbs.db?.open) return;
    for (const move of this.moves()) {
      try {
        await this.runOne(move);
      } catch (err) {
        const message = `${move.name}'s data could not be moved into its folder, so it stays in the database and the move runs again at the next start: ${errorText(err)}`;
        this.logger.warn(message);
        this.record("warn", "app-data.move.failed", message, move.appId);
      }
    }
  }

  private async runOne(move: Move): Promise<void> {
    const present = move.tables.filter((t) => this.hasTable(t));
    if (present.length === 0) return;
    const planned = await move.files();
    const identity: AppIdentity = {
      appId: move.appId,
      instanceId: `os-move-${move.appId}`,
      windowId: null,
      groups: [move.appId, move.group],
    };
    for (const [path, content] of planned.files) {
      if (await this.differs(move.appId, move.kind, path, content)) {
        this.setAside(move, present, path);
        return;
      }
    }
    for (const [path, content] of planned.files) {
      try {
        await this.data.place(identity, move.kind, path, content);
      } catch (err) {
        if (!(err instanceof ConflictException)) throw err;
        this.setAside(move, present, path);
        return;
      }
    }
    this.dbs.db.transaction(() => {
      move.keep?.();
      for (const table of present) this.dbs.db.exec(`DROP TABLE ${table}`);
    })();
    const summary = planned.summary;
    if (summary) {
      this.record("info", "app-data.move.done", `${move.name}'s data moved into its folder: ${summary}.`, move.appId);
    }
  }

  private async differs(appId: string, kind: DataKind, path: string, content: string): Promise<boolean> {
    const abs = join(this.data.folder(appId, kind), path);
    const stat = await fs.lstat(abs).catch(() => null);
    if (!stat) return false;
    if (!stat.isFile()) return true;
    return !(await fs.readFile(abs)).equals(Buffer.from(content, "utf8"));
  }

  private setAside(move: Move, tables: readonly string[], path: string): void {
    const day = new Date().toISOString().slice(0, 10).replaceAll("-", "");
    const names: string[] = [];
    this.dbs.db.transaction(() => {
      for (const table of tables) {
        let name = `${table}_premove_${day}`;
        for (let n = 2; this.hasTable(name); n++) {
          name = `${table}_premove_${day}_${n}`;
        }
        this.dbs.db.exec(`ALTER TABLE ${table} RENAME TO ${name}`);
        names.push(name);
      }
    })();
    const message = `${move.name} has written its own ${path} since its data was first moved, so the move stops there and writes nothing more. The old rows are kept, set aside as ${names.join(", ")}.`;
    this.logger.warn(message);
    this.record("warn", "app-data.move.set-aside", message, move.appId);
  }

  private todoMove(from: TableSource): Move {
    return {
      appId: "todo",
      group: "accessories",
      name: "Todo",
      tables: ["todos", "todo_lists"],
      kind: "data",
      files: () => {
        const todos = this.rows<TodoRow>(
          from("todos"),
          (table) => `SELECT id, text, completed, position, due_at, priority, list_id,
                  created_at, updated_at
             FROM ${table} ORDER BY position ASC, id ASC`,
        );
        const lists = this.rows<ListRow>(
          from("todo_lists"),
          (table) => `SELECT id, name, position FROM ${table} ORDER BY position ASC, id ASC`,
        );
        const files = new Map<string, string>();
        if (todos.length === 0 && lists.length === 0) {
          return { files, summary: "" };
        }
        const stored = (t: TodoRow) => ({
          id: t.id,
          text: t.text,
          completed: t.completed === 1,
          position: t.position,
          dueAt: t.due_at,
          priority: t.priority === 1,
          createdAt: t.created_at,
          updatedAt: t.updated_at,
        });
        const listIds = new Set(lists.map((l) => l.id));
        for (const list of lists) {
          files.set(
            `lists/${list.id}.json`,
            json({
              id: list.id,
              name: list.name,
              position: list.position,
              todos: todos.filter((t) => t.list_id === list.id).map(stored),
            }),
          );
        }
        const unfiled = todos.filter((t) => t.list_id === null || !listIds.has(t.list_id));
        if (unfiled.length > 0) {
          files.set("unfiled.json", json({ todos: unfiled.map(stored) }));
        }
        return {
          files,
          summary: `${count(todos.length, "task")} in ${count(lists.length, "list")}`,
        };
      },
    };
  }

  private bookmarksMove(from: TableSource): Move {
    return {
      appId: "bookmarks",
      group: "accessories",
      name: "Bookmarks",
      tables: ["bookmark_links", "bookmark_groups"],
      kind: "data",
      files: () => {
        const groups = this.rows<GroupRow>(
          from("bookmark_groups"),
          (table) => `SELECT id, name, icon, parent_id, position FROM ${table} ORDER BY position ASC, id ASC`,
        );
        const links = this.rows<LinkRow>(
          from("bookmark_links"),
          (table) => `SELECT id, group_id, title, url, icon, position FROM ${table} ORDER BY position ASC, id ASC`,
        );
        const files = new Map<string, string>();
        if (groups.length === 0) return { files, summary: "" };
        const kept = links.filter((l) => groups.some((g) => g.id === l.group_id));
        files.set(
          "bookmarks.json",
          json({
            groups: groups.map((g) => ({
              id: g.id,
              name: g.name,
              icon: g.icon,
              parentId: g.parent_id,
              position: g.position,
              links: kept
                .filter((l) => l.group_id === g.id)
                .map((l) => ({
                  id: l.id,
                  title: l.title,
                  url: l.url,
                  icon: l.icon,
                  position: l.position,
                })),
            })),
          }),
        );
        return {
          files,
          summary: `${count(kept.length, "bookmark")} in ${count(groups.length, "folder")}`,
        };
      },
    };
  }

  private gitRecentsMove(from: TableSource, keepGone: boolean): Move {
    let kept: RepoRow[] = [];
    return {
      appId: "git-gui",
      group: "developer",
      name: "Git GUI",
      tables: ["git_recent_repos"],
      kind: "state",
      files: async () => {
        const rows = this.rows<RepoRow>(
          from("git_recent_repos"),
          (table) => `SELECT root, path, last_opened FROM ${table}
            WHERE app_id = 'git-gui' ORDER BY last_opened DESC, id DESC`,
        );
        kept = [];
        for (const row of rows) {
          if (kept.length === MAX_FOLDER_RECENTS_PER_APP) break;
          if (keepGone || (await this.isFolder(row.root, row.path))) kept.push(row);
        }
        const files = new Map<string, string>();
        if (kept.length === 0) return { files, summary: "" };
        files.set("recents.json", json({ repos: kept.map((r) => ({ root: r.root, path: r.path })) }));
        return {
          files,
          summary: count(kept.length, "recent repository", "recent repositories"),
        };
      },
      keep: () => {
        const insert = this.dbs.db.prepare(
          `INSERT INTO recent_files (root, path, app_id, writable, kind, last_opened)
           VALUES (?, ?, 'git-gui', 1, 'folder', COALESCE(?, CURRENT_TIMESTAMP))
           ON CONFLICT(root, path) DO NOTHING`,
        );
        for (const r of kept) insert.run(r.root, r.path, r.last_opened);
        this.recent.prune("git-gui");
      },
    };
  }

  private async isFolder(root: string, path: string): Promise<boolean> {
    return this.fileRoots
      .resolveSafe(root, path)
      .then(({ abs }) => fs.stat(abs))
      .then((s) => s.isDirectory())
      .catch(() => false);
  }

  private hasTable(name: string): boolean {
    return this.dbs.db.prepare("SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = ?").get(name) !== undefined;
  }

  private rows<T>(table: string | null, sql: (table: string) => string): T[] {
    if (table === null || !this.hasTable(table)) return [];
    return this.dbs.db.prepare(sql(table)).all() as T[];
  }

  private record(level: "info" | "warn", event: string, message: string, appId: string): void {
    try {
      this.logs?.record(level, event, message, { appId });
    } catch {
      // The log table is the casualty; the move itself is done or retried.
    }
  }
}

function count(n: number, noun: string, plural = `${noun}s`): string {
  return `${n} ${n === 1 ? noun : plural}`;
}

function errorText(err: unknown): string {
  return err instanceof Error ? err.message : String(err);
}
