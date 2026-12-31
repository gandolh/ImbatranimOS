import { randomUUID } from "crypto";
import {
  accessSync,
  type BigIntStats,
  chmodSync,
  closeSync,
  constants,
  fsyncSync,
  lstatSync,
  lutimesSync,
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

/** How the names begin, right in the home, that a restore or an unpacking works with. A start acts on what has one. */
export const WORK_PREFIXES: readonly string[] = [
  RESTORE_STAGING_PREFIX,
  RESTORE_ROLLBACK_PREFIX,
  UNDO_PREFIX,
  ".archive-tmp-",
];

/** Whether `path`, or what it lies in right in the home, is something a restore or an unpacking works with. */
export function isWorkFolder(path: string): boolean {
  return WORK_PREFIXES.some((prefix) => path.startsWith(prefix));
}

/** The restore's plan. As long as the rollback folder has it, the restore isn't done, and a start undoes it. */
const UNDO_FILE = `${UNDO_PREFIX}.json`;
const UNDO_FILE_PART = `${UNDO_FILE}.part`;

/** The plan of a restore that is done, under its other name: what comes after the last move is still to do. */
const DONE_FILE = `${UNDO_PREFIX}-done.json`;

/** An empty file beside the plan, under either name: it could not go, and the desktop went on. */
const MARK_FILE = `${UNDO_PREFIX}-open`;

/**
 * An empty file beside the old files, from when some of them could not go back until somebody was told. Its name says how
 * that restore ended.
 */
const KEPT_FILES = { done: `${UNDO_PREFIX}-kept`, failed: `${UNDO_PREFIX}-kept-failed` } as const;

/** How a restore ended whose old files could not all go back. */
export type Ending = keyof typeof KEPT_FILES;

/** What says beside the old files that a restore is done. It goes after them, and is none of them. */
export const DONE_FILES: readonly string[] = [DONE_FILE, MARK_FILE];

/** The old database, when it lies in no entry that the backup brings. */
export const OLD_DATABASE = `${UNDO_PREFIX}-database`;

/** SQLite's files beside a database. The index of a log is made anew from the log. */
const LOGS = ["-wal", "-journal"];
const SIDECARS = [...LOGS, "-shm"];

/** The folder that a restore and the server write in themselves, whatever the person does. */
export const SYSTEM_FOLDER = ".imbatranim";

const ALL_MODES = 0o7777;

/** An empty file right in the home: a start undoes a restore, and the person still has to be told. */
const NOTICE_FILE = `${UNDO_PREFIX}-notice`;

/** What a move leaves as it is. In text, because the numbers can be larger than those that JSON holds exactly. */
interface Identity {
  /** The number that the disk gave the file. */
  number: string;
  size: string;
  /** When its content changed, in nanoseconds. */
  time: string;
}

/** One entry of the backup. Only an old folder that has to be opened before it moves brings its `mode`. */
export interface PlannedEntry {
  name: string;
  existed: boolean;
  mode?: number;
  /** The backup's entry as it lay in the staging folder. An older version wrote nothing, and then no start deletes it. */
  staged?: Identity;
}

/** What a restore is about to do, in the order it does it. */
export interface RestorePlan {
  /** The folder with the backup's files, by its name in the home. */
  staging: string;
  entries: PlannedEntry[];
  /** Where the database lies when no entry brings its folder along: the restore moves it by itself. */
  database: string | null;
  /** The backup's folders that are closed at the end, by their path in the home. An older version wrote none. */
  folderModes?: [path: string, mode: number][];
  /** When the backup was made, for the system log. An older version didn't write it. */
  createdAt?: string;
}

/** What a start did about restores that were cut short. */
interface CutShortRestores {
  /** Whether it undid one that the person has to be told about. */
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

function identityOf({ ino, size, mtimeNs }: BigIntStats): Identity {
  return { number: String(ino), size: String(size), time: String(mtimeNs) };
}

/** The plan for moving `names` from the staging folder into the home. */
export function planRestore(home: string, staging: string, names: string[], database: string | null): RestorePlan {
  const entries = names.map((name) => {
    const live = join(home, name);
    const staged = identityOf(lstatSync(join(home, staging, name), { bigint: true }));
    return { name, existed: isThere(live), mode: modeWhenClosed(live), staged };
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

/**
 * The restore is done: from here on no start undoes it, and one that finds the done file finishes it. The moves in the
 * home are on the disk first. When this throws, the plan has its first name still or again. When it can't have it back,
 * the restore stays done, because a start goes by the name.
 */
export function markRestoreDone(home: string, folder: string): void {
  const plan = join(home, folder, UNDO_FILE);
  const done = join(home, folder, DONE_FILE);
  syncFolder(home);
  renameSync(plan, done);
  try {
    syncFolder(join(home, folder));
  } catch (err) {
    try {
      renameSync(done, plan);
    } catch {
      return;
    }
    throw err;
  }
}

/** The restore was undone: no start does it again. The moves in the home are on the disk first. */
export function removeRestorePlan(home: string, folder: string): void {
  syncFolder(home);
  rmSync(join(home, folder, UNDO_FILE), { force: true });
  syncFolder(join(home, folder));
}

/** Nothing is left to do after the restore. Throws when the disk refuses it. */
export function removeDoneFile(home: string, folder: string): void {
  rmSync(join(home, folder, DONE_FILE), { force: true });
  syncFolder(join(home, folder));
}

/**
 * The person works on although the undo file or the done file is still there: whatever a start finds in the place of an
 * old entry may be theirs from here on, the rows in the database too, and what it doesn't find they may have deleted.
 * Throws when the disk refuses it.
 */
export function markOpenDesktop(home: string, folder: string): void {
  closeSync(openSync(join(home, folder, MARK_FILE), "a"));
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

/** Whether the rollback folder has its done file. True when the disk can't say, as {@link hasRestorePlan}. */
export function hasDoneFile(home: string, folder: string): boolean {
  try {
    return isThere(join(home, folder, DONE_FILE));
  } catch {
    return true;
  }
}

/** Whether the desktop went on beside the undo file or the done file. Throws when the disk can't say. */
export function isMarkedOpen(home: string, folder: string): boolean {
  return isThere(join(home, folder, MARK_FILE));
}

/** The plan of a restore that is done, and when it was written. Throws when it is damaged or can't be read. */
export function readDoneFile(home: string, folder: string, database: string): { plan: RestorePlan; since: Date } {
  const path = join(home, folder, DONE_FILE);
  return { plan: readPlan(path, database), since: lstatSync(path).mtime };
}

/** Every start finds the word about the files in `folder` from here on. Throws when the disk refuses it. */
export function leaveKeptWord(home: string, folder: string, ending: Ending): void {
  closeSync(openSync(join(home, folder, KEPT_FILES[ending]), "a"));
  syncFolder(join(home, folder));
}

/** How the restore ended that left files in `folder`, as long as nobody was told of them. Throws when the disk can't say. */
export function keptWordIn(home: string, folder: string): Ending | null {
  const isLeft = (ending: Ending): boolean => isThere(join(home, folder, KEPT_FILES[ending]));
  return isLeft("done") ? "done" : isLeft("failed") ? "failed" : null;
}

/** Somebody was told, or the files went back after all. Throws when the disk refuses it. */
export function removeKeptWord(home: string, folder: string): void {
  for (const file of Object.values(KEPT_FILES).map((name) => join(home, folder, name))) {
    if (isThere(file)) rmSync(file);
  }
}

/** After a restore that is done, an earlier one that failed counts no more, but its files are still where they are. */
export function endFailures(home: string): void {
  for (const folder of rollbackFolders(home)) {
    if (keptWordIn(home, folder) !== "failed") continue;
    renameSync(join(home, folder, KEPT_FILES.failed), join(home, folder, KEPT_FILES.done));
  }
}

/**
 * Delete the folder of a restore that had moved nothing yet, or that has nothing left to do or to undo. False when the
 * folder holds something. Without an undo file or a done file the mark says nothing. Beside a done file it stays. With no
 * file left that could go back, nobody has to hear of the folder.
 */
export function dropUnusedRollback(home: string, folder: string): boolean {
  if (hasDoneFile(home, folder)) return false;
  try {
    for (const file of [UNDO_FILE_PART, MARK_FILE]) rmSync(join(home, folder, file), { force: true });
    const words: string[] = Object.values(KEPT_FILES);
    if (readdirSync(join(home, folder)).every((name) => words.includes(name))) removeKeptWord(home, folder);
    rmdirSync(join(home, folder));
    return true;
  } catch {
    return false;
  }
}

/** Put the database `kept` back at `path`, over the restored one. Nothing happens when `kept` isn't there. */
export function putDatabaseBack(kept: string, path: string): void {
  if (!isThere(kept)) return;
  for (const suffix of SIDECARS) rmSync(path + suffix, { force: true });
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
 * Every start finds the notice from here on, until somebody was told. One that an earlier undo left gets the present
 * time, or that undo's line in the system log would count for this one too. A full disk may take no new file, and
 * something else of that name, a pipe say, is somebody's and stays closed. That doesn't end the undo: then only this
 * start has the notice.
 */
function leaveNotice(home: string): void {
  const path = join(home, NOTICE_FILE);
  const now = new Date();
  try {
    if (noticeLeftAt(home) === null) closeSync(openSync(path, "wx"));
    else lutimesSync(path, now, now);
  } catch {
    // This start tells it from memory.
  }
}

/** When a start left the notice that nobody was told about yet, else null. Only a plain file is one. */
export function noticeLeftAt(home: string): Date | null {
  try {
    const stat = lstatSync(join(home, NOTICE_FILE));
    return stat.isFile() ? stat.mtime : null;
  } catch {
    return null;
  }
}

/** The person was told. Throws when the disk refuses it. */
export function removeNotice(home: string): void {
  if (noticeLeftAt(home) !== null) rmSync(join(home, NOTICE_FILE), { force: true });
}

/** The folders in the home that hold old files, by name. */
export function rollbackFolders(home: string): string[] {
  if (!isThere(home)) return [];
  return readdirSync(home).filter((name) => name.startsWith(RESTORE_ROLLBACK_PREFIX));
}

function notUndone(folder: string, err: unknown): CutShortRestores {
  const reason = err instanceof Error ? err.message : String(err);
  return {
    undone: false,
    failure: `a restore did not finish, and putting the old files back failed: ${reason}. Those that are not back yet are in ${folder}, in the home folder. Start the system again to try once more.`,
  };
}

/**
 * Undo every restore that has its undo file still. Runs at a start, before the database opens.
 * `database` is the path where it lies, as the plan names it.
 * The newest one goes first: its old files are what the one before it had left in the home. So nothing moves while the
 * time of one can't be read.
 * The first step that fails ends it: the file stays, so the next start goes on from there.
 */
export function undoCutShortRestores(home: string, database: string): CutShortRestores {
  const left: { folder: string; since: bigint }[] = [];
  for (const folder of rollbackFolders(home).filter((name) => hasRestorePlan(home, name))) {
    try {
      left.push({ folder, since: lstatSync(join(home, folder, UNDO_FILE), { bigint: true }).mtimeNs });
    } catch (err) {
      return notUndone(folder, err);
    }
  }
  left.sort((a, b) => Number(b.since - a.since));
  let undone = false;
  for (const { folder, since } of left) {
    try {
      if (undoRestore(home, folder, since, database)) undone = true;
    } catch (err) {
      return notUndone(folder, err);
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
 * Move the database at `path` beside the old files with its log, before the old one takes its place. The log goes last,
 * and into the same folder also when a stop came between the two: that folder has none yet.
 */
function setDatabaseAside(rollback: string, path: string): void {
  const files = ["", ...LOGS].map((suffix) => path + suffix).filter(isThere);
  if (files.length === 0) return;
  const place = (number: number) => join(rollback, `newer-${number}-database`);
  let last = 1;
  while (isThere(place(last + 1))) last++;
  const isTaken = files.some((file) => isThere(join(place(last), basename(file))));
  const folder = place(isTaken ? last + 1 : last);
  mkdirSync(folder, { recursive: true });
  for (const file of files) renameSync(file, join(folder, basename(file)));
  syncFolder(folder);
  syncFolder(rollback);
}

/**
 * Whether the entry in the home that `stat` is about differs from the backup's one, `staged`. Its change time can't say so:
 * the entry got a new one when it moved into its place. A folder that the restore writes into is told by its number alone.
 */
function isAnother(stat: BigIntStats, staged: Identity, byNumber: boolean): boolean {
  const { number, size, time } = identityOf(stat);
  return number !== staged.number || (!byNumber && (size !== staged.size || time !== staged.time));
}

/**
 * Whether the backup's entry at `top` is another one now, or something below it changed after `since`, when the undo file
 * was written. Below the entry the change time says so, which nobody can set. The restore writes the database after that
 * file, so its files and the time of their folder say nothing.
 * True when the disk can't say. The names stay bytes, because not every one is text.
 */
function hasChanged(top: string, staged: Identity, since: bigint, database: string): boolean {
  const ignored = new Set(["", ...SIDECARS].map((suffix) => database + suffix));
  const left = [Buffer.from(top)];
  try {
    for (let path = left.pop(); path !== undefined; path = left.pop()) {
      const name = path.toString();
      if (ignored.has(name)) continue;
      const stat = lstatSync(path, { bigint: true });
      const holdsDatabase = name === dirname(database);
      if (name === top ? isAnother(stat, staged, holdsDatabase) : stat.ctimeNs > since && !holdsDatabase) {
        return true;
      }
      if (!stat.isDirectory()) continue;
      for (const inner of readdirSync(path, { encoding: "buffer" })) {
        left.push(Buffer.concat([path, Buffer.from("/"), inner]));
      }
    }
    return false;
  } catch {
    return true;
  }
}

/**
 * Whether the system's folder in the home is surely the backup's one, `staged`. The restore and the server write there
 * themselves, so its number has to tell. No start is without that folder, so the one that a restore replaced is there too,
 * at `parked`; without it, no restore put this one in.
 */
function isBackupsSystem(live: string, staged: Identity, parked: string): boolean {
  return isThere(parked) && !isAnother(lstatSync(live, { bigint: true }), staged, true);
}

/**
 * Undo in reverse, and look at the disk before each step, so an undo that was cut short goes on where it
 * stopped. A backup's entry goes to the staging folder, which the start then deletes. What may be the person's goes
 * beside the old files: everything when the desktop went on after the restore, else what changed since the undo file was
 * written, at `since`, and what lies in the place of an entry that is in the staging folder already. That can also be
 * the log of a start that stayed closed. So does an entry that the undo file says too little of to tell it from the
 * person's: an older version wrote nothing about the backup's one, and nor does a file that no restore wrote.
 *
 * True when the person has to be told. The notice is there before the first move, so that a stop after it loses nothing.
 * It comes also when nothing is left to move, because a stop may have come after the last move. Only when the desktop went
 * on, the restore has told how it ended, and an undo that moves nothing says nothing.
 */
function undoRestore(home: string, folder: string, since: bigint, database: string): boolean {
  const rollback = join(home, folder);
  const plan = readPlan(join(rollback, UNDO_FILE), database);
  const wentOn = isMarkedOpen(home, folder);
  const staging = join(home, plan.staging);
  mkdirSync(staging, { recursive: true });
  let tells = false;
  const tell = (): void => {
    if (!tells) leaveNotice(home);
    tells = true;
  };
  if (!wentOn) tell();
  const kept = join(rollback, OLD_DATABASE);
  if (plan.database !== null && isThere(kept)) {
    tell();
    if (wentOn) setDatabaseAside(rollback, plan.database);
    putDatabaseBack(kept, plan.database);
  }
  const takeAway = ({ name, staged }: PlannedEntry): void => {
    const live = join(home, name);
    const place = join(staging, name);
    const isBackups =
      !wentOn &&
      staged !== undefined &&
      !isThere(place) &&
      (name === SYSTEM_FOLDER
        ? isBackupsSystem(live, staged, join(rollback, name))
        : !hasChanged(live, staged, since, database));
    tell();
    renameSync(live, isBackups ? place : newerPlace(rollback, name));
  };
  for (const entry of [...plan.entries].reverse()) {
    const { name, existed } = entry;
    const live = join(home, name);
    const parked = join(rollback, name);
    if (isThere(parked)) {
      if (isThere(live)) takeAway(entry);
      tell();
      renameSync(parked, live);
    } else if (!existed && !isThere(join(staging, name)) && isThere(live)) {
      takeAway(entry);
    }
  }
  giveOldModes(home, folder, plan.entries);
  removeKeptWord(home, folder);
  removeRestorePlan(home, folder);
  dropUnusedRollback(home, folder);
  return tells;
}

const isPlainName = (value: unknown): value is string =>
  typeof value === "string" && value !== "" && value !== "." && value !== ".." && basename(value) === value;

const isMode = (value: unknown): value is number =>
  Number.isInteger(value) && (value as number) >= 0 && (value as number) <= ALL_MODES;

/** A path that starts in the home and leads nowhere else, by its text. */
const isPathInHome = (value: unknown): boolean => typeof value === "string" && value.split("/").every(isPlainName);

const isFolderModes = (value: unknown): boolean =>
  Array.isArray(value) &&
  value.every((pair) => Array.isArray(pair) && pair.length === 2 && isPathInHome(pair[0]) && isMode(pair[1]));

const isNumberInText = (value: unknown): boolean => typeof value === "string" && /^-?\d+$/.test(value);

const isIdentity = (value: unknown): boolean => {
  const { number, size, time } = (value ?? {}) as Partial<Identity>;
  return [number, size, time].every(isNumberInText);
};

/** An older version wrote no modes, nothing of the staged entries, and neither of the last two fields. */
const isLeftOutOr = (value: unknown, isRight: (value: unknown) => boolean): boolean =>
  value === undefined || isRight(value);

/** A plan names the machine's own database or none; with any other it is damaged. */
function readPlan(path: string, ownDatabase: string): RestorePlan {
  const plan = JSON.parse(readFileSync(path, "utf8")) as Partial<RestorePlan> | null;
  const { staging, entries, database, folderModes, createdAt } = plan ?? {};
  if (
    !isPlainName(staging) ||
    !staging.startsWith(RESTORE_STAGING_PREFIX) ||
    !Array.isArray(entries) ||
    !entries.every(
      (entry) =>
        isPlainName(entry?.name) &&
        typeof entry.existed === "boolean" &&
        isLeftOutOr(entry.mode, isMode) &&
        isLeftOutOr(entry.staged, isIdentity),
    ) ||
    !(database === null || database === ownDatabase) ||
    !isLeftOutOr(folderModes, isFolderModes) ||
    !isLeftOutOr(createdAt, (value) => typeof value === "string")
  ) {
    throw new Error(`${basename(path)} is damaged`);
  }
  return { staging, entries, database, folderModes, createdAt };
}
