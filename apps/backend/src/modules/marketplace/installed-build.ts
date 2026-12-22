import type Database from "better-sqlite3";
import { isInnerPath } from "./catalog";
import type { InstalledRow } from "./marketplace.service";
import { isAppId } from "./recorded-build";
import { BUILD_ID } from "./url-app-record";

type BuildRow = Pick<InstalledRow, "id" | "build_id" | "root" | "entry">;

/**
 * Whether a row names a build the way an install writes it, so that every path made of it
 * lies in that build's own folder.
 */
export function namesOwnBuild(row: Readonly<Record<keyof BuildRow, unknown>>): row is BuildRow {
  const { id, build_id: buildId, root, entry } = row;
  if (typeof id !== "string" || typeof buildId !== "string") return false;
  if (typeof root !== "string" || typeof entry !== "string") return false;
  return isAppId(id) && BUILD_ID.test(buildId) && isInnerPath(root) && isInnerPath(entry);
}

/** Drop the rows that name no build an install wrote. Returns their ids. */
export function dropForeignBuilds(db: Database.Database): string[] {
  const rows = db.prepare("SELECT rowid AS rowId, id, build_id, root, entry FROM marketplace_apps").all() as (Record<
    keyof BuildRow,
    unknown
  > & { rowId: number })[];
  const foreign = rows.filter((row) => !namesOwnBuild(row));
  const drop = db.prepare("DELETE FROM marketplace_apps WHERE rowid = ?");
  for (const { rowId } of foreign) drop.run(rowId);
  return foreign.map(({ id }) => String(id));
}
