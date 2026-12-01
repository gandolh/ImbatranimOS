import { Injectable } from "@nestjs/common";
import { DbService } from "../../db/db.service";

const MAX_RECENTS = 50;
export const MAX_FOLDER_RECENTS_PER_APP = 10;

export type RecentKind = "file" | "folder";

export interface RecentFile {
  id: number;
  root: string;
  path: string;
  appId: string;
  kind: RecentKind;
  lastOpened: string;
}

interface RecentRow {
  id: number;
  root: string;
  path: string;
  app_id: string;
  kind: RecentKind;
  last_opened: string;
}

@Injectable()
export class RecentService {
  constructor(private readonly db: DbService) {}

  list(): RecentFile[] {
    const rows = this.db.db
      .prepare(
        `SELECT id, root, path, app_id, kind, last_opened FROM recent_files
         ORDER BY last_opened DESC, id DESC`,
      )
      .all() as RecentRow[];
    return rows.map((r) => ({
      id: r.id,
      root: r.root,
      path: r.path,
      appId: r.app_id,
      kind: r.kind,
      lastOpened: r.last_opened,
    }));
  }

  record(
    root: string,
    path: string,
    appId: string,
    writable: boolean | undefined = true,
    kind: RecentKind = "file",
  ): void {
    const w = writable === undefined ? null : writable ? 1 : 0;
    const tx = this.db.db.transaction(() => {
      this.db.db
        .prepare(
          `INSERT INTO recent_files (root, path, app_id, writable, kind, last_opened)
           VALUES (@root, @path, @appId, COALESCE(@w, 0), @kind, CURRENT_TIMESTAMP)
           ON CONFLICT(root, path) DO UPDATE
             SET writable = CASE
                   WHEN @w IS NULL THEN recent_files.writable
                   WHEN recent_files.app_id = @appId
                     THEN MAX(recent_files.writable, @w)
                   ELSE @w
                 END,
                 app_id = @appId, kind = @kind,
                 last_opened = CURRENT_TIMESTAMP`,
        )
        .run({ root, path, appId, w, kind });
      this.prune(appId);
    });
    tx();
  }

  prune(appId: string): void {
    this.db.db
      .prepare(
        `DELETE FROM recent_files WHERE kind = 'file' AND id NOT IN (
           SELECT id FROM recent_files WHERE kind = 'file'
           ORDER BY last_opened DESC, id DESC LIMIT ?
         )`,
      )
      .run(MAX_RECENTS);
    this.db.db
      .prepare(
        `DELETE FROM recent_files WHERE kind = 'folder' AND app_id = @appId
           AND id NOT IN (
             SELECT id FROM recent_files WHERE kind = 'folder' AND app_id = @appId
             ORDER BY last_opened DESC, id DESC LIMIT @max
           )`,
      )
      .run({ appId, max: MAX_FOLDER_RECENTS_PER_APP });
  }

  isRecentOf(root: string, path: string, appId: string): boolean {
    return this.ownRecent(root, path, appId) !== null;
  }

  ownRecent(root: string, path: string, appId: string): { writable: boolean; kind: RecentKind } | null {
    const row = this.db.db
      .prepare(`SELECT writable, kind FROM recent_files WHERE root = ? AND path = ? AND app_id = ?`)
      .get(root, path, appId) as { writable: number; kind: RecentKind } | undefined;
    return row === undefined ? null : { writable: row.writable === 1, kind: row.kind };
  }

  remove(root: string, path: string, appId?: string): void {
    if (appId === undefined) {
      this.db.db.prepare(`DELETE FROM recent_files WHERE root = ? AND path = ?`).run(root, path);
      return;
    }
    this.db.db.prepare(`DELETE FROM recent_files WHERE root = ? AND path = ? AND app_id = ?`).run(root, path, appId);
  }

  removeApps(appIds: readonly string[]): void {
    const remove = this.db.db.prepare(`DELETE FROM recent_files WHERE app_id = ?`);
    this.db.db.transaction(() => {
      for (const appId of appIds) remove.run(appId);
    })();
  }

  clear(): void {
    this.db.db.prepare(`DELETE FROM recent_files`).run();
  }
}
