import { randomUUID } from "crypto";
import {
  accessSync,
  chmodSync,
  closeSync,
  constants,
  fsyncSync,
  lstatSync,
  mkdirSync,
  openSync,
  promises as fs,
  readdirSync,
  readFileSync,
  renameSync,
  rmdirSync,
  rmSync,
} from "fs";
import { basename, dirname, join } from "path";

/** How the folder begins, in the home, that holds the backup's files until they are moved in. */
export const RESTORE_STAGING_PREFIX = ".imbatranim-restore-";

/** How the folder begins, in the home, that holds the old files until a restore is done with them. */
export const RESTORE_ROLLBACK_PREFIX = ".imbatranim-rollback-";

/** How the names begin of what a restore keeps for itself among the old files. No backup holds one. */
export const UNDO_PREFIX = ".imbatranim-undo";

/** The restore's plan. As long as the rollback folder has it, the restore isn't done, and a start undoes it. */
const UNDO_FILE = `${UNDO_PREFIX}.json`;
const UNDO_FILE_PART = `${UNDO_FILE}.part`;

/** The old database, when it lies in no entry that the backup brings. */
export const OLD_DATABASE = `${UNDO_PREFIX}-database`;

const ALL_MODES = 0o7777;

/** An empty file right in the home: a start undid a restore, and the person still has to be told. */
const NOTICE_FILE = `${UNDO_PREFIX}-notice`;

/** One entry of the backup. Only an old folder that has to be opened before it moves brings its `mode`. */
export interface PlannedEntry {
  name: string;
  existed: boolean;
  mode?: number;
}

/** What a restore is about to do, in the order it does it. */
interface RestorePlan {
  /** The folder with the backup's files, by its name in the home. */
  staging: string;
  entries: PlannedEntry[];
  /** Where the database lies when no entry brings its folder along: the restore moves it by itself. */
  database: string | null;
}

/** What a start did about restores that were cut short. */
interface CutShortRestores {
  undone: boolean;
  /** Why one could not be undone, with its folder's name. */
  failure: string | null;
}

/** Whether something lies at `path`, a link that leads nowhere included. Throws when the disk can't say. */
function isThere(path: string): boolean {
  return lstatSync(path, { throwIfNoEntry: false }) !== undefined;
}

/** Write out which names the folder has. What lies in its files is not part of that. */
export function syncFolder(path: string): void {
  const fd = openSync(path, "r");
  try {
    fsyncSync(fd);
  } finally {
    closeSync(fd);
  }
}

/**
 * The mode of a folder that its owner can't write into: Linux moves no such folder into another one. Undefined for
 * everything else, a link to such a folder too.
 */
function modeWhenClosed(path: string): number | undefined {
  const stat = lstatSync(path, { throwIfNoEntry: false });
  if (!stat?.isDirectory()) return undefined;
  try {
    accessSync(path, constants.W_OK);
    return undefined;
  } catch {
    return stat.mode & ALL_MODES;
  }
}

/** The plan for moving `names` from the staging folder into the home. */
export function planRestore(home: string, staging: string, names: string[], database: string | null): RestorePlan {
  const entries = names.map((name) => {
    const live = join(home, name);
    return { name, existed: isThere(live), mode: modeWhenClosed(live) };
  });
  return { staging, entries, database };
}

/** Write the plan into the rollback folder, whole or not at all, and on the disk before anything moves. */
export async function writeRestorePlan(home: string, folder: string, plan: RestorePlan): Promise<void> {
  const rollback = join(home, folder);
  const part = join(rollback, UNDO_FILE_PART);
  const file = await fs.open(part, "wx");
  try {
    await file.writeFile(JSON.stringify(plan));
    await file.sync();
  } finally {
    await file.close();
  }
  await fs.rename(part, join(rollback, UNDO_FILE));
  syncFolder(rollback);
  syncFolder(home);
}

/** From here on no start undoes the restore. The moves in the home are on the disk first. */
export function removeRestorePlan(home: string, folder: string): void {
  syncFolder(home);
  rmSync(join(home, folder, UNDO_FILE), { force: true });
  syncFolder(join(home, folder));
}

/** Whether the rollback folder has its undo file. True when the disk can't say, so nothing gets deleted. */
export function hasRestorePlan(home: string, folder: string): boolean {
  try {
    return isThere(join(home, folder, UNDO_FILE));
  } catch {
    return true;
  }
}

/** Delete the folder of a restore that had moved nothing yet. False when the folder holds something. */
export function dropUnusedRollback(home: string, folder: string): boolean {
  try {
    rmSync(join(home, folder, UNDO_FILE_PART), { force: true });
    rmdirSync(join(home, folder));
    return true;
  } catch {
    return false;
  }
}

/** Put the database `kept` back at `path`, over the restored one. Nothing happens when `kept` isn't there. */
export function putDatabaseBack(kept: string, path: string): void {
  if (!isThere(kept)) return;
  for (const suffix of ["-wal", "-shm", "-journal"]) rmSync(path + suffix, { force: true });
  renameSync(kept, path);
  syncFolder(dirname(path));
}

/**
 * Close the old folders again that a restore opened to move them. That goes by what lies on the disk, not by what was
 * moved: a stop may have come between the opening and the move, or in the middle of this. One that is not back in its
 * place stays open, and so does what lies there instead. One that has its mode gets no `chmod`: the system refuses that to
 * everyone but the owner, and another user's folder, which no restore could open, may be among them.
 */
export function giveOldModes(home: string, folder: string, entries: PlannedEntry[]): void {
  for (const { name, mode } of entries) {
    const live = join(home, name);
    if (mode === undefined || isThere(join(home, folder, name))) continue;
    const stat = lstatSync(live, { throwIfNoEntry: false });
    if (!stat?.isDirectory()) continue;
    if ((stat.mode & ALL_MODES) !== mode) chmodSync(live, mode);
    syncIfReadable(live);
  }
}

/** A folder at 0000 can't be opened for that, nor can another user's at 0700. */
function syncIfReadable(folder: string): void {
  try {
    syncFolder(folder);
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code !== "EACCES") throw err;
  }
}

/**
 * Every start finds the notice from here on, until somebody was told. A full disk may take no new file. That doesn't
 * end the undo, which has every old file back by now: then only this start has the notice.
 */
function leaveNotice(home: string): void {
  try {
    closeSync(openSync(join(home, NOTICE_FILE), "a"));
  } catch {
    // This start tells it from memory.
  }
}

/** Whether an earlier start undid a restore and nobody was told yet. */
export function isNoticeDue(home: string): boolean {
  try {
    return isThere(join(home, NOTICE_FILE));
  } catch {
    return false;
  }
}

/** The person was told. Throws when the disk refuses it. */
export function removeNotice(home: string): void {
  rmSync(join(home, NOTICE_FILE), { force: true });
}

/** The folders in the home that hold old files, by name. */
export function rollbackFolders(home: string): string[] {
  if (!isThere(home)) return [];
  return readdirSync(home).filter((name) => name.startsWith(RESTORE_ROLLBACK_PREFIX));
}

/**
 * Undo every restore that has its undo file still. Runs at a start, before the database opens.
 * `database` is the path where it lies, as the plan names it.
 * The first step that fails ends it: the file stays, so the next start goes on from there.
 */
export function undoCutShortRestores(home: string, database: string): CutShortRestores {
  let undone = false;
  for (const folder of rollbackFolders(home)) {
    try {
      if (!hasRestorePlan(home, folder)) continue;
      undoRestore(home, folder, database);
      undone = true;
    } catch (err) {
      const reason = err instanceof Error ? err.message : String(err);
      return {
        undone: false,
        failure: `a restore did not finish, and putting the old files back failed: ${reason}. Those that are not back yet are in ${folder}, in the home folder. Start the system again to try once more.`,
      };
    }
  }
  return { undone, failure: null };
}

/**
 * Where something new goes that lies in the place of an old entry: beside the old files, where no start deletes
 * it. The name is a new one each time, and short enough for the 255 bytes that a file system takes.
 */
function newerPlace(rollback: string, name: string): string {
  return join(rollback, `newer-${randomUUID()}-${name.slice(0, 60)}`);
}

/**
 * Undo in reverse, and look at the disk before each step, so an undo that was cut short goes on where it
 * stopped. A backup's entry goes to the staging folder, which the start then deletes. When it is there
 * already, what lies in its place is the person's, or the log of a start that stayed closed.
 */
function undoRestore(home: string, folder: string, database: string): void {
  const rollback = join(home, folder);
  const plan = readPlan(join(rollback, UNDO_FILE), database);
  const staging = join(home, plan.staging);
  mkdirSync(staging, { recursive: true });
  if (plan.database !== null) putDatabaseBack(join(rollback, OLD_DATABASE), plan.database);
  for (const { name, existed } of [...plan.entries].reverse()) {
    const live = join(home, name);
    const parked = join(rollback, name);
    const staged = join(staging, name);
    if (isThere(parked)) {
      if (isThere(live)) renameSync(live, isThere(staged) ? newerPlace(rollback, name) : staged);
      renameSync(parked, live);
    } else if (!existed && !isThere(staged) && isThere(live)) {
      renameSync(live, staged);
    }
  }
  giveOldModes(home, folder, plan.entries);
  leaveNotice(home);
  removeRestorePlan(home, folder);
  dropUnusedRollback(home, folder);
}

const isPlainName = (value: unknown): value is string =>
  typeof value === "string" && value !== "" && value !== "." && value !== ".." && basename(value) === value;

/** An older version wrote no modes. */
const isMode = (value: unknown): boolean =>
  value === undefined || (Number.isInteger(value) && (value as number) >= 0 && (value as number) <= ALL_MODES);

/** A plan names the machine's own database or none; with any other it is damaged. */
function readPlan(path: string, ownDatabase: string): RestorePlan {
  const plan = JSON.parse(readFileSync(path, "utf8")) as Partial<RestorePlan> | null;
  const { staging, entries, database } = plan ?? {};
  if (
    !isPlainName(staging) ||
    !staging.startsWith(RESTORE_STAGING_PREFIX) ||
    !Array.isArray(entries) ||
    !entries.every((entry) => isPlainName(entry?.name) && typeof entry.existed === "boolean" && isMode(entry.mode)) ||
    !(database === null || database === ownDatabase)
  ) {
    throw new Error(`${basename(path)} is damaged`);
  }
  return { staging, entries, database };
}
