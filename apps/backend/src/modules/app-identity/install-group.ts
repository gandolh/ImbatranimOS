import type { DbService } from "../../db/db.service";
import { recordedBuild } from "../marketplace/recorded-build";
import { SYSTEM_GROUP } from "./app-identity.types";

export function installGroupOf(dbs: DbService, appId: string): string | null {
  const rows = dbs.db
    .prepare("SELECT id, entry, entries FROM marketplace_apps WHERE runtime <> 'sandboxed' ORDER BY id")
    .all() as { id: string; entry: string; entries: string | null }[];
  for (const row of rows) {
    if (recordedBuild(row)?.entries.has(appId)) return row.id;
  }
  return null;
}

export function groupsOf(dbs: DbService, appId: string): string[] {
  const install = installGroupOf(dbs, appId);
  if (install === null) return [...new Set([appId, SYSTEM_GROUP])];
  return [...new Set([appId, install])].filter((g) => g !== SYSTEM_GROUP);
}
