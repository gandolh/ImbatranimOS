import { ForbiddenException, Injectable } from "@nestjs/common";
import { posix } from "path";

import { DbService } from "../../db/db.service";
import type { AppIdentity } from "./app-identity.types";
import { assertMode, impliedEntry, newEntry, permits, R, S_ISVTX, W, X, type EntryKind, type ModeEntry } from "./modes";

export type ModeOp = "read" | "write" | "list" | "traverse" | "create" | "delete" | "chmod";

export const MODE_REFUSED = "MODE_REFUSED";

interface Row {
  path: string;
  owner: string | null;
  group_name: string;
  mode: number;
}

@Injectable()
export class ModeStore {
  constructor(private readonly dbs: DbService) {}

  stat(path: string): ModeEntry | null {
    const row = this.dbs.db
      .prepare("SELECT path, owner, group_name, mode FROM file_modes WHERE path = ?")
      .get(modeKey(path)) as Row | undefined;
    return row ? toEntry(row) : null;
  }

  effective(path: string, kind: EntryKind): ModeEntry {
    return this.stat(path) ?? impliedEntry(kind);
  }

  set(path: string, entry: ModeEntry): void {
    assertMode(entry.mode);
    this.dbs.db
      .prepare(
        `INSERT INTO file_modes (path, owner, group_name, mode, updated_at)
         VALUES (?, ?, ?, ?, ?)
         ON CONFLICT(path) DO UPDATE SET owner = excluded.owner,
           group_name = excluded.group_name, mode = excluded.mode,
           updated_at = excluded.updated_at`,
      )
      .run(modeKey(path), entry.owner, entry.group, entry.mode, Date.now());
  }

  create(identity: AppIdentity | null, path: string, kind: EntryKind, mode?: number): ModeEntry {
    const key = modeKey(path);
    const parent = this.effective(posix.dirname(key), "directory");
    const entry = newEntry(identity, parent, kind, mode);
    if (entry === null) {
      this.dbs.db.prepare("DELETE FROM file_modes WHERE path = ?").run(key);
      return impliedEntry(kind);
    }
    this.set(key, entry);
    return entry;
  }

  chmod(path: string, kind: EntryKind, mode: number): ModeEntry {
    const entry = { ...this.effective(path, kind), mode };
    this.set(path, entry);
    return entry;
  }

  chown(path: string, kind: EntryKind, owner: string | null, group: string): ModeEntry {
    const entry = { ...this.effective(path, kind), owner, group };
    this.set(path, entry);
    return entry;
  }

  remove(path: string): void {
    const key = modeKey(path);
    const under = key === "/" ? "/" : `${key}/`;
    this.dbs.db
      .prepare("DELETE FROM file_modes WHERE path = ? OR substr(path, 1, ?) = ?")
      .run(key, under.length, under);
  }

  move(from: string, to: string): void {
    const src = modeKey(from);
    const dst = modeKey(to);
    if (src === dst) return;
    if (dst.startsWith(src === "/" ? "/" : `${src}/`)) {
      throw new Error(`Cannot move ${src} inside itself`);
    }
    const under = `${src}/`;
    this.dbs.db.transaction(() => {
      this.remove(dst);
      this.dbs.db
        .prepare(
          `UPDATE file_modes SET path = ? || substr(path, ?), updated_at = ?
           WHERE path = ? OR substr(path, 1, ?) = ?`,
        )
        .run(dst, src.length + 1, Date.now(), src, under.length, under);
    })();
  }

  may(identity: AppIdentity | null, op: ModeOp, path: string): boolean {
    if (identity === null) return true;
    const key = modeKey(path);
    const target = op === "create" || op === "delete" ? parentOf(key) : key;
    if (target === null) return false;
    const rows = this.rowsFor([...ancestorsOf(target), target, key]);
    const at = (p: string, kind: EntryKind) => rows.get(p) ?? impliedEntry(kind);

    for (const folder of ancestorsOf(target)) {
      if (!permits(identity, at(folder, "directory"), X)) return false;
    }
    switch (op) {
      case "read":
        return permits(identity, at(key, "file"), R);
      case "write":
        return permits(identity, at(key, "file"), W);
      case "list":
        return permits(identity, at(key, "directory"), R | X);
      case "traverse":
        return permits(identity, at(key, "directory"), X);
      case "chmod":
        return rows.get(key)?.owner === identity.appId;
      case "create":
        return permits(identity, at(target, "directory"), W | X);
      case "delete": {
        const parent = at(target, "directory");
        if (!permits(identity, parent, W | X)) return false;
        if ((parent.mode & S_ISVTX) === 0) return true;
        return rows.get(key)?.owner === identity.appId || parent.owner === identity.appId;
      }
    }
  }

  assert(identity: AppIdentity | null, op: ModeOp, path: string): void {
    if (this.may(identity, op, path)) return;
    throw new ForbiddenException({
      statusCode: 403,
      error: "Forbidden",
      code: MODE_REFUSED,
      message: `${identity?.appId ?? "The user"} may not ${op} ${modeKey(path)}`,
    });
  }

  rows(paths: readonly string[]): Map<string, ModeEntry> {
    return this.rowsFor(paths.map(modeKey));
  }

  private rowsFor(paths: string[]): Map<string, ModeEntry> {
    const unique = [...new Set(paths)];
    if (unique.length === 0) return new Map();
    const rows = this.dbs.db
      .prepare(
        `SELECT path, owner, group_name, mode FROM file_modes
         WHERE path IN (${unique.map(() => "?").join(", ")})`,
      )
      .all(...unique) as Row[];
    return new Map(rows.map((r) => [r.path, toEntry(r)]));
  }
}

export function modeKey(path: string): string {
  if (!posix.isAbsolute(path) || path.includes("\0")) {
    throw new Error(`A mode is kept for an absolute path, not ${path}`);
  }
  const normal = posix.normalize(path);
  return normal.length > 1 && normal.endsWith("/") ? normal.slice(0, -1) : normal;
}

export function ancestorsOf(key: string): string[] {
  if (key === "/") return [];
  const parts = key.split("/").slice(1, -1);
  const out = ["/"];
  let at = "";
  for (const part of parts) {
    at += `/${part}`;
    out.push(at);
  }
  return out;
}

function parentOf(key: string): string | null {
  return key === "/" ? null : posix.dirname(key);
}

function toEntry(row: Row): ModeEntry {
  return { owner: row.owner, group: row.group_name, mode: row.mode };
}
