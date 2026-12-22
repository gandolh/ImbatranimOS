import {
  BadRequestException,
  ConflictException,
  Injectable,
  InternalServerErrorException,
  Logger,
  NotFoundException,
  OnApplicationBootstrap,
  PayloadTooLargeException,
} from "@nestjs/common";
import { execFile, spawn } from "child_process";
import { randomUUID } from "crypto";
import { promises as fs } from "fs";
import { tmpdir } from "os";
import { basename, join, relative, sep } from "path";
import type { Readable } from "stream";
import { promisify } from "util";
import Database from "better-sqlite3";
import { DbService, LEDGER_VERSION } from "../../db/db.service";
import { browserProfileKeyPath } from "../browser/browser-profile.service";
import { marketplaceAppsDir } from "../marketplace/marketplace.service";
import { KIND_DIRS, VENDOR_DIR } from "../app-data/app-data.paths";
import { DataMovesService } from "../app-data/data-moves.service";
import { FilesService } from "../files/files.service";
import { TRASH_DIR } from "../files/trash.service";
import { ArchiveService, parseTarListLine } from "../archive/archive.service";
import { LogService } from "../logs/log.service";
import { LocalIdentityService } from "../local-identity/local-identity.service";
import { childEnv } from "../../child-env";
import type { BackupInfo, BackupManifest, RestoreEntry, RestorePreview } from "./dto/backup.dto";

const execFileAsync = promisify(execFile);

const TAR_TIMEOUT_MS = Number(process.env.BACKUP_TAR_TIMEOUT_MS) || 120_000;
const TAR_MAX_BUFFER = Number(process.env.BACKUP_TAR_MAX_BUFFER) || 32 * 1024 * 1024;
const MAX_MEMBERS = Number(process.env.BACKUP_MAX_MEMBERS) || 200_000;
const UPLOAD_TTL_MS = 30 * 60 * 1000;
const MAX_PENDING_UPLOADS = 3;
const FREE_SPACE_MARGIN_BYTES = Number(process.env.BACKUP_FREE_MARGIN_BYTES) || 64 * 1024 * 1024;

const STAGING_REL = join(".imbatranim", "backup-staging");
const MANIFEST_MEMBER = `${STAGING_REL}/manifest.json`;
const DB_SNAPSHOT_MEMBER = `${STAGING_REL}/db.sqlite`;

const RESTORE_STAGING_PREFIX = ".imbatranim-restore-";
const RESTORE_ROLLBACK_PREFIX = ".imbatranim-rollback-";

const whereKept = (folder: string) => `They are in ${folder}, in your home folder.`;

/**
 * Strip the leading `./` tar puts on member names.
 *
 * Both tars that matter here store `./notes/a.txt` rather than `notes/a.txt` —
 * busybox's `strip_unsafe_prefix` removes a leading `/` and any `../`, but
 * deliberately not `./` — so this is normalisation for robustness against a
 * hand-rolled tarball, not a workaround for a divergence.
 */
export function normaliseMember(name: string): string {
  let out = name.replace(/^\.\//, "");
  while (out.startsWith("./")) out = out.slice(2);
  return out;
}

/** The first path segment of a member name, or '' for the archive root itself. */
export function topLevelOf(member: string): string {
  const normalised = normaliseMember(member).replace(/\/+$/, "");
  if (normalised === "" || normalised === ".") return "";
  return normalised.split("/")[0];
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
  return {
    product: "ImbatranimOS",
    manifestVersion: 1,
    createdAt,
    imageVersion: typeof m.imageVersion === "string" ? m.imageVersion : "unknown",
    home: typeof m.home === "string" ? m.home : "",
    database: typeof m.database === "string" && m.database !== "" ? m.database : DB_SNAPSHOT_MEMBER,
    excluded: Array.isArray(m.excluded) ? m.excluded.filter((e): e is string => typeof e === "string") : [],
  };
}

interface PendingUpload {
  tarballPath: string;
  manifest: BackupManifest;
  members: { name: string; size: number; directory: boolean }[];
  totalBytes: number;
  at: number;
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
export class BackupService implements OnApplicationBootstrap {
  private readonly logger = new Logger(BackupService.name);
  /** One backup at a time: they share a fixed staging path inside the home. */
  private backupInFlight = false;
  private readonly pending = new Map<string, PendingUpload>();

  constructor(
    private readonly files: FilesService,
    private readonly archive: ArchiveService,
    private readonly db: DbService,
    private readonly logs: LogService,
    private readonly localIdentity: LocalIdentityService,
    private readonly moves: DataMovesService,
  ) {}

  /**
   * Clear up after a restore that a stop cut short. The staged copy holds only what
   * the archive does. The files it had moved aside may be the only copy, so they stay.
   */
  async onApplicationBootstrap(): Promise<void> {
    const home = await this.homeRoot();
    for (const name of await fs.readdir(home).catch(() => [] as string[])) {
      if (name.startsWith(RESTORE_STAGING_PREFIX)) await this.discard(join(home, name));
      if (name.startsWith(RESTORE_ROLLBACK_PREFIX)) {
        this.reportKept(name, `An earlier restore left files behind. ${whereKept(name)}`);
      }
    }
  }

  private async homeRoot(): Promise<string> {
    const { rootDir } = await this.files.resolveSafe("home", "");
    return rootDir;
  }

  /** The live database's files as paths in the home. None when it is kept elsewhere. */
  private databaseFiles(home: string): string[] {
    const dbRel = relative(home, this.db.path());
    if (dbRel === "" || dbRel.startsWith("..") || dbRel.startsWith(sep)) return [];
    return ["", "-wal", "-shm", "-journal"].map((suffix) => `${dbRel}${suffix}`);
  }

  /**
   * The `--exclude` patterns for a backup, every one anchored with `./`.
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
    const patterns = [
      `./${TRASH_DIR.split(sep).join("/")}`,
      `./${RESTORE_STAGING_PREFIX}*`,
      `./${RESTORE_ROLLBACK_PREFIX}*`,
      "./.archive-tmp-*",
      `./${KIND_DIRS.cache}/${VENDOR_DIR}`,
      ...this.databaseFiles(home).map((rel) => `./${rel.split(sep).join("/")}`),
    ];
    const keyRel = relative(home, browserProfileKeyPath(this.db.path()));
    if (!keyRel.startsWith("..") && !keyRel.startsWith(sep)) {
      patterns.push(`./${keyRel.split(sep).join("/")}`);
    }
    const appsRel = relative(home, marketplaceAppsDir(this.db.path()));
    if (appsRel !== "" && !appsRel.startsWith("..") && !appsRel.startsWith(sep)) {
      patterns.push(`./${appsRel.split(sep).join("/")}`);
    }
    return patterns;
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
    if (this.backupInFlight) {
      throw new ConflictException("A backup is already running");
    }
    this.backupInFlight = true;

    const home = await this.homeRoot();
    const stagingAbs = join(home, STAGING_REL);
    let disposed = false;

    const dispose = async (): Promise<void> => {
      if (disposed) return;
      disposed = true;
      this.backupInFlight = false;
      await fs.rm(stagingAbs, { recursive: true, force: true });
    };

    try {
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
        env: childEnv(),
      });
      if (!child.stdout || !child.stderr) {
        child.kill("SIGKILL");
        throw new InternalServerErrorException("Could not start the backup");
      }
      const stdout = child.stdout;
      let stderr = "";
      child.stderr.setEncoding("utf8");
      child.stderr.on("data", (chunk: string) => {
        if (stderr.length < 8192) stderr += chunk;
      });

      const done = new Promise<void>((resolve, reject) => {
        child.on("error", reject);
        child.on("close", (code) => {
          if (code === 0) resolve();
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
      const listing = await this.listTarball(tarballPath);
      const manifest = await this.readManifest(tarballPath, listing.members);

      const home = await this.homeRoot();
      const seen = new Map<string, RestoreEntry>();
      for (const member of listing.members) {
        const top = topLevelOf(member.name);
        if (top === "" || seen.has(top)) continue;
        const isDir = member.directory || normaliseMember(member.name).includes("/");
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
        members: listing.members,
        totalBytes: listing.totalBytes,
        at: Date.now(),
      });
      this.capUploads();

      return {
        id,
        manifest,
        entries: [...seen.values()].sort((a, b) => a.name.localeCompare(b.name)),
        fileCount: listing.members.filter((m) => !m.directory).length,
        totalBytes: listing.totalBytes,
        freeBytes: free,
        fits: listing.totalBytes + FREE_SPACE_MARGIN_BYTES <= free,
      };
    } catch (err) {
      await fs.rm(tarballPath, { force: true });
      throw err;
    }
  }

  /**
   * Apply a previously inspected backup.
   *
   * The sequence is stage → verify → swap, and the swap is per top-level entry so
   * that each individual step is an atomic same-filesystem rename with a recorded
   * inverse. A failure part-way therefore rolls back to the tree the user started
   * with, rather than leaving a home directory that is half one backup and half
   * another.
   *
   * The old tree is deleted only once nothing in it is needed: everything the
   * backup doesn't hold went back to its place, or every step of the undo
   * worked. Otherwise it stays, and `keptIn` or the error names its folder.
   */
  async apply(id: string): Promise<{
    restored: string[];
    createdAt: string;
    totalBytes: number;
    keptIn?: string;
  }> {
    const upload = this.pending.get(id);
    if (!upload) {
      throw new NotFoundException("That upload has expired. Choose the backup file again");
    }
    this.pending.delete(id);

    const free = await this.freeBytes();
    if (upload.totalBytes + FREE_SPACE_MARGIN_BYTES > free) {
      await fs.rm(upload.tarballPath, { force: true });
      throw new PayloadTooLargeException(
        `This backup needs ${upload.totalBytes} bytes but only ${free} are free. ` + "Free some space and try again.",
      );
    }

    const home = await this.homeRoot();
    const token = randomUUID();
    const stagingVirtual = `${RESTORE_STAGING_PREFIX}${token}`;
    const rollbackName = `${RESTORE_ROLLBACK_PREFIX}${token}`;
    const rollbackAbs = join(home, rollbackName);
    let stagingAbs = "";
    let oldTreeNeeded = false;

    try {
      const staged = await this.archive.stageTarExtraction({
        root: "home",
        destVirtual: "",
        tmpVirtual: stagingVirtual,
        archiveAbs: upload.tarballPath,
        flavour: "targz",
        maxTotalBytes: Math.max(free - FREE_SPACE_MARGIN_BYTES, 1),
      });
      stagingAbs = staged.stagingAbs;

      const names = (await fs.readdir(stagingAbs)).filter((n) => n !== ".");
      if (names.length === 0) {
        throw new BadRequestException("That backup contains nothing to restore");
      }

      const snapshotStaged = join(stagingAbs, normaliseMember(upload.manifest.database));
      if (!(await this.exists(snapshotStaged))) {
        throw new BadRequestException("That backup carries no database snapshot and cannot be restored");
      }
      this.validateSnapshot(snapshotStaged);

      await fs.mkdir(rollbackAbs, { recursive: true });
      const undo: (() => Promise<void>)[] = [];
      let swapped = false;
      oldTreeNeeded = true;
      try {
        await this.swapIn(home, stagingAbs, rollbackAbs, names, undo);
        swapped = true;
        await this.installDatabase(home, upload.manifest);
      } catch (err) {
        oldTreeNeeded = !(await this.runUndo(undo));
        if (swapped) {
          try {
            this.db.reopen();
          } catch (reopenErr) {
            this.logger.error(`Restore rollback could not reopen the database: ${String(reopenErr)}`);
          }
        }
        throw err;
      }

      oldTreeNeeded = !(await this.putBackNewer(home, rollbackAbs));

      this.logs.record("warn", "backup.restored", "The home directory was restored from a backup", {
        from: upload.manifest.createdAt,
        entries: names.length,
      });
      if (oldTreeNeeded) {
        this.reportKept(
          rollbackName,
          `The restore is done, but some newer files could not go back. ${whereKept(rollbackName)}`,
        );
      }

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
      if (!oldTreeNeeded) throw this.translateDiskFull(err);
      this.logger.error(`The restore failed: ${String(err)}`);
      const message = `The restore failed, and some of your files could not go back. ${whereKept(rollbackName)}`;
      this.reportKept(rollbackName, message);
      throw new InternalServerErrorException(message);
    } finally {
      await fs.rm(upload.tarballPath, { force: true });
      if (stagingAbs !== "") await this.discard(stagingAbs);
      if (!oldTreeNeeded) await this.discard(rollbackAbs);
    }
  }

  private reportKept(folder: string, message: string): void {
    this.logger.warn(message);
    this.logs.record("warn", "backup.old-files-kept", message, { folder });
  }

  /** Delete a folder a restore made. Failing to is logged, never the restore's answer. */
  private async discard(abs: string): Promise<void> {
    try {
      await fs.rm(abs, { recursive: true, force: true });
    } catch (err) {
      this.logger.warn(`Could not delete ${basename(abs)}: ${String(err)}`);
    }
  }

  /**
   * Move each staged top-level entry into place, pushing the inverse of every
   * rename onto `undo` as it happens, so a failure part-way can be undone too.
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
    names: string[],
    undo: (() => Promise<void>)[],
  ): Promise<void> {
    for (const name of names) {
      const live = join(home, name);
      if (await this.exists(live)) {
        const parked = join(rollbackAbs, name);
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
   * and an old backup staging folder, whose place the backup's own took.
   *
   * A folder where the backup has a file, or a file where it has a folder, was
   * made since, and has no place left: it goes to the Trash. That waits for the
   * end, when the old Trash is back.
   */
  private async putBackNewer(home: string, rollbackAbs: string): Promise<boolean> {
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
        if (replaced.has(rel)) continue;
        const restoredIsFolder = restored.get(old.name);
        if (restoredIsFolder === undefined) {
          await attempt(rel, () => fs.rename(join(rollbackAbs, rel), join(home, rel)));
        } else if (restoredIsFolder !== old.isDirectory()) {
          displaced.push(rel);
        } else if (restoredIsFolder) {
          await attempt(rel, () => walk(rel));
        }
      }
    };
    await attempt("", () => walk(""));
    for (const rel of displaced) await attempt(rel, () => this.trashOld(join(rollbackAbs, rel), rel));
    return complete;
  }

  /**
   * Move an old entry to the Trash as if it had been deleted from `rel`, its place
   * in the home. `TrashService.trash` would record the folder it lies in now, and
   * restoring it from the Trash would bring that folder back.
   */
  private async trashOld(oldAbs: string, rel: string): Promise<void> {
    const { abs: trashAbs } = await this.files.resolveSafe("home", TRASH_DIR);
    const id = `${basename(rel)}-${randomUUID().slice(0, 8)}`;
    const infoAbs = join(trashAbs, "info", `${id}.trashinfo`);
    await fs.mkdir(join(trashAbs, "files"), { recursive: true });
    await fs.mkdir(join(trashAbs, "info"), { recursive: true });
    const now = new Date();
    const localTime = new Date(now.getTime() - now.getTimezoneOffset() * 60_000).toISOString().slice(0, 19);
    const place = rel.split(sep).map(encodeURIComponent).join("/");
    await fs.writeFile(infoAbs, `[Trash Info]\nPath=${place}\nDeletionDate=${localTime}\n`, { flag: "wx" });
    try {
      await fs.rename(oldAbs, join(trashAbs, "files", id));
    } catch (err) {
      await fs.rm(infoAbs, { force: true });
      throw err;
    }
  }

  /**
   * Undo a swap in reverse. Each step is the exact inverse of a rename that
   * already succeeded, on the same filesystem, so the recovery cannot itself
   * run out of space or cross a device boundary. True when every step worked.
   */
  private async runUndo(undo: (() => Promise<void>)[]): Promise<boolean> {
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
   */
  private async installDatabase(home: string, manifest: BackupManifest): Promise<void> {
    const snapshotAbs = join(home, normaliseMember(manifest.database));
    if (!(await this.exists(snapshotAbs))) {
      throw new InternalServerErrorException("The restored archive carried no database snapshot");
    }
    this.db.replaceWith(snapshotAbs);
    this.localIdentity.revokeAll();
    await fs.rm(join(home, STAGING_REL), { recursive: true, force: true });
  }

  /**
   * List an uploaded tarball with sizes, so the free-space check is an exact
   * figure rather than a guess about how well gzip did.
   */
  private async listTarball(tarballPath: string): Promise<{
    members: { name: string; size: number; directory: boolean }[];
    totalBytes: number;
  }> {
    let stdout: string;
    try {
      ({ stdout } = await execFileAsync("tar", ["-tzvf", tarballPath], {
        timeout: TAR_TIMEOUT_MS,
        maxBuffer: TAR_MAX_BUFFER,
      }));
    } catch {
      throw new BadRequestException("That file could not be read as a .tar.gz archive");
    }
    const lines = stdout.split("\n").filter((l) => l.trim().length > 0);
    if (lines.length > MAX_MEMBERS) {
      throw new PayloadTooLargeException(`That archive declares too many entries (max ${MAX_MEMBERS})`);
    }
    let totalBytes = 0;
    const members = lines.map((line) => {
      const entry = parseTarListLine(line);
      const size = entry.size ?? 0;
      if (!entry.directory) totalBytes += size;
      return { name: entry.name, size, directory: entry.directory };
    });
    return { members, totalBytes };
  }

  /** Extract only the manifest, and refuse anything that is not one of ours. */
  private async readManifest(tarballPath: string, members: { name: string }[]): Promise<BackupManifest> {
    const match = members.find((m) => normaliseMember(m.name) === MANIFEST_MEMBER);
    if (!match) {
      throw new BadRequestException("That file is not an ImbatranimOS backup. It has no backup manifest");
    }
    const tmpDir = await fs.mkdtemp(join(tmpdir(), "imbatranim-manifest-"));
    try {
      await execFileAsync("tar", ["-xzf", tarballPath, "-C", tmpDir, "--no-same-owner", "--", match.name], {
        timeout: TAR_TIMEOUT_MS,
      });
      const raw = await fs.readFile(join(tmpDir, normaliseMember(match.name)), "utf8");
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
    const code = (err as { code?: string } | null)?.code;
    const message = err instanceof Error ? err.message : "";
    if (code === "ENOSPC" || code === "EDQUOT" || /ENOSPC/.test(message)) {
      return new PayloadTooLargeException(
        "The disk filled up while restoring. Your home directory was left unchanged. Free some space and try again.",
      );
    }
    return err instanceof Error ? err : new Error(String(err));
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
