import {
  BadRequestException,
  ConflictException,
  HttpException,
  Injectable,
  InternalServerErrorException,
  Logger,
  NotFoundException,
  OnApplicationBootstrap,
  OnModuleInit,
  PayloadTooLargeException,
} from "@nestjs/common";
import { execFile, spawn } from "child_process";
import { randomUUID } from "crypto";
import { promises as fs } from "fs";
import { tmpdir } from "os";
import { basename, dirname, isAbsolute, join, relative, resolve, sep } from "path";
import type { Readable } from "stream";
import { promisify } from "util";
import Database from "better-sqlite3";
import { DbService, LEDGER_VERSION } from "../../db/db.service";
import { dropForeignBuilds } from "../marketplace/installed-build";
import { homeRoot, KIND_DIRS, VENDOR_DIR } from "../app-data/app-data.paths";
import { DataMovesService } from "../app-data/data-moves.service";
import { giveMode, openFolder, removeUnpacked } from "../files/closed-folder";
import { FilesService } from "../files/files.service";
import { TRASH_DIR, TrashService } from "../files/trash.service";
import { ArchiveService, forTheLog, isDiskFull, onlyChangedMeanwhile } from "../archive/archive.service";
import { entryPath, readTarListing, refuseUnsafeEntries, type TarEntry } from "../archive/tar-listing";
import { LogService } from "../logs/log.service";
import { LocalIdentityService } from "../local-identity/local-identity.service";
import { childEnv } from "../../child-env";
import type { BackupInfo, BackupManifest, BackupNotice, RestoreEntry, RestorePreview } from "./dto/backup.dto";
import {
  DONE_FILES,
  dropUnusedRollback,
  endFailures,
  type Ending,
  giveOldModes,
  hasDoneFile,
  hasRestorePlan,
  isMarkedOpen,
  isWorkFolder,
  keptWordIn,
  leaveKeptWord,
  markOpenDesktop,
  markRestoreDone,
  noticeLeftAt,
  OLD_DATABASE,
  type PlannedEntry,
  planRestore,
  readDoneFile,
  removeDoneFile,
  removeKeptWord,
  removeNotice,
  removeRestorePlan,
  RESTORE_ROLLBACK_PREFIX,
  RESTORE_STAGING_PREFIX,
  type RestorePlan,
  rollbackFolders,
  UNDO_PREFIX,
  WORK_PREFIXES,
  writeRestorePlan,
} from "./restore-plan";
import { besideDatabase, SIDECAR_SUFFIXES } from "./system-places";

const execFileAsync = promisify(execFile);

const TAR_TIMEOUT_MS = Number(process.env.BACKUP_TAR_TIMEOUT_MS) || 120_000;
const TAR_LISTING_MAX_BYTES = Number(process.env.BACKUP_TAR_MAX_BUFFER) || 128 * 1024 * 1024;
const MAX_MEMBERS = Number(process.env.BACKUP_MAX_MEMBERS) || 200_000;
const RESTORE_TAR_TIMEOUT_MS = 10 * 60 * 1000;
const UPLOAD_TTL_MS = 30 * 60 * 1000;
const MAX_PENDING_UPLOADS = 3;
const MAX_MANIFEST_BYTES = 1024 * 1024;
/** GNU tar may write a line for each file that changed while it was read. */
const MAX_TAR_WORDS = 1024 * 1024;
/** What the disk may use for a file or a folder beyond its bytes. */
const BLOCK_BYTES = 4096;
const FREE_SPACE_MARGIN_BYTES = Number(process.env.BACKUP_FREE_MARGIN_BYTES) || 64 * 1024 * 1024;

const SYSTEM_REL = ".imbatranim";
const STAGING_REL = join(SYSTEM_REL, "backup-staging");
const MANIFEST_MEMBER = `${STAGING_REL}/manifest.json`;
const DB_SNAPSHOT_MEMBER = `${STAGING_REL}/db.sqlite`;

const UNDONE: BackupNotice = {
  title: "A restore was interrupted",
  body: "Your files are as they were before it.",
};

/** The name of the system log's line about it. */
const UNDONE_EVENT = "backup.restore-undone";

/** The name of its line about a restore that is done. */
const RESTORED_EVENT = "backup.restored";

/** The title of the notice about a restore that failed when nobody was there to read its answer. */
const FAILED_TITLE = "Restore failed";

/** More links than any system follows on one way. */
const MAX_LINKS = 100;

const whereKept = (folder: string) => `They are in ${folder}, in your home folder.`;

/** What a restore says that left files in `folder`, by how it ended. */
const KEPT: Record<Ending, (folder: string) => BackupNotice> = {
  done: (folder) => ({
    title: "Restore complete",
    body: `Some newer files could not go back. ${whereKept(folder)}`,
  }),
  failed: (folder) => ({
    title: FAILED_TITLE,
    body: `The restore failed, and some of your files could not go back. ${whereKept(folder)}`,
  }),
};

/** Something that waits for the next desktop. `folder` has the files that could not go back, when it is about those. */
interface Word {
  notice: BackupNotice;
  folder?: string;
  /** A desktop asked, and the answer with it has not left yet. */
  isLeaving?: boolean;
}

/**
 * Calls back once the answer to a request has left, with true, or was lost before that, with false. A word that waits on
 * the disk goes only then: a stop before it, and the next start still has the word.
 */
export type WhenAnswered = (then: (hasLeft: boolean) => void) => void;

/** For a caller that is no request. */
const AT_ONCE: WhenAnswered = (then) => then(true);

/** The answer of a restore that failed and left files in `folder`. */
class FilesKeptException extends InternalServerErrorException {
  constructor(readonly folder: string) {
    super(KEPT.failed(folder).body);
  }
}

/** The first path segment of a member name, or '' for the archive root itself. */
export function topLevelOf(member: string): string {
  return entryPath(member).split("/")[0];
}

/**
 * Decide whether a parsed manifest is an ImbatranimOS backup we can apply.
 *
 * Pure and exported so the refusal is testable without a filesystem. Restoring
 * an unrelated tarball over `$HOME` would be a spectacular footgun, so the check
 * is positive identification — a marker we wrote — rather than "it looks
 * plausible".
 */
export function validateManifest(value: unknown): BackupManifest {
  if (typeof value !== "object" || value === null) {
    throw new BadRequestException("That backup has an unreadable manifest");
  }
  const m = value as Record<string, unknown>;
  if (m.product !== "ImbatranimOS") {
    throw new BadRequestException("That file is not an ImbatranimOS backup. Its manifest names a different product");
  }
  if (m.manifestVersion !== 1) {
    throw new BadRequestException(
      `That backup was written by a newer version of ImbatranimOS (manifest v${String(
        m.manifestVersion,
      )}) and cannot be restored by this one`,
    );
  }
  const createdAt = typeof m.createdAt === "string" ? m.createdAt : "";
  if (createdAt === "" || Number.isNaN(Date.parse(createdAt))) {
    throw new BadRequestException("That backup has no usable creation date");
  }
  if (typeof m.database === "string" && m.database !== "" && m.database !== DB_SNAPSHOT_MEMBER) {
    throw new BadRequestException("That backup cannot be restored: it names another database than a backup holds");
  }
  return {
    product: "ImbatranimOS",
    manifestVersion: 1,
    createdAt,
    imageVersion: typeof m.imageVersion === "string" ? m.imageVersion : "unknown",
    home: typeof m.home === "string" ? m.home : "",
    database: DB_SNAPSHOT_MEMBER,
    excluded: Array.isArray(m.excluded) ? m.excluded.filter((e): e is string => typeof e === "string") : [],
  };
}

/** `a/b/c` as `a`, `a/b` and `a/b/c`. */
function stepsDownTo(rel: string): string[] {
  const parts = rel.split("/");
  return parts.map((_, i) => parts.slice(0, i + 1).join("/"));
}

export interface RestoreResult {
  restored: string[];
  createdAt: string;
  totalBytes: number;
  keptIn?: string;
}

/**
 * What became of a restore. `message` is what its answer said, or would have. With `retry` the upload is still there,
 * and the same id can be restored again.
 */
export type RestoreState =
  { state: "running" } | { state: "done"; result: RestoreResult } | { state: "failed"; message: string; retry?: true };

/**
 * Whether the backup is the reason why a restore failed, so that another try would fail too. For the error as it came:
 * a full disk gets one of these classes only for the answer.
 */
function isTheBackupsOwn(err: unknown): boolean {
  return err instanceof BadRequestException || err instanceof PayloadTooLargeException;
}

type UndoStep = () => Promise<void> | void;

interface PendingUpload {
  tarballPath: string;
  manifest: BackupManifest;
  totalBytes: number;
  neededBytes: number;
  at: number;
}

/** `abs` as a path in the home. Null when it is the home itself or lies elsewhere. */
function pathInHome(home: string, abs: string): string | null {
  const rel = relative(home, abs);
  return rel === "" || rel === ".." || rel.startsWith(`..${sep}`) || isAbsolute(rel) ? null : rel;
}

/** Whether `path` is `place` or lies below it. */
function isAt(place: string, path: string): boolean {
  return path === place || path.startsWith(`${place}/`);
}

/** `path` for `--exclude`, whose `*`, `?`, `[` and backslash both tars read as a pattern. */
function asPattern(path: string): string {
  return `./${path.replace(/[\\*?[\]]/g, "\\$&")}`;
}

/**
 * Back up and restore the home volume from inside the OS.
 *
 * The only backup path the product used to offer was a host `docker run` in the
 * README — impossible for anyone who reaches the OS only through a browser and has no host shell, and for
 * anyone handed a running instance without docker access. This makes it a
 * feature of the OS instead.
 *
 * **Nothing about the download touches disk.** The tarball is streamed straight
 * out of `tar` to the HTTP response: writing it into the tree being archived is
 * both a recursion trap and a disk-space trap on a volume that may already be
 * near full.
 */
@Injectable()
export class BackupService implements OnApplicationBootstrap, OnModuleInit {
  private readonly logger = new Logger(BackupService.name);
  /**
   * One backup or restore at a time. Backups share a fixed staging path inside the home, and
   * a restore moves the home's folders away under whoever reads them.
   */
  private running: "backup" | "restore" | null = null;
  private readonly pending = new Map<string, PendingUpload>();
  /** What desktops still have to tell, one after the other. None takes the place of another, because each has its folder. */
  private words: Word[] = [];
  /** The last restore, by its upload and the page's number for the try, until the next one or the end of the process. */
  private last: { id: string; attempt: number | undefined; state: RestoreState } | null = null;

  constructor(
    private readonly files: FilesService,
    private readonly archive: ArchiveService,
    private readonly db: DbService,
    private readonly logs: LogService,
    private readonly localIdentity: LocalIdentityService,
    private readonly moves: DataMovesService,
    private readonly trash: TrashService,
  ) {}

  /**
   * Finish every restore that was done when a stop came. {@link DbService} has undone the others by now and opened the
   * database, because the global modules start first. The data moves come after this: they write an app's file when there
   * is none, and a newer one among the old files would then have no place.
   *
   * While the database is closed or an undo has steps left, the old files may still be needed, so a later start does it.
   */
  async onModuleInit(): Promise<void> {
    if (this.db.migrationFailure !== null || !this.db.db?.open) return;
    const home = await this.homeRoot();
    const folders = rollbackFolders(home);
    if (folders.some((folder) => hasRestorePlan(home, folder))) return;
    for (const folder of folders.filter((name) => hasDoneFile(home, name))) {
      try {
        // Such a restore came after every undo but one of this very start.
        if (!isMarkedOpen(home, folder)) this.forgetEarlierEnds(home, { undone: !this.db.restoreUndone });
        await this.finishLeftRestore(home, folder);
      } catch (err) {
        this.logger.error(`Could not finish the restore in ${folder}: ${String(err)}`);
        this.markOpen(home, folder);
      }
    }
  }

  /** With the mark the person has worked since: what they deleted must not come back, so only the done file goes. */
  private async finishLeftRestore(home: string, folder: string): Promise<void> {
    if (isMarkedOpen(home, folder)) {
      removeDoneFile(home, folder);
      return;
    }
    const { plan, since } = readDoneFile(home, folder, resolve(this.db.path()));
    await this.dropLoneRecords(home, since);
    const complete = await this.putBackNewer(home, join(home, folder), plan.entries);
    await this.finishRestore(home, folder, plan, complete, await this.isLogged(RESTORED_EVENT, since));
    if (!complete && (await this.exists(join(home, folder)))) this.tellKept(folder, "done");
  }

  /**
   * A restore is done. From here on "your files are as they were before it" is not true of an earlier one that was undone,
   * and one that failed is not the last. The folder that such a one left files in stays to be told.
   */
  private forgetEarlierEnds(home: string, { undone }: { undone: boolean }): void {
    if (undone) this.words = this.words.filter(({ notice }) => notice !== UNDONE);
    for (const word of this.words) if (word.folder !== undefined) word.notice = KEPT.done(word.folder);
    if (undone) this.tryTo("delete the file of the notice about an earlier restore", () => removeNotice(home));
    this.tryTo("end the word about an earlier restore that failed", () => endFailures(home));
  }

  /** A step that only what desktops are told depends on. Failing to is logged. */
  private tryTo(what: string, step: () => void): void {
    try {
      step();
    } catch (err) {
      this.logger.warn(`Could not ${what}: ${String(err)}`);
    }
  }

  /**
   * Clear up after a restore that a stop cut short, once {@link DbService} has undone it. The
   * staged copy holds only what the archive does. It stays while an undo has steps left, which
   * read it. The files a restore had moved aside may be the only copy, so they stay.
   *
   * The notice about the undo comes from this start or from an earlier one that nobody asked, and waits while an undo
   * has steps left. The system log has it from the start that did the undo, or from the next one when that one stopped
   * before its line. The word about files that could not go back waits in the same way, in their folder.
   */
  async onApplicationBootstrap(): Promise<void> {
    const home = await this.homeRoot();
    const names = await fs.readdir(home).catch(() => [] as string[]);
    const undoLeft = names.some((name) => name.startsWith(RESTORE_ROLLBACK_PREFIX) && hasRestorePlan(home, name));
    const leftAt = undoLeft ? null : noticeLeftAt(homeRoot());
    if (this.db.restoreUndone || leftAt !== null) this.words.push({ notice: UNDONE });
    if (this.db.restoreUndone || (leftAt !== null && !(await this.isLogged(UNDONE_EVENT, leftAt)))) {
      const words = `${UNDONE.title}. ${UNDONE.body}`;
      this.logger.warn(words);
      this.logs.record("warn", UNDONE_EVENT, words);
    }
    if (undoLeft) return;
    for (const name of names) {
      if (name.startsWith(RESTORE_STAGING_PREFIX)) await this.discard(join(home, name));
      if (name.startsWith(RESTORE_ROLLBACK_PREFIX) && !dropUnusedRollback(home, name)) {
        this.reportKept(name, `An earlier restore left files behind. ${whereKept(name)}`);
        this.tryTo(`see whether somebody was told about ${name}`, () => {
          const ending = keptWordIn(home, name);
          if (ending !== null) this.tellKept(name, ending);
        });
      }
    }
  }

  /** Whether the system log has a line `name` since then. False when it can't say: two lines are better than none. */
  private async isLogged(name: string, since: Date): Promise<boolean> {
    try {
      const { entries } = await this.logs.tail({ q: name });
      return entries.some(
        ({ event, source, t }) => event === name && source === "server" && Date.parse(t) >= since.getTime(),
      );
    } catch {
      return false;
    }
  }

  /**
   * What a desktop has to tell the person, once: the first one that asks gets it, after this start or a
   * later one. When its answer is lost, the next one that asks gets it. When its file can't go, the next start has it
   * once more. It asks again while {@link hasNotice}.
   */
  claimNotice(whenAnswered: WhenAnswered = AT_ONCE): BackupNotice | null {
    const word = this.words.find(({ isLeaving }) => !isLeaving);
    if (word === undefined) return null;
    word.isLeaving = true;
    whenAnswered((hasLeft) => {
      word.isLeaving = false;
      if (hasLeft) this.endWord(word);
    });
    return word.notice;
  }

  /** Somebody was told. */
  private endWord(word: Word): void {
    this.words = this.words.filter((other) => other !== word);
    if (word.folder !== undefined) this.forgetKeptWord(homeRoot(), word.folder);
    if (word.notice === UNDONE) {
      this.tryTo("delete the file of the notice about the restore", () => removeNotice(homeRoot()));
    }
  }

  /** Whether something is left to tell after {@link claimNotice}. */
  hasNotice(): boolean {
    return this.words.some(({ isLeaving }) => !isLeaving);
  }

  /**
   * The next desktop tells why a restore failed, or which folder has the files that could not go back. For a
   * restore whose request was gone when it ended: its page may be signed out by then, so it can't ask. A page
   * that was signed out has said "Restore complete", also when a later step failed and the restore undid itself.
   */
  private tellNextDesktop(state: RestoreState, folder: string | undefined): void {
    if (folder !== undefined) this.tellKept(folder, state.state === "failed" ? "failed" : "done");
    else if (state.state === "failed") this.words.push({ notice: { title: FAILED_TITLE, body: state.message } });
  }

  /** The next desktop tells which folder has the files that could not go back. */
  private tellKept(folder: string, ending: Ending): void {
    if (this.words.some((word) => word.folder === folder)) return;
    this.words.push({ notice: KEPT[ending](folder), folder });
  }

  /** {@link leaveKeptWord}. When the disk refuses it, only this process can tell. */
  private keepKeptWord(home: string, folder: string, ending: Ending): void {
    this.tryTo(`note in ${folder} that somebody has to be told`, () => leaveKeptWord(home, folder, ending));
  }

  /** {@link removeKeptWord}. When the disk refuses it, the next start tells it once more. */
  private forgetKeptWord(home: string, folder: string): void {
    this.tryTo(`delete the word about ${folder}`, () => removeKeptWord(home, folder));
  }

  /** What became of that try to restore the upload `id`. Null when it isn't the last one of this process. */
  restoreState(id: string, attempt?: number): RestoreState | null {
    return this.last?.id === id && this.last.attempt === attempt ? this.last.state : null;
  }

  /** Whether the upload `id` is there to be restored, for the first time or once more. */
  hasUpload(id: string): boolean {
    return this.pending.has(id);
  }

  private begin(work: "backup" | "restore"): void {
    if (this.running) throw new ConflictException(`A ${this.running} is already running`);
    this.running = work;
  }

  private async homeRoot(): Promise<string> {
    const { rootDir } = await this.files.resolveSafe("home", "");
    return rootDir;
  }

  /** The live database's files as paths in the home. None when it is kept elsewhere. */
  private databaseFiles(home: string): string[] {
    const dbRel = pathInHome(home, this.db.path());
    if (dbRel === null) return [];
    return ["", ...SIDECAR_SUFFIXES].map((suffix) => `${dbRel}${suffix}`);
  }

  /**
   * The `--exclude` patterns for a backup, every one anchored with `./`: what {@link leftOut}
   * names, and where that lies when a link in the home leads there.
   *
   * The anchoring is load-bearing and was verified rather than assumed. Both
   * tars match an exclude pattern against the member name at any `/` boundary,
   * so a bare `.imbatranim/db.sqlite` would also drop a user's own
   * `Documents/.imbatranim/db.sqlite` — silently. Because member names keep
   * their `./` prefix, only the archive root starts with `./`, so a `./`-prefixed
   * pattern can match nothing but the intended path. Measured on GNU tar 1.35 and
   * read out of busybox's `archival/tar.c` (`exclude_file`) plus
   * `libbb`'s `strip_unsafe_prefix` for the Alpine side.
   */
  private async excludePatterns(): Promise<string[]> {
    const home = await this.homeRoot();
    const places = this.leftOut(home);
    const behindLinks = await Promise.all(places.map((place) => this.realPlace(home, place)));
    const all = new Set([...places, ...behindLinks.filter((place) => place !== null)]);
    return [...[...all].map(asPattern), ...WORK_PREFIXES.map((prefix) => `${asPattern(prefix)}*`)];
  }

  /**
   * Where `rel` lies in the home, with the links on the way to it followed. A link at `rel` itself
   * is not: it is what the place holds. Null when the way is missing or leaves the home.
   */
  private async realPlace(home: string, rel: string): Promise<string | null> {
    try {
      const folder = await fs.realpath(dirname(join(home, rel)));
      return pathInHome(await fs.realpath(home), join(folder, basename(rel)));
    } catch {
      return null;
    }
  }

  private async freeBytes(): Promise<number> {
    const stats = await fs.statfs(await this.homeRoot());
    return stats.bavail * stats.bsize;
  }

  /** What the UI shows before the user commits to a download. */
  async info(): Promise<BackupInfo> {
    const [size, free, excluded] = await Promise.all([
      this.files.dirSize("home", ""),
      this.freeBytes(),
      this.excludePatterns(),
    ]);
    let databaseBytes: number;
    try {
      databaseBytes = (await fs.stat(this.db.path())).size;
    } catch {
      databaseBytes = 0;
    }
    return {
      homeBytes: size.bytes,
      homeBytesTruncated: size.truncated,
      databaseBytes,
      freeBytes: free,
      excluded,
      suggestedFilename: this.filename(),
    };
  }

  private filename(): string {
    const stamp = new Date().toISOString().slice(0, 10);
    return `imbatranim-home-${stamp}.tar.gz`;
  }

  /**
   * Start a backup and hand back its bytes as a stream.
   *
   * The caller pipes `stream` at the response and awaits `done`. If `done`
   * rejects **after** bytes have gone out there is no way to change the status
   * code, so the caller destroys the socket: the client then sees a truncated
   * gzip stream, which fails its own CRC. A half-written backup can therefore
   * never masquerade as a complete one.
   */
  async openBackupStream(): Promise<{
    filename: string;
    stream: Readable;
    done: Promise<void>;
    dispose: () => Promise<void>;
  }> {
    this.begin("backup");
    let stagingAbs = "";
    let disposed = false;

    const dispose = async (): Promise<void> => {
      if (disposed) return;
      disposed = true;
      try {
        if (stagingAbs !== "") await fs.rm(stagingAbs, { recursive: true, force: true });
      } finally {
        this.running = null;
      }
    };

    try {
      const home = await this.homeRoot();
      stagingAbs = join(home, STAGING_REL);
      // The snapshot and the manifest have to live inside the directory tar is
      // told to change into, because only ONE `-C` is honoured: busybox parses
      // `-C` as a single-valued option and calls `xchdir` once, after option
      // parsing (archival/tar.c). GNU tar's "several -C interleaved with paths"
      // idiom would silently produce a different archive on Alpine.
      await fs.rm(stagingAbs, { recursive: true, force: true });
      await fs.mkdir(stagingAbs, { recursive: true });
      this.db.snapshotTo(join(stagingAbs, "db.sqlite"));

      const excluded = await this.excludePatterns();
      const manifest: BackupManifest = {
        product: "ImbatranimOS",
        manifestVersion: 1,
        createdAt: new Date().toISOString(),
        imageVersion: process.env.IMAGE_VERSION ?? "unknown",
        home,
        database: DB_SNAPSHOT_MEMBER,
        excluded,
      };
      await fs.writeFile(join(stagingAbs, "manifest.json"), JSON.stringify(manifest, null, 2), "utf8");

      this.logs.audit("backup.taken", "A backup was downloaded", {
        excluded: excluded.length,
      });
      await this.logs.flush();

      const args = ["-czf", "-", "-C", home, ...excluded.map((p) => `--exclude=${p}`), "."];
      const child = spawn("tar", args, {
        stdio: ["ignore", "pipe", "pipe"],
        env: { ...childEnv(), LC_ALL: "C" },
      });
      if (!child.stdout || !child.stderr) {
        child.kill("SIGKILL");
        throw new InternalServerErrorException("Could not start the backup");
      }
      const stdout = child.stdout;
      let stderr = "";
      child.stderr.setEncoding("utf8");
      child.stderr.on("data", (chunk: string) => {
        if (stderr.length < MAX_TAR_WORDS) stderr += chunk;
      });

      const done = new Promise<void>((resolve, reject) => {
        child.on("error", reject);
        child.on("close", (code) => {
          if (code === 0 || onlyChangedMeanwhile(code, stderr)) resolve();
          else
            reject(
              new InternalServerErrorException(
                `Backup failed (tar exited ${String(code)}): ${stderr.trim().slice(0, 300)}`,
              ),
            );
        });
      });

      return {
        filename: this.filename(),
        stream: stdout,
        done,
        dispose: async () => {
          if (child.exitCode === null) child.kill("SIGKILL");
          await dispose();
        },
      };
    } catch (err) {
      await dispose();
      throw err;
    }
  }

  /**
   * Read an uploaded archive and report what restoring it would do, applying
   * nothing.
   *
   * Refusal happens here, before a single byte is extracted: an archive without
   * our manifest is not a backup, and this is the last point at which the user
   * can be told so cheaply.
   */
  async inspect(tarballPath: string): Promise<RestorePreview> {
    this.sweepUploads();
    try {
      const home = await this.homeRoot();
      const listing = await this.listTarball(tarballPath);
      const manifest = await this.readManifest(tarballPath, listing.members);
      if (!listing.members.some((m) => entryPath(m.name) === DB_SNAPSHOT_MEMBER)) {
        throw new BadRequestException("That backup carries no database snapshot and cannot be restored");
      }
      this.refuseUnlessListedReal(listing.members, DB_SNAPSHOT_MEMBER);
      this.refuseListedPlaces(listing.members, home);

      const seen = new Map<string, RestoreEntry>();
      for (const member of listing.members) {
        const top = topLevelOf(member.name);
        if (top === "" || seen.has(top)) continue;
        const isDir = member.kind === "folder" || entryPath(member.name).includes("/");
        seen.set(top, {
          name: top,
          directory: isDir,
          replacesExisting: await this.exists(join(home, top)),
        });
      }

      const free = await this.freeBytes();
      const id = randomUUID();
      this.pending.set(id, {
        tarballPath,
        manifest,
        totalBytes: listing.totalBytes,
        neededBytes: listing.neededBytes,
        at: Date.now(),
      });
      this.capUploads();

      return {
        id,
        manifest,
        entries: [...seen.values()].sort((a, b) => a.name.localeCompare(b.name)),
        fileCount: listing.members.filter((m) => m.kind !== "folder").length,
        totalBytes: listing.totalBytes,
        neededBytes: listing.neededBytes,
        freeBytes: free,
        fits: listing.neededBytes + FREE_SPACE_MARGIN_BYTES <= free,
      };
    } catch (err) {
      await fs.rm(tarballPath, { force: true });
      throw err;
    }
  }

  /**
   * Apply a previously inspected backup.
   *
   * The sequence is stage → verify → write out → swap, and the swap is per top-level entry so
   * that each individual step is an atomic same-filesystem rename with a recorded
   * inverse. A failure part-way therefore rolls back to the tree the user started
   * with, rather than leaving a home directory that is half one backup and half
   * another.
   *
   * The old tree is deleted only once nothing in it is needed: everything the
   * backup doesn't hold went back to its place, or every step of the undo
   * worked. Otherwise it stays, and `keptIn` or the error names its folder.
   *
   * The upload is there for another try when the home is as it was and the backup isn't the reason
   * ({@link hasUpload}). Otherwise its file is deleted.
   *
   * `isCut` says whether the request is gone, so that nobody gets the answer. `whenAnswered` says so of one that was
   * still there when the restore ended.
   */
  async apply(
    id: string,
    attempt?: number,
    isCut: () => boolean = () => false,
    whenAnswered: WhenAnswered = AT_ONCE,
  ): Promise<RestoreResult> {
    this.begin("restore");
    // The same request sent again finds no upload. It starts nothing, so it says nothing about the last restore.
    const starts = this.pending.has(id);
    // The next desktop would take an older failure for the end of this one. One that left files behind still names them.
    if (starts) {
      this.words = this.words.filter(({ notice, folder }) => notice.title !== FAILED_TITLE || folder !== undefined);
    }
    const remember = (state: RestoreState) => {
      if (starts) this.last = { id, attempt, state };
    };
    const end = (state: RestoreState, folder: string | undefined) => {
      remember(state);
      if (!starts) return;
      const answered = (hasLeft: boolean) => {
        if (!hasLeft) this.tellNextDesktop(state, folder);
        else if (folder !== undefined) this.forgetKeptWord(homeRoot(), folder);
      };
      if (isCut()) answered(false);
      else whenAnswered(answered);
    };
    remember({ state: "running" });
    try {
      const result = await this.applyUpload(id);
      end({ state: "done", result }, result.keptIn);
      return result;
    } catch (err) {
      const message = err instanceof HttpException ? err.message : "Internal server error";
      const folder = err instanceof FilesKeptException ? err.folder : undefined;
      end({ state: "failed", message, ...(this.hasUpload(id) ? { retry: true } : {}) }, folder);
      throw err;
    } finally {
      this.running = null;
    }
  }

  private async applyUpload(id: string): Promise<RestoreResult> {
    const home = await this.homeRoot();
    const free = await this.freeBytes();
    const upload = this.pending.get(id);
    if (!upload) {
      throw new NotFoundException("That upload has expired. Choose the backup file again");
    }
    // Off the list while its file is read, or another upload could push it out.
    this.pending.delete(id);

    if (upload.neededBytes + FREE_SPACE_MARGIN_BYTES > free) {
      this.keepUpload(id, upload);
      throw new PayloadTooLargeException(
        `This backup needs ${upload.neededBytes} bytes but only ${free} are free. ` + "Free some space and try again.",
      );
    }

    const token = randomUUID();
    const stagingVirtual = `${RESTORE_STAGING_PREFIX}${token}`;
    const rollbackName = `${RESTORE_ROLLBACK_PREFIX}${token}`;
    const rollbackAbs = join(home, rollbackName);
    let stagingAbs = "";
    let oldTreeNeeded = false;
    let planned = false;
    let homeAsBefore = true;
    let tryAgain = false;

    try {
      const staged = await this.archive.stageTarExtraction({
        root: "home",
        destVirtual: "",
        tmpVirtual: stagingVirtual,
        archiveAbs: upload.tarballPath,
        flavour: "targz",
        maxTotalBytes: Math.max(free - FREE_SPACE_MARGIN_BYTES - (upload.neededBytes - upload.totalBytes), 1),
        maxEntries: MAX_MEMBERS,
        timeoutMs: RESTORE_TAR_TIMEOUT_MS,
        keepLinks: true,
        openFolders: true,
        keepModes: true,
      });
      stagingAbs = staged.stagingAbs;

      // A database right in the home is no entry: the snapshot takes its place.
      const [live] = this.databaseFiles(home);
      const names = (await fs.readdir(stagingAbs)).filter((n) => n !== "." && n !== live);
      if (names.length === 0) {
        throw new BadRequestException("That backup contains nothing to restore");
      }

      await this.refuseStagedPlaces(stagingAbs, home);
      this.validateSnapshot(join(stagingAbs, DB_SNAPSHOT_MEMBER));
      await this.writeOut(stagingAbs);

      await fs.mkdir(rollbackAbs, { recursive: true });
      const plan: RestorePlan = {
        ...planRestore(home, stagingVirtual, names, this.databaseBeside(home, names)),
        folderModes: [...staged.folderModes],
        createdAt: upload.manifest.createdAt,
      };
      const undo: UndoStep[] = [];
      let swapped = false;
      oldTreeNeeded = true;
      planned = true;
      homeAsBefore = false;
      try {
        await writeRestorePlan(home, rollbackName, plan);
        await this.swapIn(home, stagingAbs, rollbackAbs, plan.entries, undo);
        swapped = true;
        await this.installDatabase(home, plan.database === null ? undefined : join(rollbackAbs, OLD_DATABASE), undo);
        markRestoreDone(home, rollbackName);
        planned = false;
      } catch (err) {
        oldTreeNeeded = !(await this.runUndo(undo));
        this.closeOldFolders(home, rollbackName, plan.entries);
        if (oldTreeNeeded) this.keepKeptWord(home, rollbackName, "failed");
        planned = !this.forgetPlan(home, rollbackName);
        homeAsBefore = !oldTreeNeeded && !planned;
        if (swapped) {
          try {
            this.db.reopen();
          } catch (reopenErr) {
            this.logger.error(`Restore rollback could not reopen the database: ${String(reopenErr)}`);
          }
        }
        if (planned && this.db.migrationFailure === null) this.markOpen(home, rollbackName);
        throw err;
      }

      this.forgetEarlierEnds(home, { undone: true });
      oldTreeNeeded = !(await this.putBackNewer(home, rollbackAbs, plan.entries));
      await this.finishRestore(home, rollbackName, plan, !oldTreeNeeded);

      try {
        await this.moves.run();
      } catch (err) {
        this.logger.warn(`The data moves failed after the restore and run again at the next start: ${String(err)}`);
      }

      return {
        restored: names,
        createdAt: upload.manifest.createdAt,
        totalBytes: upload.totalBytes,
        ...(oldTreeNeeded ? { keptIn: rollbackName } : {}),
      };
    } catch (err) {
      tryAgain = homeAsBefore && !isTheBackupsOwn(err);
      if (!oldTreeNeeded) throw this.translateDiskFull(err);
      this.logger.error(`The restore failed: ${String(err)}`);
      const answer = new FilesKeptException(rollbackName);
      this.reportKept(rollbackName, answer.message);
      throw answer;
    } finally {
      if (tryAgain) this.keepUpload(id, upload);
      else await fs.rm(upload.tarballPath, { force: true });
      if (!planned) {
        if (stagingAbs !== "") await this.discard(stagingAbs);
        if (!oldTreeNeeded && !hasDoneFile(home, rollbackName)) await this.discard(rollbackAbs);
      }
    }
  }

  /**
   * The end of a restore that is done, once the newer files are back; `complete` says that all of them are. A start does
   * the same when the restore was stopped, and each step looks at the disk, so it can be done twice. The old files go
   * before the done file, so that a stop between the two leaves nothing behind. And the word about those that could not go
   * back is there before the done file goes, because no later start would find out.
   */
  private async finishRestore(
    home: string,
    folder: string,
    { entries, folderModes = [], createdAt }: RestorePlan,
    complete: boolean,
    isLogged = false,
  ): Promise<void> {
    if (complete) this.forgetKeptWord(home, folder);
    else this.keepKeptWord(home, folder, "done");
    try {
      // Newer files went into these folders too. The deepest goes first, because a closed folder may keep its owner out.
      for (const [path, mode] of [...folderModes].sort(([a], [b]) => b.length - a.length)) {
        await this.closeFolder(join(home, path), mode);
      }
      if (!isLogged) {
        this.logs.record("warn", RESTORED_EVENT, "The home directory was restored from a backup", {
          from: createdAt,
          entries: entries.length,
        });
      }
      if (!complete) {
        this.reportKept(folder, `The restore is done, but some newer files could not go back. ${whereKept(folder)}`);
      }
      await this.logs.flush();
      if (complete) await this.discardOldFiles(join(home, folder));
    } finally {
      this.forgetDone(home, folder);
    }
  }

  /** Delete the old files. What says that the restore is done stays until they are gone. */
  private async discardOldFiles(rollbackAbs: string): Promise<void> {
    for (const name of await fs.readdir(rollbackAbs)) {
      if (!DONE_FILES.includes(name)) await this.discard(join(rollbackAbs, name));
    }
  }

  /** A done file that can't go gets the mark, so that no start brings back what the person deletes from here on. */
  private forgetDone(home: string, folder: string): void {
    try {
      removeDoneFile(home, folder);
      dropUnusedRollback(home, folder);
    } catch (err) {
      this.logger.error(`Could not delete the done file in ${folder}: ${String(err)}`);
      this.markOpen(home, folder);
    }
  }

  /**
   * The Trash writes a file's record first and moves the file after it. A stop between the two leaves a record without a
   * file, and the next try would take another name. Those written since the restore began are its own.
   */
  private async dropLoneRecords(home: string, since: Date): Promise<void> {
    const trash = join(home, TRASH_DIR);
    for (const record of await fs.readdir(join(trash, "info")).catch(() => [] as string[])) {
      if (!record.endsWith(".trashinfo")) continue;
      if (await this.exists(join(trash, "files", basename(record, ".trashinfo")))) continue;
      const path = join(trash, "info", record);
      try {
        if ((await fs.lstat(path)).mtime >= since) await fs.rm(path);
      } catch (err) {
        this.logger.warn(`Could not delete ${path}: ${String(err)}`);
      }
    }
  }

  /**
   * Have what `tar` wrote on the disk before the first move, because the steps after it sync folders alone.
   * One call for the whole file system: a sync for each file takes minutes in a home of 200,000 files.
   */
  private async writeOut(stagingAbs: string): Promise<void> {
    await execFileAsync("sync", ["-f", stagingAbs], { timeout: RESTORE_TAR_TIMEOUT_MS, env: childEnv() });
  }

  /** Where the database lies when none of `names` brings its folder along, else null. */
  private databaseBeside(home: string, names: string[]): string | null {
    const [live] = this.databaseFiles(home);
    return live !== undefined && names.includes(topLevelOf(live)) ? null : resolve(this.db.path());
  }

  /** {@link giveOldModes} for a restore that undid itself. Failing to is logged: the files are where they belong. */
  private closeOldFolders(home: string, rollbackName: string, entries: PlannedEntry[]): void {
    for (const entry of entries) {
      try {
        giveOldModes(home, rollbackName, [entry]);
      } catch (err) {
        this.logger.warn(`Could not give ${join(home, entry.name)} its mode: ${String(err)}`);
      }
    }
  }

  /**
   * The restore undid what it could, and the desktop goes on: a start must not undo over what the
   * person makes from here on. False when the plan could not go. Then the staged copy has to stay,
   * because it tells a start what is already back, and {@link markOpen} says that the person worked on.
   */
  private forgetPlan(home: string, rollbackName: string): boolean {
    try {
      removeRestorePlan(home, rollbackName);
      return true;
    } catch (err) {
      this.logger.error(`Could not delete the undo file in ${rollbackName}: ${String(err)}`);
      return false;
    }
  }

  /** {@link markOpenDesktop}. Failing to is logged: a start then goes by the times on the disk. */
  private markOpen(home: string, rollbackName: string): void {
    try {
      markOpenDesktop(home, rollbackName);
    } catch (err) {
      this.logger.error(`Could not mark ${rollbackName} for the next start: ${String(err)}`);
    }
  }

  private reportKept(folder: string, message: string): void {
    this.logger.warn(message);
    this.logs.record("warn", "backup.old-files-kept", message, { folder });
  }

  /** Give a folder its mode, once everything lies in it. Failing to is logged: the files are where they belong. */
  private async closeFolder(abs: string, mode: number): Promise<void> {
    try {
      await giveMode(abs, mode);
    } catch (err) {
      this.logger.warn(`Could not give ${abs} its mode: ${String(err)}`);
    }
  }

  /** Delete a folder a restore made. Failing to is logged, never the restore's answer. */
  private async discard(abs: string): Promise<void> {
    try {
      await removeUnpacked(abs);
    } catch (err) {
      this.logger.warn(`Could not delete ${basename(abs)}: ${String(err)}`);
    }
  }

  /**
   * Move each staged top-level entry into place, pushing the inverse of every
   * rename onto `undo` as it happens, so a failure part-way can be undone too.
   * An old folder that is read-only is opened first and stays so: the undo closes
   * it by the plan.
   *
   * Only the names the backup declares are touched. A file the user created
   * *after* the backup and that the backup knows nothing about is left alone —
   * making the home directory exactly match the archive would mean deleting it,
   * which is a bigger blast radius than the word "restore" implies and is not
   * what the confirmation asked about.
   */
  private async swapIn(
    home: string,
    stagingAbs: string,
    rollbackAbs: string,
    entries: PlannedEntry[],
    undo: UndoStep[],
  ): Promise<void> {
    for (const { name, mode } of entries) {
      const live = join(home, name);
      if (await this.exists(live)) {
        const parked = join(rollbackAbs, name);
        if (mode !== undefined) await openFolder(live);
        await fs.rename(live, parked);
        undo.push(() => fs.rename(parked, live));
      }
      const staged = join(stagingAbs, name);
      await fs.rename(staged, live);
      undo.push(() => fs.rename(live, staged));
    }
  }

  /**
   * Put back what only the old tree has: what was made since the backup, and what
   * a backup leaves out (the Trash, the browser's key, the installed apps' builds).
   * True when nothing in the old tree is needed any more.
   *
   * Never put back: the old database's files, which would damage the restored one,
   * whether they lie in their folder or beside the old tree, an old backup staging
   * folder, whose place the backup's own took, and what the restore keeps there for itself.
   *
   * A folder where the backup has a file, or a file where it has a folder, was
   * made since, and has no place left: it goes to the Trash. That waits for the
   * end, when the old Trash is back. One that the swap had to open gets its mode
   * there.
   */
  private async putBackNewer(home: string, rollbackAbs: string, entries: PlannedEntry[]): Promise<boolean> {
    const opened = new Map(entries.map(({ name, mode }) => [name, mode]));
    const replaced = new Set([...this.databaseFiles(home), STAGING_REL]);
    const displaced: string[] = [];
    let complete = true;
    const attempt = async (rel: string, step: () => Promise<void>): Promise<void> => {
      try {
        await step();
      } catch (err) {
        complete = false;
        this.logger.error(`Could not put ${rel || "the old files"} back after the restore: ${String(err)}`);
      }
    };
    const walk = async (dir: string): Promise<void> => {
      const restored = new Map(
        (await fs.readdir(join(home, dir), { withFileTypes: true })).map((entry) => [entry.name, entry.isDirectory()]),
      );
      for (const old of await fs.readdir(join(rollbackAbs, dir), { withFileTypes: true })) {
        const rel = join(dir, old.name);
        if (replaced.has(rel) || rel.startsWith(UNDO_PREFIX)) continue;
        const restoredIsFolder = restored.get(old.name);
        if (restoredIsFolder === undefined) {
          await attempt(rel, () =>
            this.takeOut(join(rollbackAbs, rel), async (abs) => {
              await fs.rename(abs, join(home, rel));
              return join(home, rel);
            }),
          );
        } else if (restoredIsFolder !== old.isDirectory()) {
          displaced.push(rel);
        } else if (restoredIsFolder) {
          await attempt(rel, () => walk(rel));
        }
      }
    };
    await attempt("", () => walk(""));
    for (const rel of displaced) {
      await attempt(rel, () =>
        this.takeOut(join(rollbackAbs, rel), async (abs) => {
          const { id } = await this.trash.moveIn(abs, rel);
          const place = join(home, TRASH_DIR, "files", id);
          const mode = opened.get(rel);
          if (mode !== undefined) await this.closeFolder(place, mode);
          return place;
        }),
      );
    }
    return complete;
  }

  /**
   * Take `abs` out of the old tree with `move`, which returns where it lies then. Linux lets nothing out of a folder that
   * its owner can't write into, and moves no such folder into another one. Only when it refuses, both are opened, and
   * they get their modes back after the move.
   */
  private async takeOut(abs: string, move: (abs: string) => Promise<string>): Promise<void> {
    try {
      await move(abs);
    } catch (err) {
      if ((err as NodeJS.ErrnoException).code !== "EACCES") throw err;
      const modeAround = await openFolder(dirname(abs));
      let mode: number | null = null;
      let place = abs;
      try {
        mode = await openFolder(abs);
        place = await move(abs);
      } finally {
        if (mode !== null) await this.closeFolder(place, mode);
        if (modeAround !== null) await this.closeFolder(dirname(abs), modeAround);
      }
    }
  }

  /**
   * Undo a swap in reverse. Each step is the exact inverse of a rename that
   * already succeeded, on the same filesystem, so the recovery cannot itself
   * run out of space or cross a device boundary. True when every step worked.
   */
  private async runUndo(undo: UndoStep[]): Promise<boolean> {
    let complete = true;
    for (const step of [...undo].reverse()) {
      try {
        await step();
      } catch (rollbackErr) {
        complete = false;
        this.logger.error(`Restore rollback step failed: ${String(rollbackErr)}`);
      }
    }
    return complete;
  }

  /**
   * Refuse a snapshot that is not a usable database, before anything moves
   *: it must open, pass `quick_check`, and not come from a build
   * newer than this one, whose migrations this build does not know.
   */
  private validateSnapshot(snapshotAbs: string): void {
    let snapshot: Database.Database | undefined;
    try {
      snapshot = new Database(snapshotAbs, {
        readonly: true,
        fileMustExist: true,
      });
      const check = snapshot.pragma("quick_check", { simple: true });
      if (check !== "ok") throw new Error(String(check));
      const version = Number(snapshot.pragma("user_version", { simple: true }));
      if (version > LEDGER_VERSION) {
        throw new BadRequestException(
          `That backup's database comes from a newer ImbatranimOS (schema ${version}, this one knows ${LEDGER_VERSION}) and cannot be restored here`,
        );
      }
    } catch (err) {
      if (err instanceof BadRequestException) throw err;
      throw new BadRequestException(
        `That backup's database is damaged and cannot be restored: ${err instanceof Error ? err.message : String(err)}`,
      );
    } finally {
      snapshot?.close();
    }
  }

  /**
   * Install the snapshot the archive carries as the live database.
   *
   * By this point the restored `.imbatranim/` is in place and — because a backup
   * excludes the live database — has no `db.sqlite` of its own, only the
   * snapshot.
   *
   * **Every session is revoked.** The restored database carries the
   * *backup's* owner and password, and its session table carries
   * the backup's sessions: so every session ends, and the next sign-in is with
   * the restored password.
   *
   * An installed app comes back as its row alone, because no backup holds the builds. The
   * Store shows such an app as missing its build and installs it again. A row that names no
   * build an install wrote goes: the paths made of it could lie anywhere.
   *
   * Both of these writes are on the disk before the undo file goes.
   *
   * With `keepAt`, the old database lies there until the restore is done, and `undo` puts it back.
   */
  private async installDatabase(home: string, keepAt: string | undefined, undo: UndoStep[]): Promise<void> {
    const snapshotAbs = join(home, DB_SNAPSHOT_MEMBER);
    if (!(await this.exists(snapshotAbs))) {
      throw new InternalServerErrorException("The restored archive carried no database snapshot");
    }
    if (keepAt !== undefined) undo.push(() => this.db.putBack(keepAt));
    this.db.replaceWith(snapshotAbs, keepAt);
    let dropped: string[] = [];
    this.db.writeThrough(() => {
      this.localIdentity.revokeAll();
      dropped = dropForeignBuilds(this.db.db);
    });
    if (dropped.length > 0) {
      this.logs.record("warn", "backup.apps-dropped", "The backup listed apps with no usable build record", {
        apps: dropped.slice(0, 20),
      });
    }
    await fs.rm(join(home, STAGING_REL), { recursive: true, force: true });
  }

  /**
   * List an uploaded tarball with sizes, so the free-space check is an exact
   * figure rather than a guess about how well gzip did.
   */
  private async listTarball(
    tarballPath: string,
  ): Promise<{ members: TarEntry[]; totalBytes: number; neededBytes: number }> {
    let members: TarEntry[];
    try {
      ({ entries: members } = await readTarListing(tarballPath, "z", {
        timeout: TAR_TIMEOUT_MS,
        maxBytes: TAR_LISTING_MAX_BYTES,
        maxEntries: MAX_MEMBERS,
      }));
    } catch (err) {
      if (err instanceof HttpException) throw err;
      throw new BadRequestException("That file could not be read as a .tar.gz archive");
    }
    const made = refuseUnsafeEntries(members, MAX_MEMBERS);
    const secondNames = members.filter((m) => m.kind === "second name");
    const missing = new Set(secondNames.map((m) => entryPath(m.target)));
    if (missing.size > 0) for (const { name } of members) missing.delete(entryPath(name));
    const lost = secondNames.find((m) => missing.has(entryPath(m.target)));
    if (lost) throw new BadRequestException(`That backup has a second name for a file it doesn't hold: ${lost.name}`);
    const totalBytes = members.reduce((sum, m) => sum + m.size, 0);
    return { members, totalBytes, neededBytes: totalBytes + made * BLOCK_BYTES };
  }

  /** Refuse a link, or anything else that isn't a plain file in plain folders, at a path the restore reads. */
  private refuseUnlessListedReal(members: TarEntry[], rel: string): void {
    const steps = stepsDownTo(rel);
    for (const member of members) {
      const step = steps.indexOf(entryPath(member.name));
      if (step === -1) continue;
      if (member.kind !== (step === steps.length - 1 ? "file" : "folder")) throw this.notReal(steps[step]);
    }
  }

  /** {@link refuseUnlessListedReal} on the disk, after `tar`: what is really there decides. */
  private async refuseUnlessReal(rootAbs: string, rel: string): Promise<void> {
    const steps = stepsDownTo(rel);
    for (const [i, step] of steps.entries()) {
      const stat = await fs.lstat(join(rootAbs, step)).catch(() => null);
      if (!(i === steps.length - 1 ? stat?.isFile() : stat?.isDirectory())) throw this.notReal(step);
    }
  }

  /**
   * What every backup leaves out, beside the {@link WORK_PREFIXES}: the Trash, the apps' caches, the
   * Browser's key, the installed apps' builds, the drafts of unsaved text, the live database, and what
   * SQLite keeps beside a database. The system reads, runs or deletes what lies there.
   */
  private leftOut(home: string): string[] {
    return [
      TRASH_DIR,
      join(KIND_DIRS.cache, VENDOR_DIR),
      ...besideDatabase(this.db.path()).flatMap((abs) => pathInHome(home, abs) ?? []),
      ...this.databaseFiles(home),
      ...SIDECAR_SUFFIXES.map((suffix) => `${DB_SNAPSHOT_MEMBER}${suffix}`),
    ];
  }

  /** The places a restore refuses: all of those but the database's own, where the snapshot goes. */
  private refusedPlaces(home: string): string[] {
    const [live] = this.databaseFiles(home);
    return this.leftOut(home).filter((place) => place !== live);
  }

  /** The folders the system keeps its own files in. A database right in the home has none of its own. */
  private systemFolders(home: string): string[] {
    const dbFolder = pathInHome(home, dirname(this.db.path()));
    return [...new Set([SYSTEM_REL, ...(dbFolder === null ? [] : [dbFolder])])];
  }

  /** Refuse what no backup holds, and anything but plain files and folders where the system keeps its own. */
  private refuseListedPlaces(members: TarEntry[], home: string): void {
    const refused = this.refusedPlaces(home);
    const folders = this.systemFolders(home);
    for (const { name, kind, target } of members) {
      const path = entryPath(name);
      if (isWorkFolder(path) || refused.some((place) => isAt(place, path))) throw this.neverInABackup(path);
      if (kind === "file" || kind === "folder") continue;
      const named = kind === "second name" ? [path, entryPath(target)] : [path];
      if (folders.some((folder) => named.some((one) => isAt(folder, one)))) {
        throw this.notReal(path);
      }
    }
    const [live] = this.databaseFiles(home);
    if (live !== undefined) this.refuseUnlessListedReal(members, live);
  }

  /** {@link refuseListedPlaces} on the disk, after `tar`, where links can be followed too. */
  private async refuseStagedPlaces(stagingAbs: string, home: string): Promise<void> {
    const work = (await fs.readdir(stagingAbs)).find(isWorkFolder);
    if (work !== undefined) throw this.neverInABackup(work);
    for (const place of this.refusedPlaces(home)) {
      if (await this.bringsAnythingTo(place, stagingAbs, home)) throw this.neverInABackup(place);
    }
    for (const folder of this.systemFolders(home)) {
      const { found, linked } = await this.stagedAt(stagingAbs, folder);
      if (linked !== null) throw this.notReal(linked);
      if (found) await this.refuseUnlessPlain(stagingAbs, folder);
    }
    const [live] = this.databaseFiles(home);
    if (live !== undefined && (await this.stagedAt(stagingAbs, live)).found) {
      await this.refuseUnlessReal(stagingAbs, live);
    }
  }

  /**
   * Whether the staged tree has something for `rel`, links on the way followed. The way is walked as it
   * will be after the restore: what the staged tree has, and behind that what the home has already.
   */
  private async bringsAnythingTo(rel: string, stagingAbs: string, home: string): Promise<boolean> {
    const root = await fs.realpath(home);
    const steps = rel.split("/");
    let at = root;
    for (let links = 0; links <= MAX_LINKS;) {
      const step = steps.shift();
      const next = join(at, step ?? "");
      const inHome = pathInHome(root, next);
      const staged = inHome === null ? null : join(stagingAbs, inHome);
      const stagedStat = staged === null ? null : await fs.lstat(staged).catch(() => null);
      if (steps.length === 0) return stagedStat !== null;
      const stat = stagedStat ?? (await fs.lstat(next).catch(() => null));
      if (stat === null) return false;
      if (stat.isSymbolicLink()) {
        const target = await fs.readlink(stagedStat === null || staged === null ? next : staged);
        if (isAbsolute(target)) at = sep;
        steps.unshift(...target.split("/"));
        links++;
      } else {
        at = next;
      }
    }
    return false;
  }

  /**
   * Whether something lies at `rel` in the staged tree. The way there never goes through a
   * link: `linked` names the step that isn't a folder, `rel` itself included.
   */
  private async stagedAt(stagingAbs: string, rel: string): Promise<{ found: boolean; linked: string | null }> {
    for (const step of stepsDownTo(rel)) {
      const stat = await fs.lstat(join(stagingAbs, step)).catch(() => null);
      if (!stat) return { found: false, linked: null };
      if (!stat.isDirectory()) return { found: step === rel, linked: step };
    }
    return { found: true, linked: null };
  }

  private async refuseUnlessPlain(stagingAbs: string, folder: string): Promise<void> {
    for (const name of await fs.readdir(join(stagingAbs, folder))) {
      const path = `${folder}/${name}`;
      const stat = await fs.lstat(join(stagingAbs, path));
      if (stat.isDirectory()) await this.refuseUnlessPlain(stagingAbs, path);
      else if (!stat.isFile() || stat.nlink !== 1) throw this.notReal(path);
    }
  }

  private neverInABackup(path: string): BadRequestException {
    return new BadRequestException(`That backup cannot be restored: it has ${path}, which every backup leaves out`);
  }

  private notReal(path: string): BadRequestException {
    return new BadRequestException(`That backup cannot be restored: its ${path} is a link or is damaged`);
  }

  /** Extract only the manifest, and refuse anything that is not one of ours. */
  private async readManifest(tarballPath: string, members: TarEntry[]): Promise<BackupManifest> {
    const found = members.filter((m) => entryPath(m.name) === MANIFEST_MEMBER);
    if (found.length === 0) {
      throw new BadRequestException("That file is not an ImbatranimOS backup. It has no backup manifest");
    }
    if (found.reduce((sum, m) => sum + m.size, 0) > MAX_MANIFEST_BYTES) {
      throw new PayloadTooLargeException("That backup cannot be restored: its manifest is too large");
    }
    this.refuseUnlessListedReal(members, MANIFEST_MEMBER);
    const tmpDir = await fs.mkdtemp(join(tmpdir(), "imbatranim-manifest-"));
    try {
      await execFileAsync("tar", ["-xzf", tarballPath, "-C", tmpDir, "--no-same-owner", "--", found[0].name], {
        timeout: TAR_TIMEOUT_MS,
        env: childEnv(),
      });
      await this.refuseUnlessReal(tmpDir, MANIFEST_MEMBER);
      const raw = await fs.readFile(join(tmpDir, MANIFEST_MEMBER), "utf8");
      let parsed: unknown;
      try {
        parsed = JSON.parse(raw);
      } catch {
        throw new BadRequestException("That backup has an unreadable manifest");
      }
      return validateManifest(parsed);
    } finally {
      await fs.rm(tmpDir, { recursive: true, force: true });
    }
  }

  private async exists(p: string): Promise<boolean> {
    try {
      await fs.lstat(p);
      return true;
    } catch {
      return false;
    }
  }

  /**
   * Turn a full volume into the sentence the storage and disk-full work settled on, rather than a 500.
   * Restore is the operation most likely to hit it: it writes a second copy of
   * the home directory before it moves anything.
   */
  private translateDiskFull(err: unknown): Error {
    const message = err instanceof Error ? err.message : String(err);
    const { code } = (err ?? {}) as { code?: unknown };
    // A data move that fails when the restored database is opened comes as text alone.
    if (isDiskFull(err) || code === "SQLITE_FULL" || /ENOSPC|SQLITE_FULL/.test(message)) {
      this.logger.warn(`The disk filled up during a restore: ${forTheLog(err)}`);
      return new PayloadTooLargeException(
        "The disk filled up while restoring. Your home directory was left unchanged. Free some space and try again.",
      );
    }
    return err instanceof Error ? err : new Error(String(err));
  }

  /** Put an upload back on the list, for its full time again. */
  private keepUpload(id: string, upload: PendingUpload): void {
    this.pending.set(id, { ...upload, at: Date.now() });
    this.capUploads();
  }

  private sweepUploads(): void {
    const cutoff = Date.now() - UPLOAD_TTL_MS;
    for (const [id, upload] of this.pending) {
      if (upload.at < cutoff) {
        this.pending.delete(id);
        void fs.rm(upload.tarballPath, { force: true });
      }
    }
  }

  private capUploads(): void {
    while (this.pending.size > MAX_PENDING_UPLOADS) {
      const oldest = [...this.pending.entries()].sort((a, b) => a[1].at - b[1].at)[0];
      this.pending.delete(oldest[0]);
      void fs.rm(oldest[1].tarballPath, { force: true });
    }
  }
}

/** The members the archive reserves for its own metadata. */
export const BACKUP_METADATA = {
  manifest: MANIFEST_MEMBER,
  database: DB_SNAPSHOT_MEMBER,
} as const;
