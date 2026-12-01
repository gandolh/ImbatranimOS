import { Injectable } from "@nestjs/common";

import { DbService } from "../../db/db.service";
import type { AppIdentity } from "./app-identity.types";
import { ancestorsOf, modeKey, ModeStore, type ModeOp } from "./mode-store.service";

export type GrantKind = "file" | "read" | "folder" | "listing" | "assets";

export interface FileGrant {
  readonly instanceId: string;
  readonly appId: string;
  readonly path: string;
  readonly kind: GrantKind;
  readonly createdAt: number;
}

export const GRANT_MAX_AGE_MS = 30 * 24 * 60 * 60_000;

export const MAX_GRANTS_PER_INSTANCE = 256;

interface Row {
  instance_id: string;
  app_id: string;
  path: string;
  kind: GrantKind;
  created_at: number;
}

@Injectable()
export class FileGrants {
  constructor(
    private readonly dbs: DbService,
    private readonly modes: ModeStore,
  ) {}

  grant(target: { instanceId: string; appId: string }, path: string, kind: GrantKind, now = Date.now()): void {
    const key = modeKey(path);
    const db = this.dbs.db;
    db.transaction(() => {
      db.prepare("DELETE FROM file_grants WHERE created_at < ?").run(now - GRANT_MAX_AGE_MS);
      db.prepare(
        `INSERT INTO file_grants (instance_id, app_id, path, kind, created_at)
         VALUES (?, ?, ?, ?, ?)
         ON CONFLICT(instance_id, path) DO UPDATE SET app_id = excluded.app_id,
           kind = excluded.kind, created_at = excluded.created_at
         WHERE NOT (file_grants.app_id = excluded.app_id AND (
           (excluded.kind = 'listing' AND file_grants.kind = 'folder') OR
           (excluded.kind = 'read' AND file_grants.kind = 'file') OR
           (excluded.kind = 'assets' AND file_grants.kind = 'folder') OR
           (excluded.kind = 'listing' AND file_grants.kind = 'assets')))`,
      ).run(target.instanceId, target.appId, key, kind, now);
      db.prepare(
        `DELETE FROM file_grants WHERE instance_id = ? AND rowid NOT IN (
           SELECT rowid FROM file_grants WHERE instance_id = ?
           ORDER BY created_at DESC, rowid DESC LIMIT ?)`,
      ).run(target.instanceId, target.instanceId, MAX_GRANTS_PER_INSTANCE);
    })();
  }

  held(instanceId: string, appId: string): FileGrant[] {
    const rows = this.dbs.db
      .prepare(
        `SELECT instance_id, app_id, path, kind, created_at FROM file_grants
         WHERE instance_id = ? AND app_id = ?`,
      )
      .all(instanceId, appId) as Row[];
    return rows.map((r) => ({
      instanceId: r.instance_id,
      appId: r.app_id,
      path: r.path,
      kind: r.kind,
      createdAt: r.created_at,
    }));
  }

  revokeApp(appId: string): void {
    this.dbs.db.prepare("DELETE FROM file_grants WHERE app_id = ?").run(appId);
  }

  revokeInstance(instanceId: string): void {
    this.dbs.db.prepare("DELETE FROM file_grants WHERE instance_id = ?").run(instanceId);
  }

  covers(identity: AppIdentity, op: ModeOp, path: string): boolean {
    const key = modeKey(path);
    for (const grant of this.held(identity.instanceId, identity.appId)) {
      if (grant.kind === "file") {
        if (key === grant.path && FILE_OPS.has(op)) return true;
        continue;
      }
      if (grant.kind === "read") {
        if (key === grant.path && op === "read") return true;
        continue;
      }
      if (grant.kind === "listing") {
        if (key === grant.path) {
          if (op === "list" || op === "traverse") return true;
          continue;
        }
        if (op === "read" && parentOf(key) === grant.path && !this.crossesAnotherApp(identity.appId, grant.path, key)) {
          return true;
        }
        continue;
      }
      if (grant.kind === "assets") {
        if (this.addsTo(identity.appId, grant.path, op, key)) return true;
        continue;
      }
      if (grant.kind !== "folder") continue;
      if (!within(grant.path, key) || op === "chmod") continue;
      if ((op === "create" || op === "delete") && key === grant.path) continue;
      if (this.crossesAnotherApp(identity.appId, grant.path, key)) continue;
      return true;
    }
    return false;
  }

  addsAt(identity: AppIdentity, key: string): "folder" | "file" | null {
    const at = modeKey(key);
    for (const grant of this.held(identity.instanceId, identity.appId)) {
      if (grant.kind !== "assets") continue;
      if (at === grant.path) return "folder";
      if (parentOf(at) === grant.path && !this.crossesAnotherApp(identity.appId, grant.path, at)) {
        return "file";
      }
    }
    return null;
  }

  ownedByAnother(appId: string, keys: readonly string[]): boolean {
    for (const entry of this.modes.rows(keys).values()) {
      if (entry.owner !== null && entry.owner !== appId) return true;
    }
    return false;
  }

  private addsTo(appId: string, top: string, op: ModeOp, key: string): boolean {
    if (key === top) {
      return op === "create" || op === "list" || op === "traverse";
    }
    return (op === "read" || op === "create") && parentOf(key) === top && !this.crossesAnotherApp(appId, top, key);
  }

  private crossesAnotherApp(appId: string, top: string, key: string): boolean {
    if (key === top) return false;
    const below = [...ancestorsOf(key), key].filter((p) => p !== top && within(top, p));
    for (const entry of this.modes.rows(below).values()) {
      if (entry.owner !== null && entry.owner !== appId) return true;
    }
    return false;
  }
}

const FILE_OPS: ReadonlySet<ModeOp> = new Set(["read", "write", "create"]);

function parentOf(key: string): string {
  const cut = key.lastIndexOf("/");
  return cut <= 0 ? "/" : key.slice(0, cut);
}

function within(top: string, key: string): boolean {
  if (key === top) return true;
  return key.startsWith(top === "/" ? "/" : `${top}/`);
}
