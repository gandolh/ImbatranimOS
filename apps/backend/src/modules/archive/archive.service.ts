import { required } from "../../lib/required";
import {
  BadRequestException,
  ConflictException,
  HttpException,
  Injectable,
  InternalServerErrorException,
  Logger,
  NotFoundException,
  Optional,
  PayloadTooLargeException,
  RequestTimeoutException,
  ServiceUnavailableException,
} from "@nestjs/common";
import { execFile, spawn } from "child_process";
import { promisify } from "util";
import * as fs from "fs/promises";
import { constants as fsConstants, createReadStream, createWriteStream, type Stats } from "fs";
import { Transform, Writable } from "stream";
import { pipeline } from "stream/promises";
import { crc32, createGunzip, deflateRaw } from "zlib";
import { basename, dirname, join, posix, relative, sep } from "path";
import { randomUUID } from "crypto";
import { openZipEntry, readZipDirectory, type ZipEntry, ZipFormatError } from "./zip-reader";
import { DEFLATE_LEVEL, ZipWriter } from "./zip-writer";
import {
  closedFolders,
  eachLineOfTar,
  entryPath,
  entrySegments,
  readTarListing,
  refuseUnsafeEntries,
  type TarEntry,
} from "./tar-listing";
import { DbService } from "../../db/db.service";
import { homeRoot } from "../app-data/app-data.paths";
import { isWorkFolder } from "../backup/restore-plan";
import { systemsOwn } from "../backup/system-places";
import { giveMode, openFolder, OWNER_ONLY, removeUnpacked } from "../files/closed-folder";
import { FilesService, makeFolders } from "../files/files.service";
import { numberedName } from "../files/numbered-name";
import { childEnv } from "../../child-env";
import type {
  ArchiveEntry,
  ArchiveJob,
  ArchiveFormat,
  ArchiveListing,
  LoneFlavour,
  TarFlavour,
} from "./dto/archive.dto";

const execFileAsync = promisify(execFile);

const TAR_TIMEOUT_MS = Number(process.env.ARCHIVE_TAR_TIMEOUT_MS) || 60_000;
const TAR_LISTING_MAX_BYTES = Number(process.env.ARCHIVE_TAR_MAX_BUFFER) || 128 * 1024 * 1024;

const ZIP_SMALL_FILE_BYTES = 2 * 1024 * 1024;
const ZIP_EXTRACT_AT_ONCE = 4;
const ZIP_DEFLATE_AHEAD = 4;
const deflateRawAsync = promisify(deflateRaw);
const MAX_ENTRIES = () => Number(process.env.ARCHIVE_MAX_ENTRIES) || 10_000;
const MAX_TOTAL_BYTES = () => Number(process.env.ARCHIVE_MAX_TOTAL_BYTES) || 512 * 1024 * 1024;
const MAX_ENTRY_BYTES = () => Number(process.env.ARCHIVE_MAX_ENTRY_BYTES) || 512 * 1024 * 1024;
const MAX_ARCHIVE_BYTES = () => Number(process.env.ARCHIVE_MAX_ARCHIVE_BYTES) || 200 * 1024 * 1024;
const MAX_COMPRESSION_RATIO = () => Number(process.env.ARCHIVE_MAX_RATIO) || 2000;
const LONE_SUFFIX = /\.(gz|xz|bz2)$/i;
const TAR_OF: Record<LoneFlavour, TarFlavour> = {
  gz: "targz",
  xz: "tarxz",
  bz2: "tarbz2",
};
const UNREADABLE_ZIP = "Corrupt or unreadable zip archive";
const NO_HARD_LINKS: ReadonlySet<string> = new Set(["EPERM", "ENOTSUP", "EOPNOTSUPP", "EXDEV"]);

/** Remove the folders from `leaf` up to `top`, which this call made, as long as they are empty. */
async function removeMade(leaf: string, top: string): Promise<void> {
  for (let dir = leaf; ; dir = dirname(dir)) {
    try {
      await fs.rmdir(dir);
    } catch {
      return;
    }
    if (dir === top || dirname(dir) === dir) return;
  }
}

async function mayWriteInto(folder: string): Promise<boolean> {
  return fs.access(folder, fsConstants.W_OK).then(
    () => true,
    () => false,
  );
}

/** Whether a file has the path of a folder, one with an entry of its own or one that another entry's name implies. */
function hasFileAsFolder(entries: { rel: string; isFolder: boolean }[]): boolean {
  // With a slash at its end, each path comes right before those below it when they are sorted: "a-b/", "a/", "a/b/".
  const paths = entries
    .filter(({ rel }) => rel !== "")
    .map(({ rel, isFolder }) => ({ path: `${rel}/`, isFolder }))
    .sort((a, b) => (a.path < b.path ? -1 : Number(a.path > b.path)));
  return paths.some(({ path, isFolder }, i) => {
    const next = paths[i + 1];
    return next !== undefined && next.path.startsWith(path) && (!isFolder || next.path === path);
  });
}

const parentsFirst = (paths: Iterable<string>): string[] => [...paths].sort((a, b) => a.length - b.length);

class Slots {
  private free: number;
  private readonly waiting: (() => void)[] = [];
  constructor(size: number) {
    this.free = size;
  }
  async acquire(): Promise<void> {
    if (this.free > 0) {
      this.free--;
      return;
    }
    await new Promise<void>((resolve) => this.waiting.push(resolve));
  }
  release(): void {
    const next = this.waiting.shift();
    if (next) next();
    else this.free++;
  }
}

const LONE_CONCURRENCY = 2;

const STALE_STAGED_MS = 24 * 60 * 60 * 1000;
const STAGED_NAME = /^\.extract-[0-9a-f-]{36}\.part$/;

class PeekDone extends Error {}

/**
 * The name a lone compressed file unpacks to: its own, without the suffix
 * (`notes.txt.gz` → `notes.txt`), as gunzip, unxz and bunzip2 name it. Null
 * when nothing would be left (a file called just `.gz`).
 */
export function loneOutputName(archiveName: string): string | null {
  const name = archiveName.replace(LONE_SUFFIX, "");
  return name === "" || name === "." || name === ".." ? null : name;
}

function deriveName(fileName: string): string {
  const base = fileName.replace(/\.(zip|tgz|tbz2?|txz|tar\.gz|tar\.bz2|tar\.xz|tar|gz|xz|bz2)$/i, "");
  return base === "." || base === ".." ? "" : base;
}

const isLone = (format: string): format is LoneFlavour => format === "gz" || format === "xz" || format === "bz2";

/**
 * How a program such as `tar` or `sync` ends its line about a full disk: with the system's own words, glibc's or musl's.
 * GNU tar has words of its own for a file that the disk took a part of.
 */
const DISK_FULL = /: (No space left on device|(Disk )?quota exceeded|Wrote only \d+ of \d+ bytes)$/im;

/** Whether the disk was full: by the system's code, or by what a program wrote before it failed. */
export function isDiskFull(err: unknown): boolean {
  const { code, stderr } = (err ?? {}) as { code?: unknown; stderr?: unknown };
  return code === "ENOSPC" || code === "EDQUOT" || (typeof stderr === "string" && DISK_FULL.test(stderr));
}

/**
 * Whether `tar` packed everything and only says that some of it changed meanwhile: a file that somebody writes to, or a
 * folder that got a new one. GNU's program ends with 1 for that, and the archive is good: it holds what each file had
 * when it was reached. busybox's packs the same and says nothing. Ask for its words in English (`LC_ALL`).
 */
export function onlyChangedMeanwhile(code: unknown, stderr: string): boolean {
  return code === 1 && /^(tar: .*: file changed as we read it\n)+$/.test(stderr);
}

const LONGEST_LOGGED = 2000;

/** An error for the server's log. A program may have written a line for each file. */
export function forTheLog(err: unknown): string {
  return String(err).slice(0, LONGEST_LOGGED);
}

const logger = new Logger("ArchiveService");

/** What a person reads about a full disk. The error itself goes to the log. */
function fullDisk(err: unknown): ServiceUnavailableException {
  logger.warn(`The disk is full: ${forTheLog(err)}`);
  return new ServiceUnavailableException("The disk is full. Free some space and try again.");
}

async function diskFull<T>(op: () => Promise<T>): Promise<T> {
  try {
    return await op();
  } catch (err) {
    throw isDiskFull(err) ? fullDisk(err) : err;
  }
}

const TAR_NAMES: Record<TarFlavour, string> = { tar: "tar", targz: "tar.gz", tarbz2: "tar.bz2", tarxz: "tar.xz" };

const JOB_TTL_MS = 5 * 60 * 1000;
const MAX_JOBS = 50;

/**
 * The path that a zip entry's name stands for, in the list and on the disk alike.
 *
 * Some programs on Windows put backslashes between the folders, against the format's rules. So in a name from there
 * without any `/` they are slashes, which is Info-ZIP's rule too. In every other name a backslash is a letter. A path
 * that is absolute on Windows is refused here; {@link entrySegments} checks what comes out as it does any name.
 */
function zipEntryPath(name: string, madeOnWindows: boolean): string {
  if (!madeOnWindows) return name;
  const path = name.includes("/") ? name : name.replaceAll("\\", "/");
  if (/^[a-z]:/i.test(path) || (path !== name && path.startsWith("/"))) {
    throw new BadRequestException(`Refusing absolute archive entry: ${name}`);
  }
  return path;
}

/** What busybox's `tar` reads as a pattern in a name it is asked for. With any of these it finds other files, or none. */
const PATTERN_LETTER = /[\\*?[]/;

const GNU_LETTERS: Partial<Record<string, string>> = {
  a: "\x07",
  b: "\b",
  f: "\f",
  n: "\n",
  r: "\r",
  t: "\t",
  v: "\v",
  "\\": "\\",
};

/** How to get from a name that `tar` listed to the one on the disk. GNU's program spells some letters with a backslash. */
async function readerOfListedNames(): Promise<(listed: string) => string> {
  const { stdout } = await execFileAsync("tar", ["--version"], { env: childEnv() });
  if (!stdout.includes("GNU tar")) return (listed) => listed;
  // In latin1 one letter is one byte, and GNU's program spells bytes: two for `é`.
  return (listed) =>
    Buffer.from(
      Buffer.from(listed)
        .toString("latin1")
        .replace(
          /\\([0-7]{3}|[abfnrtv\\])/g,
          (_, code: string) => GNU_LETTERS[code] ?? String.fromCharCode(parseInt(code, 8)),
        ),
      "latin1",
    ).toString();
}

/** Whether `path` is one of `paths`, or lies below one of them. */
function isAtOrBelow(path: string, paths: ReadonlySet<string>): boolean {
  for (let at = path; at !== ""; at = at.slice(0, Math.max(at.lastIndexOf("/"), 0))) if (paths.has(at)) return true;
  return paths.has("");
}

const refusal = (name: string, err: unknown): ArchiveListing["refused"][number] => ({
  name,
  reason: err instanceof Error ? err.message : "refused",
});

/** DOS date/time (as stored in a zip central directory) to an ISO string. */
export function dosDateToIso(dosDate: number, dosTime: number): string | null {
  if (dosDate === 0) return null;
  const year = 1980 + ((dosDate >> 9) & 0x7f);
  const month = (dosDate >> 5) & 0x0f;
  const day = dosDate & 0x1f;
  const hours = (dosTime >> 11) & 0x1f;
  const minutes = (dosTime >> 5) & 0x3f;
  const seconds = (dosTime & 0x1f) * 2;
  if (month < 1 || month > 12 || day < 1 || day > 31) return null;
  const date = new Date(Date.UTC(year, month - 1, day, hours, minutes, seconds));
  return Number.isNaN(date.getTime()) ? null : date.toISOString();
}

/**
 * One line of `tar -tv` output.
 *
 * Parsed from the LEFT for the fixed fields and then "everything after the
 * timestamp" for the name — because column alignment differs between busybox and
 * GNU tar, and a filename may contain spaces. A line that does not match falls
 * back to treating the whole thing as a name, which is wrong in a visible way
 * rather than dropping the entry.
 */
export function parseTarListLine(line: string): ArchiveEntry {
  const match = /^([dlbcps-])\S{9}\s+\S+\s+(\d+)\s+(\d{4}-\d{2}-\d{2})\s+(\d{2}:\d{2}(?::\d{2})?)\s+(.*)$/.exec(line);
  if (!match) {
    const name = line.trim();
    return {
      name,
      size: null,
      compressedSize: null,
      directory: name.endsWith("/"),
      modified: null,
      nameRepaired: false,
    };
  }
  const [, typeChar, sizeText, date, time, rest] = match;
  const name = typeChar === "l" ? rest.split(" -> ")[0] : rest;
  const parsed = new Date(`${date}T${time.length === 5 ? `${time}:00` : time}Z`);
  return {
    name,
    size: Number(sizeText),
    compressedSize: null,
    directory: typeChar === "d" || name.endsWith("/"),
    modified: Number.isNaN(parsed.getTime()) ? null : parsed.toISOString(),
    nameRepaired: false,
  };
}

export interface ExtractResult {
  dest: string;
  entries: number;
  totalBytes: number;
}

export interface CompressResult {
  dest: string;
  entries: number;
  bytes: number;
}

@Injectable()
export class ArchiveService {
  private readonly loneSlot = new Slots(LONE_CONCURRENCY);

  /** Without the database's service, as many specs have it, only the system's folder in the home is known. */
  constructor(
    private readonly files: FilesService,
    @Optional() private readonly db?: DbService,
  ) {}

  /**
   * In-flight and recently finished extractions, keyed by an unguessable id.
   *
   * In memory on purpose: a job is meaningful only while the process that started
   * it is alive, and persisting one would invite resuming a half-extraction after
   * a restart — which is exactly the state the temp-dir-then-move flow exists to
   * make impossible.
   */
  private readonly jobs = new Map<string, { job: ArchiveJob; startedAt: number }>();

  /**
   * Extraction as a polled job.
   *
   * **Polling, not a new transport.** A big extract with no feedback is
   * indistinguishable from a hang, and this module's own timeout and caps mean a
   * long job can also fail after a long silence. A WebSocket for one feature
   * would be a second realtime channel to secure and reason about; an id plus a
   * status endpoint reuses the guard that is already there.
   *
   * The job id is a CSPRNG value, not a counter: it is the only thing naming a
   * result, so it must not be guessable by another request. Jobs are also
   * per-process and expire, so a stale id cannot resurrect an old result.
   */
  startExtractJob(root: string, path: string, dest?: string, entries?: string[]): { id: string } {
    const id = randomUUID();
    const job: ArchiveJob = {
      id,
      state: "running",
      percent: 0,
      entriesDone: 0,
      entriesTotal: entries?.length ?? 0,
    };
    this.jobs.set(id, { job, startedAt: Date.now() });
    this.sweepJobs();

    void this.extract(root, path, dest, entries)
      .then((result) => {
        job.state = "done";
        job.percent = 100;
        job.entriesDone = result.entries;
        job.entriesTotal = result.entries;
        job.result = result;
      })
      .catch((err: unknown) => {
        job.state = "failed";
        job.error = err instanceof Error ? err.message : "Extraction failed";
      });

    return { id };
  }

  getJob(id: string): ArchiveJob {
    const found = this.jobs.get(id);
    if (!found) throw new NotFoundException("No such extraction job");
    return found.job;
  }

  /** Drop finished jobs after a while so the map cannot grow without bound. */
  private sweepJobs(): void {
    const cutoff = Date.now() - JOB_TTL_MS;
    for (const [id, entry] of this.jobs) {
      if (entry.job.state !== "running" && entry.startedAt < cutoff) {
        this.jobs.delete(id);
      }
    }
    if (this.jobs.size > MAX_JOBS) {
      const oldest = [...this.jobs.entries()].sort((a, b) => a[1].startedAt - b[1].startedAt);
      for (const [id] of oldest.slice(0, this.jobs.size - MAX_JOBS)) {
        this.jobs.delete(id);
      }
    }
  }

  /**
   * Read what is inside an archive **without extracting it** — the headline of
   * the archive manager work, and most of what an archive manager is for.
   *
   * This reuses the validation that already existed rather than adding a second,
   * looser path: every declared entry goes through the same {@link resolveEntry}
   * jail a real extraction would use, and one that fails is reported in `refused`
   * instead of silently omitted. A listing that quietly dropped the dangerous
   * entries would be a listing that lies about the file.
   *
   * Nothing is written and nothing is inflated for a zip — only the central
   * directory is parsed.
   */
  async list(root: string, path: string): Promise<ArchiveListing> {
    const { abs: archiveAbs } = await this.files.resolveSafe(root, path);
    const stat = await this.statFile(archiveAbs);
    if (stat.size > MAX_ARCHIVE_BYTES()) {
      throw new PayloadTooLargeException(`Archive is too large to read (max ${MAX_ARCHIVE_BYTES()} bytes)`);
    }
    const format = await this.detectFormat(path, archiveAbs);
    if (isLone(format)) {
      return {
        format,
        entries: [
          {
            name: this.loneName(path),
            size: null,
            compressedSize: stat.size,
            directory: false,
            modified: null,
            nameRepaired: false,
          },
        ],
        refused: [],
        encrypted: false,
        truncated: false,
      };
    }
    const destVirtual = this.deriveDest(path);

    const raw = format === "zip" ? await this.listZip(archiveAbs) : await this.listTar(archiveAbs, format);

    const entries: ArchiveEntry[] = [];
    const refused = [...raw.refused];
    for (const entry of raw.entries) {
      try {
        await this.resolveEntry(root, destVirtual, "", entry.name);
        entries.push(entry);
      } catch (err) {
        refused.push(refusal(entry.name, err));
      }
    }

    return {
      format,
      entries,
      refused,
      encrypted: raw.encrypted,
      truncated: raw.truncated,
    };
  }

  /**
   * Parse a zip's central directory into rows. No inflation.
   *
   * Also detects encryption (general-purpose bit 0). `fflate` cannot decrypt, and
   * adding a crypto dependency for legacy ZipCrypto — which is broken anyway — is
   * not a trade worth making, so an encrypted zip is **declined with a clear
   * message** rather than failing cryptically halfway through an extract.
   */
  private async listZip(archiveAbs: string): Promise<{
    entries: ArchiveEntry[];
    refused: ArchiveListing["refused"];
    encrypted: boolean;
    truncated: boolean;
  }> {
    let directory: Awaited<ReturnType<typeof readZipDirectory>>;
    try {
      directory = await readZipDirectory(archiveAbs, MAX_ENTRIES());
    } catch (err) {
      if (err instanceof ZipFormatError) throw new BadRequestException(err.message);
      throw err;
    }
    const { declared } = directory;
    const total = directory.entries.length;

    const entries: ArchiveEntry[] = [];
    const refused: ArchiveListing["refused"] = [];
    let encrypted = false;
    for (const e of directory.entries) {
      if ((e.flags & 0x1) !== 0) encrypted = true;
      try {
        const path = zipEntryPath(e.name, e.madeOnWindows);
        entries.push({
          name: path,
          size: e.size,
          compressedSize: e.compressedSizeIsZip64 ? null : e.compressedSize,
          directory: path.endsWith("/"),
          modified: dosDateToIso(e.dosDate, e.dosTime),
          nameRepaired: !e.nameIsUtf8,
        });
      } catch (err) {
        refused.push(refusal(e.name, err));
      }
    }
    return { entries, refused, encrypted, truncated: declared > total };
  }

  /**
   * List a tar with `tar -tv`, which gives size and mtime as well as the name.
   *
   * Parsed positionally from the right rather than by column offset: busybox and
   * GNU tar align the columns differently, and a filename can contain spaces —
   * so the name is everything after the timestamp, not "field 6".
   */
  private async listTar(
    archiveAbs: string,
    flavour: TarFlavour,
  ): Promise<{
    entries: ArchiveEntry[];
    refused: ArchiveListing["refused"];
    encrypted: boolean;
    truncated: boolean;
  }> {
    const flag = this.tarFlag(flavour);
    const maxEntries = MAX_ENTRIES();
    const entries: ArchiveEntry[] = [];
    let truncated = false;
    // `tar` reads to the end all the same, so that an archive with damage further on isn't shown as a whole one.
    await eachLineOfTar([`-tv${flag}f`, archiveAbs], { timeout: TAR_TIMEOUT_MS }, (line) => {
      if (line.trim() === "") return;
      if (entries.length < maxEntries) entries.push(parseTarListLine(line));
      else truncated = true;
    }).catch((err: unknown) => this.tarFailed(err, flavour));
    return { entries, refused: [], encrypted: false, truncated };
  }

  async extract(root: string, path: string, dest?: string, entries?: string[]): Promise<ExtractResult> {
    const { abs: archiveAbs } = await this.files.resolveSafe(root, path);
    try {
      return await this.unpack(root, path, archiveAbs, dest, entries);
    } catch (err) {
      throw (await this.readOnlyFolder(err, archiveAbs)) ?? err;
    }
  }

  /**
   * What a person reads when a folder is read-only: the one that refused, by its name. What was put into other folders
   * before stays there. The error itself goes to the log.
   *
   * Null for every other error, one about reading the archive too, and when the server may write into that folder.
   */
  private async readOnlyFolder(err: unknown, archiveAbs?: string): Promise<ConflictException | null> {
    const { path, dest } = (err ?? {}) as { path?: unknown; dest?: unknown };
    const refused = dest ?? path;
    if (path === archiveAbs || typeof refused !== "string") return null;
    return this.saysReadOnly(dirname(refused), err);
  }

  /** The sentence of {@link readOnlyFolder} for the folder that `err` is about. Its name is the last one in `folder`. */
  private async saysReadOnly(folder: string, err: unknown): Promise<ConflictException | null> {
    const { code } = (err ?? {}) as { code?: unknown };
    if (code !== "EACCES" && code !== "EPERM") return null;
    // One that can't be looked at lies in a folder that nobody may enter, which says nothing about its own mode.
    if (!(await this.exists(folder)) || (await mayWriteInto(folder))) return null;
    logger.warn(`A folder is read-only: ${forTheLog(err)}`);
    const { abs: home } = await this.files.resolveSafe("home");
    const isHome = (await fs.realpath(folder)) === (await fs.realpath(home));
    const what = isHome ? "Your home folder" : `The folder "${basename(folder)}"`;
    return new ConflictException(`${what} is read-only, so nothing could be put into it.`);
  }

  private async unpack(
    root: string,
    path: string,
    archiveAbs: string,
    dest?: string,
    entries?: string[],
  ): Promise<ExtractResult> {
    const only = entries && entries.length > 0 ? new Set(entries) : undefined;
    const stat = await this.statFile(archiveAbs);
    if (stat.size > MAX_ARCHIVE_BYTES()) {
      throw new PayloadTooLargeException(`Archive is too large to extract (max ${MAX_ARCHIVE_BYTES()} bytes)`);
    }

    const format = await this.detectFormat(path, archiveAbs);
    if (isLone(format)) {
      return this.extractLone(root, path, archiveAbs, format, dest, only);
    }

    if (dest === undefined && !deriveName(basename(path))) {
      throw new BadRequestException(`Cannot name a folder for ${basename(path)}: rename it first`);
    }
    const destVirtual = dest ?? (await this.freeDest(root, this.deriveDest(path)));
    const { abs: destAbs } = await this.files.resolveSafe(root, destVirtual);
    const mayUnpack = await this.refusalFor(destAbs);
    // The folder has its name from the archive when nobody chose one.
    mayUnpack([""]);

    const made = await diskFull(() => makeFolders(destAbs));
    try {
      return await diskFull(() =>
        format === "zip"
          ? this.extractZip(root, destVirtual, destAbs, archiveAbs, mayUnpack, only)
          : this.extractTar(root, destVirtual, destAbs, archiveAbs, format, mayUnpack, only),
      );
    } catch (err) {
      if (made !== undefined) await removeMade(destAbs, made);
      throw err;
    }
  }

  /**
   * ZIP, streamed (`zip-reader.ts`). THE JAIL: every entry name is joined to the destination and re-validated
   * through `resolveSafe` BEFORE a single byte is written. Names are never trusted — `../x`, `/abs/x`, or a name
   * whose realpath escapes are hard-failed for the whole extraction. Symlink entries are not interpreted: a
   * "symlink" entry is written as an ordinary file containing the target text, so a zip cannot plant a
   * traversing symlink at all.
   *
   * Zip-bomb guard runs in two layers:
   *   (1) the central directory, read off disk without inflating, enforces the entry COUNT cap and the
   *       declared-uncompressed-size caps (absolute and as a ratio of the archive's bytes), so an honest bomb
   *       (headers report the true huge size) is rejected before any work.
   *   (2) while each entry streams out, its ACTUAL size and the running total are checked, so a header that lies
   *       about its size is stopped mid-stream.
   * The entries go to a staging folder first and are merged in only when all of them came out, as tar's are.
   */
  private async extractZip(
    root: string,
    destVirtual: string,
    destAbs: string,
    archiveAbs: string,
    mayUnpack: (paths: Iterable<string>) => void,
    only?: Set<string>,
  ): Promise<ExtractResult> {
    let directory: Awaited<ReturnType<typeof readZipDirectory>>;
    try {
      directory = await readZipDirectory(archiveAbs, MAX_ENTRIES() + 1);
    } catch (err) {
      if (err instanceof ZipFormatError) throw new BadRequestException(err.message);
      throw err;
    }
    if (directory.declared > MAX_ENTRIES()) {
      throw new PayloadTooLargeException(`Archive has too many entries (max ${MAX_ENTRIES()})`);
    }
    const ratioCap = directory.fileSize * MAX_COMPRESSION_RATIO();
    const entryCap = Math.min(MAX_ENTRY_BYTES(), ratioCap);
    const totalCap = Math.min(MAX_TOTAL_BYTES(), ratioCap);
    let declaredTotal = 0;
    for (const e of directory.entries) {
      const size = e.size ?? Infinity;
      declaredTotal += size;
      if (size >= entryCap || declaredTotal >= totalCap) {
        throw new PayloadTooLargeException(`Archive uncompresses past the size cap (max ${totalCap} bytes)`);
      }
    }
    const named = directory.entries.map((entry) => ({ entry, name: zipEntryPath(entry.name, entry.madeOnWindows) }));

    const absByName = new Map<string, string>();
    for (const { name } of named) {
      if (!absByName.has(name)) absByName.set(name, await this.resolveEntry(root, destVirtual, destAbs, name));
    }
    if (only) {
      for (const wanted of only) {
        if (!absByName.has(wanted)) {
          throw new BadRequestException(`That archive does not contain an entry named ${wanted}`);
        }
      }
    }
    // "a.txt" and "./a.txt" are one file. A program adds the newer version behind the older one, so the later entry wins.
    // A file and a folder for one path are no two versions: both stay, and such a zip is refused.
    const byPath = new Map<string, { rel: string; entry: ZipEntry; isFolder: boolean }>();
    for (const { name, entry } of named) {
      if (only && !only.has(name)) continue;
      const rel = relative(destAbs, required(absByName.get(name), name));
      const isFolder = name.endsWith("/");
      byPath.set(isFolder ? `${rel}/` : rel, { rel, entry, isFolder });
    }
    if (hasFileAsFolder([...byPath.values()])) throw new BadRequestException(UNREADABLE_ZIP);
    mayUnpack([...byPath.values()].map(({ rel }) => rel));

    const tmpVirtual = join(
      dirname(destVirtual) || ".",
      `.archive-tmp-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    );
    const { abs: stagingAbs } = await this.files.resolveSafe(root, tmpVirtual);
    await fs.mkdir(stagingAbs, { recursive: true });
    try {
      let fileCount = 0;
      let actualTotal = 0;
      const wanted = [...byPath.values()];
      const extractOne = async ({ rel, entry, isFolder }: (typeof wanted)[number]): Promise<void> => {
        if (!rel) return;
        const target = join(stagingAbs, rel);
        if (isFolder) {
          await fs.mkdir(target, { recursive: true });
          return;
        }
        await fs.mkdir(dirname(target), { recursive: true });
        let size = 0;
        const counted = new Transform({
          transform(chunk: Buffer, _encoding, done) {
            size += chunk.length;
            actualTotal += chunk.length;
            if (size >= MAX_ENTRY_BYTES() || actualTotal >= MAX_TOTAL_BYTES()) {
              done(
                new PayloadTooLargeException(`Archive uncompresses past the size cap (max ${MAX_TOTAL_BYTES()} bytes)`),
              );
              return;
            }
            done(null, chunk);
          },
        });
        try {
          await pipeline(await openZipEntry(archiveAbs, entry), counted, createWriteStream(target));
        } catch (err) {
          if (err instanceof PayloadTooLargeException) throw err;
          if (isDiskFull(err)) throw fullDisk(err);
          logger.warn(`A file of a zip could not be unpacked: ${forTheLog(err)}`);
          throw new BadRequestException(UNREADABLE_ZIP);
        }
        fileCount++;
      };
      let next = 0;
      const failures: Error[] = [];
      const worker = async (): Promise<void> => {
        while (failures.length === 0 && next < wanted.length) {
          const one = required(wanted[next++], "the next entry");
          try {
            await extractOne(one);
          } catch (err) {
            failures.push(err instanceof Error ? err : new BadRequestException(UNREADABLE_ZIP));
          }
        }
      };
      await Promise.all(Array.from({ length: ZIP_EXTRACT_AT_ONCE }, worker));
      const [failure] = failures;
      if (failure) throw failure;
      await this.mergeTree(stagingAbs, destAbs);
      return { dest: destVirtual, entries: fileCount, totalBytes: actualTotal };
    } finally {
      await fs.rm(stagingAbs, { recursive: true, force: true });
    }
  }

  /**
   * TAR / TAR.GZ via the image's real `tar` binary (array args, never a shell).
   * Defence in depth:
   *   (a) list members first (`tar -t`); reject absolute names, `..` segments,
   *       any name that fails the resolveSafe jail, and any that could lead
   *       through a link of the archive's own — BEFORE extracting.
   *   (b) extract into a FRESH jailed temp dir (never `--absolute-names`, always
   *       `--no-same-owner`).
   *   (c) walk the extracted tree: reject any symlink whose target escapes the
   *       temp root — so a symlink-escape entry never reaches the real dest.
   *   (d) only then move the validated tree into the destination.
   *   (e) last, give the folders their modes that had to stay open until then.
   */
  private async extractTar(
    root: string,
    destVirtual: string,
    destAbs: string,
    archiveAbs: string,
    flavour: TarFlavour,
    mayUnpack: (paths: Iterable<string>) => void,
    only?: Set<string>,
  ): Promise<ExtractResult> {
    const tmpVirtual = join(
      dirname(destVirtual) || ".",
      `.archive-tmp-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    );
    const staged = await this.stageTarExtraction({
      root,
      destVirtual,
      tmpVirtual,
      archiveAbs,
      flavour,
      only,
      mayUnpack,
      openFolders: true,
    }).catch((err: unknown) => this.tarFailed(err, flavour));
    try {
      const entries = await this.mergeTree(staged.stagingAbs, destAbs, staged.folderModes);
      return { dest: destVirtual, entries, totalBytes: staged.totalBytes };
    } finally {
      await removeUnpacked(staged.stagingAbs);
    }
  }

  /**
   * What throws for an entry, by its path in `folderAbs`, that a start or the running server would take for its own. That
   * is a name that a restore works with, right in the home: a start moves and deletes by what it says. And it is the place
   * of anything that only the server may write ({@link systemsOwn}). In any other folder the same names mean nothing. The
   * paths are taken as text, because the merge follows no link below the folder.
   */
  private async refusalFor(folderAbs: string): Promise<(paths: Iterable<string>) => void> {
    const folder = await this.files.realpathAllowingMissing(folderAbs);
    const place = await this.files.placeInHome(folderAbs);
    const isSystems = await systemsOwn(homeRoot(), this.db?.path());
    return (paths) => {
      for (const path of paths) {
        const named = posix.join(place ?? basename(folder), path);
        if (place !== null && isWorkFolder(named)) {
          throw new BadRequestException(
            `Refusing archive entry with a name that only a restore may use in the home folder: ${named}`,
          );
        }
        if (isSystems(join(folder, path))) {
          throw new BadRequestException(`Refusing archive entry in a place that only the system may use: ${named}`);
        }
      }
    };
  }

  /** Say why `tar` failed, in the app's own words. Its own words, with the command and the paths, go to the log. */
  private tarFailed(err: unknown, flavour: TarFlavour): never {
    // Only an error of `execFile` has the command.
    if (typeof (err as { cmd?: unknown }).cmd !== "string") throw err;
    if (isDiskFull(err)) throw fullDisk(err);
    logger.warn(`tar failed: ${forTheLog(err)}`);
    const { killed, code } = err as { killed?: boolean; code?: unknown };
    if (killed && code !== "ERR_CHILD_PROCESS_STDIO_MAXBUFFER") {
      throw new RequestTimeoutException(`Decompressing took too long (over ${TAR_TIMEOUT_MS / 1000} s)`);
    }
    const kind = TAR_NAMES[flavour];
    throw new BadRequestException(`The ${kind} file is damaged or not ${kind}`);
  }

  /**
   * Steps (a)–(c) of the hardened tar path, stopping **before** anything is moved
   * into place. Returns the staging directory for the caller to inspect and to
   * clean up.
   *
   * This exists so backup and restore's restore can reuse the guards rather than
   * re-implement them: restore needs the verified tree in hand so it can swap it
   * in atomically with a rollback, which `extractTar`'s merge step cannot give it.
   * Splitting the method is real reuse — a second copy of a traversal check is a
   * second place for it to rot.
   *
   * The defaults are Extract's, right for an archive a user found somewhere. A
   * restore of a whole home passes its own `maxTotalBytes` (the free disk),
   * `maxEntries`, `timeoutMs` and `keepLinks`.
   *
   * With `keepLinks` a link comes back as a link, wherever it points: a home holds
   * links to system files and to files that are gone. It is never followed. So the
   * names are checked as text, not against what lies in the home today, and a file
   * with several names passes when all of them are in the tree.
   *
   * What `tar` writes stays in the staging folder because of the names alone, checked
   * before it starts: {@link refuseUnsafeEntries}.
   *
   * A choice with a {@link PATTERN_LETTER} in it can't be left to `tar`. Then the whole archive is unpacked into a
   * folder beside the staging folder, only the chosen entries go on, and the rest is gone before the check of the tree.
   *
   * With `openFolders` an archive may hold folders that their owner can't write into. In the staging folder they and
   * the ones above them are open to the owner alone, because Linux moves no read-only folder into another one. The
   * caller gives them their modes, `folderModes`, once they lie in their place: the deepest first.
   *
   * With `keepModes` every file and folder has the mode that the archive holds for it. Without it the umask takes its
   * part off, as `tar` in a shell does. `-p` is the option for that, and GNU's `tar` needs no more. busybox's accepts it
   * and lets the umask take its part off all the same: {@link giveListedModes}.
   */
  async stageTarExtraction(opts: {
    root: string;
    /** Jail context the member names are resolved against. */
    destVirtual: string;
    /** Where to stage, relative to the root. Created fresh; caller removes it. */
    tmpVirtual: string;
    archiveAbs: string;
    flavour: TarFlavour;
    only?: Set<string>;
    /** Throws for a path that may not come out of the archive. It gets every one that will, before anything is written. */
    mayUnpack?: (paths: Iterable<string>) => void;
    maxTotalBytes?: number;
    maxEntries?: number;
    timeoutMs?: number;
    keepLinks?: boolean;
    openFolders?: boolean;
    keepModes?: boolean;
  }): Promise<{
    stagingAbs: string;
    members: string[];
    totalBytes: number;
    folderModes: ReadonlyMap<string, number>;
  }> {
    const { root, destVirtual, tmpVirtual, archiveAbs, flavour, only } = opts;
    const { keepLinks = false, openFolders = false, keepModes = false } = opts;
    const maxEntries = opts.maxEntries ?? MAX_ENTRIES();
    const maxTotalBytes = opts.maxTotalBytes ?? MAX_TOTAL_BYTES();
    const timeout = opts.timeoutMs ?? TAR_TIMEOUT_MS;
    const flag = this.tarFlag(flavour);
    const { lines, entries } = await readTarListing(archiveAbs, flag, {
      timeout,
      maxBytes: TAR_LISTING_MAX_BYTES,
      maxEntries,
    });
    const members = lines.filter((l) => l.length > 0);

    if (!keepLinks) for (const member of members) await this.resolveEntry(root, destVirtual, "", member);
    refuseUnsafeEntries(entries, maxEntries);
    if (only) {
      const declared = new Set(members);
      for (const wanted of only) {
        if (!declared.has(wanted)) {
          throw new BadRequestException(`That archive does not contain an entry named ${wanted}`);
        }
      }
    }

    if (opts.mayUnpack) {
      const chosen = only && new Set([...only].map(entryPath));
      const paths = entries.map(({ name }) => entryPath(name));
      opts.mayUnpack(chosen ? paths.filter((path) => isAtOrBelow(path, chosen)) : paths);
    }

    const picked = only && [...only].some((name) => PATTERN_LETTER.test(name)) ? only : undefined;
    if (picked) this.refuseTooLargeToPickFrom(entries, maxTotalBytes);

    const { abs: stagingAbs } = await this.files.resolveSafe(root, tmpVirtual);
    const { abs: unpackedAbs } = picked ? await this.files.resolveSafe(root, `${tmpVirtual}-all`) : { abs: stagingAbs };
    await fs.mkdir(stagingAbs, { recursive: true });

    try {
      await fs.mkdir(unpackedAbs, { recursive: true });
      let folderModes = openFolders
        ? await this.makeClosedFolders(unpackedAbs, entries, picked ? undefined : only, keepModes)
        : new Map<string, number>();
      const takenOff = keepModes ? 0o777 & ~(await fs.stat(unpackedAbs)).mode : 0;
      const extractArgs = [
        `-x${flag}f`,
        archiveAbs,
        "-C",
        unpackedAbs,
        "--no-same-owner",
        ...(keepModes ? ["-p"] : []),
        ...(only && !picked ? ["--", ...members.filter((m) => only.has(m))] : []),
      ];
      await execFileAsync("tar", extractArgs, {
        timeout,
        env: childEnv(),
      });
      // GNU tar has given these their modes by now, and the archive's own folder too.
      if (openFolders) {
        for (const path of ["", ...parentsFirst(folderModes.keys())]) await openFolder(join(unpackedAbs, path));
      }
      if (takenOff !== 0) await this.giveListedModes(unpackedAbs, entries, takenOff, folderModes);
      if (picked) {
        const moved = await this.moveChosen(unpackedAbs, stagingAbs, picked);
        folderModes = new Map([...folderModes].filter(([path]) => isAtOrBelow(path, moved)));
        await removeUnpacked(unpackedAbs);
      }

      const totalBytes = await this.verifyExtractedTree(stagingAbs, { maxTotalBytes, maxEntries, keepLinks });
      return { stagingAbs, members, totalBytes, folderModes };
    } catch (err) {
      await removeUnpacked(unpackedAbs);
      await removeUnpacked(stagingAbs);
      throw err;
    }
  }

  /**
   * Make the folders that their owner couldn't write into, before `tar` does. busybox's gives a folder its mode when it
   * makes it, and then can't put anything into it. A folder that is there already it leaves as it is.
   *
   * Returns the mode that `tar` would give each: the listed one, without what the umask takes off a new folder unless
   * the modes are kept.
   */
  private async makeClosedFolders(
    toAbs: string,
    entries: readonly TarEntry[],
    only: ReadonlySet<string> | undefined,
    keepModes: boolean,
  ): Promise<Map<string, number>> {
    const folders = entries.filter((entry) => entry.kind === "folder");
    if (closedFolders(folders.map(({ name, mode }) => ({ path: entryPath(name), mode }))).size === 0) return new Map();
    const onDisk = await readerOfListedNames();
    const chosen = only && new Set([...only].map((name) => entryPath(onDisk(name))));
    const listed = folders
      .map(({ name, mode }) => ({ path: entryPath(onDisk(name)), mode }))
      .filter(({ path }) => !chosen || isAtOrBelow(path, chosen));
    const closed = closedFolders(listed);
    const { mode: ofANewFolder } = await fs.stat(toAbs);
    for (const path of parentsFirst(closed.keys())) await fs.mkdir(join(toAbs, path), { mode: OWNER_ONLY });
    // A folder that no entry names has no mode to keep. It gets a new one's.
    const kept = new Set(keepModes ? listed.map(({ path }) => path) : []);
    return new Map([...closed].map(([path, mode]) => [path, kept.has(path) ? mode : mode & ofANewFolder]));
  }

  /**
   * Give what `tar` unpacked into `inAbs` the modes that the archive lists, where the umask took something off. The
   * folders in `later` get theirs from the caller. Nothing lies below a link of the archive, or it would have been
   * refused, so no path here leads out of `inAbs`.
   */
  private async giveListedModes(
    inAbs: string,
    entries: readonly TarEntry[],
    takenOff: number,
    later: ReadonlyMap<string, number>,
  ): Promise<void> {
    const withModes = entries.filter(({ kind }) => kind !== "link" && kind !== "second name");
    if (!withModes.some(({ mode }) => (mode & takenOff) !== 0)) return;
    const onDisk = await readerOfListedNames();
    // Of two entries for one path the later one is on the disk.
    const listed = new Map(withModes.map(({ name, mode }) => [entryPath(onDisk(name)), mode]));
    for (const [path, mode] of listed) {
      if (path === "" || later.has(path) || (mode & takenOff) === 0) continue;
      const abs = join(inAbs, path);
      const made = await fs.lstat(abs).catch(() => null);
      if (!made || made.isSymbolicLink() || (made.mode & 0o777) === mode) continue;
      await fs.chmod(abs, (made.mode & 0o7000) | mode);
    }
  }

  /** The whole archive is unpacked for such a choice, so all of it has to stay under the cap. */
  private refuseTooLargeToPickFrom(entries: readonly TarEntry[], maxTotalBytes: number): void {
    const total = entries.reduce((sum, entry) => sum + entry.size, 0);
    if (total >= maxTotalBytes) {
      throw new PayloadTooLargeException(`Archive uncompresses past the size cap (max ${maxTotalBytes} bytes)`);
    }
  }

  /**
   * Move the chosen entries, each with what is below it, out of a whole unpacked archive. The folders above them are
   * made as `tar` makes one that wasn't asked for. The names were checked before `tar` ran, so they work as paths.
   * Returns the paths it moved.
   */
  private async moveChosen(fromAbs: string, toAbs: string, chosen: ReadonlySet<string>): Promise<Set<string>> {
    const onDisk = await readerOfListedNames();
    const paths = [...chosen].map((name) => ({ name, path: entryPath(onDisk(name)) }));
    const moved = new Set<string>();
    // A folder comes before what is in it.
    for (const { name, path } of paths.sort((a, b) => a.path.length - b.path.length)) {
      if (isAtOrBelow(path, moved)) continue;
      moved.add(path);
      await fs.mkdir(dirname(join(toAbs, path)), { recursive: true });
      await fs.rename(join(fromAbs, path), join(toAbs, path)).catch((err: NodeJS.ErrnoException) => {
        if (err.code !== "ENOENT") throw err;
        throw new BadRequestException(`That archive does not contain an entry named ${name}`);
      });
    }
    return moved;
  }

  /**
   * Recursively walk `rootAbs` (an already-extracted temp tree). Rejects any
   * symlink whose realpath escapes `rootAbs`, unless links are kept as they are,
   * and enforces the total-bytes cap against the real on-disk sizes. Returns the
   * total bytes.
   */
  private async verifyExtractedTree(
    rootAbs: string,
    { maxTotalBytes, maxEntries, keepLinks }: { maxTotalBytes: number; maxEntries: number; keepLinks: boolean },
  ): Promise<number> {
    const realRoot = await fs.realpath(rootAbs);
    /** For each file with several names, how many are still to be found in the tree. */
    const namesLeft = new Map<string, bigint>();
    let total = 0;
    let count = 0;
    const addBytes = (size: number): void => {
      total += size;
      if (total >= maxTotalBytes) {
        throw new PayloadTooLargeException(`Archive uncompresses past the size cap (max ${maxTotalBytes} bytes)`);
      }
    };
    const walk = async (absDir: string): Promise<void> => {
      const dirents = await fs.readdir(absDir, { withFileTypes: true });
      for (const d of dirents) {
        const abs = join(absDir, d.name);
        if (++count > maxEntries) {
          throw new PayloadTooLargeException(`Archive has too many entries (max ${maxEntries})`);
        }
        if (keepLinks && !d.isDirectory()) {
          const st = await fs.lstat(abs, { bigint: true });
          const file = `${st.dev}:${st.ino}`;
          if (st.isFile() && !namesLeft.has(file)) addBytes(Number(st.size));
          if (st.nlink > 1n) namesLeft.set(file, (namesLeft.get(file) ?? st.nlink) - 1n);
          continue;
        }
        if (d.isSymbolicLink()) {
          let realTarget: string;
          try {
            realTarget = await fs.realpath(abs);
          } catch {
            const target = await fs.readlink(abs);
            throw new BadRequestException(`Refusing symlink entry pointing outside the archive: ${target}`);
          }
          if (realTarget !== realRoot && !realTarget.startsWith(realRoot + sep)) {
            throw new BadRequestException("Refusing symlink entry that escapes the extraction directory");
          }
          continue;
        }
        if (d.isDirectory()) {
          await walk(abs);
        } else if (d.isFile()) {
          const st = await fs.stat(abs);
          if (st.nlink > 1) {
            throw new BadRequestException(
              "Refusing hardlink entry in archive (shares an inode outside the extraction directory)",
            );
          }
          addBytes(st.size);
        }
      }
    };
    await walk(rootAbs);
    if ([...namesLeft.values()].some((left) => left !== 0n)) {
      throw new BadRequestException("Refusing hardlink entry in archive (the file has another name outside it)");
    }
    return total;
  }

  /**
   * Move the staged tree into `toAbs`, file by file. Returns the file count.
   *
   * It used to `rm -rf` each top-level destination entry and rename the staged
   * one into its place, so extracting an archive into a folder that already
   * held its `project/` deleted every edit and every new file inside it, with
   * no prompt and no Trash. Now an existing directory is merged
   * into, a same-path file is replaced by `rename` (atomic), and nothing that
   * the archive does not contain is touched.
   *
   * At the end the folders in `folderModes` get their modes, the deepest first: a closed folder keeps its owner out
   * too. A folder that was here before keeps the mode it has.
   */
  private async mergeTree(
    fromAbs: string,
    toAbs: string,
    folderModes: ReadonlyMap<string, number> = new Map(),
  ): Promise<number> {
    let files = 0;
    const movedIn = new Set<string>();
    const merge = async (from: string, to: string): Promise<void> => {
      for (const d of await fs.readdir(from, { withFileTypes: true })) {
        const src = join(from, d.name);
        const dst = join(to, d.name);
        const existing = await fs.lstat(dst).catch(() => null);
        if (d.isDirectory()) {
          if (existing?.isDirectory()) {
            await merge(src, dst);
            continue;
          }
          files += await countFiles(src);
          if (existing) await fs.rm(dst);
          await fs.rename(src, dst);
          movedIn.add(relative(toAbs, dst));
          continue;
        }
        if (existing?.isDirectory()) {
          throw new ConflictException(
            `"${d.name}" is a folder here, but a file in the archive; nothing under it was changed`,
          );
        }
        await fs.rename(src, dst);
        files++;
      }
    };
    const countFiles = async (abs: string): Promise<number> => {
      let n = 0;
      for (const d of await fs.readdir(abs, { withFileTypes: true })) {
        n += d.isDirectory() ? await countFiles(join(abs, d.name)) : 1;
      }
      return n;
    };
    try {
      await merge(fromAbs, toAbs);
    } finally {
      for (const path of parentsFirst(folderModes.keys()).reverse()) {
        if (isAtOrBelow(path, movedIn)) await giveMode(join(toAbs, path), folderModes.get(path) ?? OWNER_ONLY);
      }
    }
    return files;
  }

  /**
   * `wanted`, or the first of `wanted (2)`, `wanted (3)`… that does not exist —
   * the Trash's naming convention, so a second extraction sits beside the
   * first instead of on top of it.
   */
  private async freeDest(root: string, wanted: string): Promise<string> {
    for (let n = 1; ; n++) {
      const candidate = n === 1 ? wanted : `${wanted} (${n})`;
      const { abs } = await this.files.resolveSafe(root, candidate);
      const taken = await fs.lstat(abs).then(
        () => true,
        () => false,
      );
      if (!taken) return candidate;
    }
  }

  /**
   * Unpack one `.gz`, `.xz` or `.bz2` file (no tar inside) to one file beside
   * it, or in `dest`, named without the suffix — `notes.txt.gz` → `notes.txt`,
   * or `notes (2).txt` when that is taken. The compressed file stays, as
   * Windows' "Extract" and `gunzip -k` leave it.
   *
   * The bytes are decompressed into a fresh hidden staging file in the target
   * folder (opened `wx`, so not over anything, a symlink included), counted on
   * the way through: past the size cap the decompressor is stopped and the
   * staging file removed, so a bomb leaves nothing. Only a complete file is
   * placed, with a hard link that fails over anything already at the name —
   * the name is claimed by the link itself, so nothing can take it between a
   * check and the write. The folder must still be the one checked once the
   * file is in, or the file is taken back out.
   */
  private async extractLone(
    root: string,
    path: string,
    archiveAbs: string,
    kind: LoneFlavour,
    dest: string | undefined,
    only: Set<string> | undefined,
  ): Promise<ExtractResult> {
    const name = this.loneName(path);
    if (only && (only.size !== 1 || !only.has(name))) {
      const [wanted] = [...only].filter((n) => n !== name);
      throw new BadRequestException(`That archive does not contain an entry named ${wanted ?? name}`);
    }

    const parent = posix.dirname(path);
    const folderVirtual = dest ?? (parent === "." ? "" : parent);
    const { abs: folderAbs } = await this.files.resolveSafe(root, folderVirtual);
    (await this.refusalFor(folderAbs))([name]);
    let notMade: unknown;
    const made = await fs.mkdir(folderAbs, { recursive: true }).catch((err: unknown) => {
      notMade = err;
      return undefined;
    });
    const folder = await fs.stat(folderAbs).catch(() => null);
    if (!folder?.isDirectory()) {
      const readOnly = await this.readOnlyFolder(notMade, archiveAbs);
      throw readOnly ?? new BadRequestException(`Not a folder: ${folderVirtual || "/"}`);
    }
    const realFolder = await fs.realpath(folderAbs);
    await this.sweepStaged(realFolder);

    const staged = join(realFolder, `.extract-${randomUUID()}.part`);
    let created = false;
    let ok = false;
    let handle: fs.FileHandle | undefined;
    let writer: fs.FileHandle | undefined;
    try {
      writer = await diskFull(() => fs.open(staged, "wx"));
      const out = writer.createWriteStream();
      created = true;
      handle = await fs.open(staged, "r");

      const totalBytes = await this.decompressInto(archiveAbs, kind, out).catch((err: unknown) => {
        out.destroy();
        throw err;
      });
      const placed = await diskFull(() => this.placeNumbered(staged, realFolder, name));
      if ((await fs.realpath(realFolder).catch(() => null)) !== realFolder) {
        const ours = await handle.stat();
        const there = await fs.lstat(join(realFolder, placed)).catch(() => null);
        if (there?.ino === ours.ino && there.dev === ours.dev) {
          await fs.rm(join(realFolder, placed), { force: true });
        }
        throw new BadRequestException("The folder changed while extracting");
      }
      ok = true;
      return {
        dest: folderVirtual ? posix.join(folderVirtual, placed) : placed,
        entries: 1,
        totalBytes,
      };
    } catch (err) {
      // The error has the real folder's name, and the person may have chosen a link to it.
      const refused = (err as { path?: unknown }).path === staged;
      throw (refused ? await this.saysReadOnly(folderAbs, err) : null) ?? err;
    } finally {
      if (created) await fs.rm(staged, { force: true });
      await writer?.close().catch(() => undefined);
      await handle?.close().catch(() => undefined);
      if (!ok && made !== undefined) await removeMade(folderAbs, made);
    }
  }

  /** Remove staged files an old crash left in `folder`. A recent one may be in use. */
  private async sweepStaged(folder: string): Promise<void> {
    try {
      for (const name of await fs.readdir(folder)) {
        if (!STAGED_NAME.test(name)) continue;
        const abs = join(folder, name);
        const stat = await fs.lstat(abs).catch(() => null);
        if (stat?.isFile() && Date.now() - stat.mtimeMs > STALE_STAGED_MS) {
          await fs.rm(abs, { force: true });
        }
      }
    } catch {
      // A folder that can't be listed is the unpack's own error to report.
    }
  }

  /**
   * Link `staged` in as `name`, or the first free `numberedName` after it.
   * `link` fails with EEXIST over anything at the name, a dangling symlink
   * included, where a rename would replace it; a file system without hard
   * links gets an exclusive copy instead. Returns the name it took.
   */
  private async placeNumbered(staged: string, folder: string, name: string): Promise<string> {
    for (let n = 1; n <= MAX_ENTRIES(); n++) {
      const candidate = numberedName(name, n);
      const target = join(folder, candidate);
      try {
        await fs.link(staged, target).catch((err: NodeJS.ErrnoException) => {
          if (!NO_HARD_LINKS.has(err.code ?? "")) throw err;
          return fs.copyFile(staged, target, fsConstants.COPYFILE_EXCL);
        });
        return candidate;
      } catch (err) {
        const code = (err as NodeJS.ErrnoException).code;
        if (code === "ENAMETOOLONG") {
          throw new BadRequestException(
            `The name ${candidate.slice(0, 60)}… is too long to number: rename the archive first`,
          );
        }
        if (code !== "EEXIST") throw err;
      }
    }
    throw new ConflictException(`Too many files named like ${name} here`);
  }

  /** The output name for a lone compressed file at `path`, or a 400. */
  private loneName(path: string): string {
    const name = loneOutputName(basename(path));
    if (!name) {
      throw new BadRequestException(`Cannot name the file inside ${basename(path)}: rename it first`);
    }
    return name;
  }

  /**
   * Decompress the whole file into `sink`, refusing past the size cap.
   * Resolves the byte count. The cap is the one on a single archive entry and
   * on a whole extraction (the smaller of the two), on bytes actually
   * produced: a gzip's trailer size is modulo 4 GiB and anyone can write it,
   * and xz and bzip2 need not declare a size at all. The zip path's ratio cap
   * isn't applied: it bounds a pre-allocation driven by a zip header, which a
   * stream doesn't make, and honest xz and bzip2 files pass 2000:1.
   */
  private async decompressInto(archiveAbs: string, kind: LoneFlavour, sink: Writable): Promise<number> {
    const cap = Math.min(MAX_ENTRY_BYTES(), MAX_TOTAL_BYTES());
    let total = 0;
    const counter = new Transform({
      transform(chunk: Buffer, _enc, done) {
        total += chunk.length;
        if (total > cap) {
          done(new PayloadTooLargeException(`Archive uncompresses past the size cap (max ${cap} bytes)`));
        } else done(null, chunk);
      },
    });
    await diskFull(() => this.decompress(archiveAbs, kind, counter, sink));
    return total;
  }

  /**
   * The first `bytes` of the decompressed stream, or all of it when shorter.
   * Stops the decompressor once it has them.
   */
  private async peekDecompressed(archiveAbs: string, kind: LoneFlavour, bytes: number): Promise<Buffer> {
    const chunks: Buffer[] = [];
    let have = 0;
    const sink = new Writable({
      write(chunk: Buffer, _enc, done) {
        chunks.push(chunk);
        have += chunk.length;
        done(have >= bytes ? new PeekDone() : null);
      },
    });
    const pass = new Transform({
      transform(chunk: Buffer, _enc, done) {
        done(null, chunk);
      },
    });
    try {
      await this.decompress(archiveAbs, kind, pass, sink);
    } catch (err) {
      if (!(err instanceof PeekDone)) throw err;
    }
    return Buffer.concat(chunks).subarray(0, bytes);
  }

  /**
   * Run `kind`'s decompressor over the file into `through` then `sink`.
   *
   * gzip is Node's own zlib (multi-member files included). xz and bzip2 are
   * the image's busybox `xzcat` and `bzcat` (both applets ship in Alpine's
   * busybox, checked in the running image), spawned with no shell and no
   * argv: the file is the child's stdin, so its name is never parsed. A
   * failure anywhere kills the child and waits for it to exit, so none is
   * left behind; a child that can't start is a 500 saying so, a non-zero exit
   * a 400 (the file is damaged), and the module's tar timeout bounds the lot.
   */
  private async decompress(archiveAbs: string, kind: LoneFlavour, through: Transform, sink: Writable): Promise<void> {
    await this.loneSlot.acquire();
    try {
      await this.decompressNow(archiveAbs, kind, through, sink);
    } finally {
      this.loneSlot.release();
    }
  }

  private async decompressNow(
    archiveAbs: string,
    kind: LoneFlavour,
    through: Transform,
    sink: Writable,
  ): Promise<void> {
    const signal = AbortSignal.timeout(TAR_TIMEOUT_MS);
    const late = (): never => {
      throw new RequestTimeoutException(`Decompressing took too long (over ${TAR_TIMEOUT_MS / 1000} s)`);
    };
    const damaged = () => new BadRequestException(`The ${kind} file is damaged or not ${kind}`);

    if (kind === "gz") {
      try {
        await pipeline(createReadStream(archiveAbs), createGunzip(), through, sink, { signal });
      } catch (err) {
        if (signal.aborted) late();
        if (err instanceof HttpException || err instanceof PeekDone) throw err;
        if (String((err as NodeJS.ErrnoException).code).startsWith("Z_")) {
          throw damaged();
        }
        throw err;
      }
      return;
    }

    const command = this.decompressorCommand(kind);
    const unavailable = () =>
      new InternalServerErrorException(`Cannot unpack ${kind} files here: ${command} is not available`);
    const input = await fs.open(archiveAbs, "r");
    try {
      const child = spawn(command, [], {
        stdio: [input.fd, "pipe", "pipe"],
        env: childEnv(),
      });
      let startError: Error | null = null;
      child.on("error", (err) => {
        startError = err;
      });
      const exited = new Promise<number | null>((resolve) => child.on("close", (code) => resolve(code)));
      required(child.stderr, "the unpack process's stderr").resume();

      try {
        await pipeline(required(child.stdout, "the unpack process's stdout"), through, sink, { signal });
      } catch (err) {
        child.kill("SIGKILL");
        await exited;
        if (startError) throw unavailable();
        if (signal.aborted) late();
        throw err;
      }
      const code = await exited;
      if (startError) throw unavailable();
      if (code !== 0) throw damaged();
    } finally {
      await input.close();
    }
  }

  /** The program that decompresses `kind` to stdout. A seam for the tests. */
  protected decompressorCommand(kind: Exclude<LoneFlavour, "gz">): string {
    return kind === "xz" ? "xzcat" : "bzcat";
  }

  /** Which compressor wrote this file, from its first bytes; null for none. */
  private async sniffCompression(abs: string): Promise<LoneFlavour | null> {
    const fh = await fs.open(abs, "r");
    const head = Buffer.alloc(6);
    try {
      await fh.read(head, 0, 6, 0);
    } finally {
      await fh.close();
    }
    if (head[0] === 0x1f && head[1] === 0x8b) return "gz";
    if (head.equals(Buffer.from([0xfd, 0x37, 0x7a, 0x58, 0x5a, 0x00]))) {
      return "xz";
    }
    if (head.subarray(0, 3).toString("latin1") === "BZh") return "bz2";
    return null;
  }

  /**
   * Create an archive. It is never made onto a link, whose target it would land in.
   *
   * `ArchiveFormat` is `'zip' | 'targz'` and the DTO pins it with `@IsIn`, so
   * `.tar.xz` cannot be requested — which is correct rather than an oversight:
   * Alpine's busybox has **no `xz` applet** (`# CONFIG_XZ is not set`), only
   * `unxz`/`xzcat`, and busybox tar creates by exec'ing a separate compressor. A
   * `-cJf` would fail at exec time with a message about `xz` that says nothing
   * about the real cause. `.tar.bz2` creation *would* work (`CONFIG_BZIP2=y`) but
   * is not offered either: gzip and zip already cover the cases, and every extra
   * creatable format is another combination to keep tested for no user gain.
   * Extraction, where the user has no choice about the format, supports all four.
   */
  async compress(root: string, paths: string[], dest: string, format: ArchiveFormat): Promise<CompressResult> {
    const { rootDir } = await this.files.resolveSafe(root, "");
    const { abs: destAbs } = await this.files.resolveSafe(root, dest);
    if ((await fs.lstat(destAbs).catch(() => null))?.isSymbolicLink()) {
      throw new BadRequestException(`"${basename(destAbs)}" is a link. Choose another name for the archive.`);
    }

    const sources: { abs: string; rel: string }[] = [];
    for (const p of paths) {
      const { abs } = await this.files.resolveSafe(root, p);
      if (!(await this.exists(abs))) {
        throw new NotFoundException(`Not found: ${p}`);
      }
      sources.push({ abs, rel: relative(rootDir, abs) });
    }

    const folder = dirname(destAbs);
    await makeFolders(folder).catch(async (err: unknown) => {
      throw (await this.readOnlyFolder(err)) ?? err;
    });
    // Asked before the work: `tar` would answer with an exit code and words of its own.
    if (!(await this.exists(destAbs))) {
      await fs.access(folder, fsConstants.W_OK).catch(async (err: unknown) => {
        const readOnly = await this.saysReadOnly(folder, err);
        if (readOnly) throw readOnly;
      });
    }

    if (format === "zip") {
      return this.compressZip(sources, destAbs);
    }
    return this.compressTarGz(rootDir, sources, destAbs);
  }

  private async compressZip(sources: { abs: string; rel: string }[], destAbs: string): Promise<CompressResult> {
    const files: { abs: string; name: string; mtime: Date; size: number }[] = [];
    let bytes = 0;

    const addFile = async (abs: string, name: string): Promise<void> => {
      const st = await fs.stat(abs);
      bytes += st.size;
      files.push({ abs, name, mtime: st.mtime, size: st.size });
      if (files.length > MAX_ENTRIES()) {
        throw new PayloadTooLargeException(`Too many files to compress (max ${MAX_ENTRIES()})`);
      }
      if (bytes > MAX_TOTAL_BYTES()) {
        throw new PayloadTooLargeException(`Selection is too large to compress (max ${MAX_TOTAL_BYTES()} bytes)`);
      }
    };

    const addDir = async (abs: string, prefix: string): Promise<void> => {
      const dirents = await fs.readdir(abs, { withFileTypes: true });
      for (const d of dirents) {
        if (d.isSymbolicLink()) continue;
        const childAbs = join(abs, d.name);
        const childName = posix.join(prefix, d.name);
        if (d.isDirectory()) await addDir(childAbs, childName);
        else if (d.isFile()) await addFile(childAbs, childName);
      }
    };

    for (const s of sources) {
      const st = await fs.lstat(s.abs);
      if (st.isSymbolicLink()) continue;
      const name = basename(s.rel);
      if (st.isDirectory()) await addDir(s.abs, name);
      else await addFile(s.abs, name);
    }

    const writer = new ZipWriter(destAbs);
    try {
      type File = (typeof files)[number];
      const ahead = new Map<number, Promise<{ crc: number; size: number; deflated: Buffer }>>();
      const prepare = async (f: File) => {
        const raw = await fs.readFile(f.abs);
        return { crc: crc32(raw), size: raw.length, deflated: await deflateRawAsync(raw, { level: DEFLATE_LEVEL }) };
      };
      let next = 0;
      for (const [i, f] of files.entries()) {
        for (; next < files.length && next < i + ZIP_DEFLATE_AHEAD; next++) {
          const file = files[next];
          if (!file || file.size > ZIP_SMALL_FILE_BYTES) continue;
          const prepared = prepare(file);
          prepared.catch(() => undefined);
          ahead.set(next, prepared);
        }
        const ready = ahead.get(i);
        ahead.delete(i);
        if (ready) {
          const r = await ready;
          await writer.addDeflated(f.name, f.mtime, r.crc, r.size, r.deflated);
        } else {
          await writer.addFile(f.name, f.abs, f.mtime);
        }
      }
      await writer.finish();
    } catch (err) {
      writer.abort();
      await fs.rm(destAbs, { force: true });
      throw err;
    }
    return { dest: relative(dirname(destAbs), destAbs), entries: files.length, bytes };
  }

  private async compressTarGz(
    rootDir: string,
    sources: { abs: string; rel: string }[],
    destAbs: string,
  ): Promise<CompressResult> {
    const rels = sources.map((s) => s.rel);
    // `--` keeps a name that starts with a dash from being read as an option. GNU tar also reads
    // backslashes in a name as escapes unless told not to; busybox has no such option to take.
    await execFileAsync("tar", ["-czf", destAbs, "-C", rootDir, "--no-same-owner", "--", ...rels], {
      timeout: TAR_TIMEOUT_MS,
      env: { ...childEnv(), LC_ALL: "C", TAR_OPTIONS: "--no-unquote" },
    }).catch((err: { code?: unknown; stderr: string }) => {
      if (!onlyChangedMeanwhile(err.code, err.stderr)) throw err;
    });
    let files = 0;
    await eachLineOfTar(["-tzf", destAbs], { timeout: TAR_TIMEOUT_MS }, (line) => {
      if (line && !line.endsWith("/")) files++;
    });
    const st = await fs.stat(destAbs);
    return { dest: basename(destAbs), entries: files, bytes: st.size };
  }

  /**
   * THE per-entry jail check. Rejects absolute names and any lexical `..`
   * segment up front (belt-and-suspenders), then joins the (normalised) entry
   * name to the destination and runs it through `resolveSafe`, which enforces
   * the lexical + realpath containment jail. Returns the safe absolute path.
   */
  private async resolveEntry(root: string, destVirtual: string, _destAbs: string, entryName: string): Promise<string> {
    const segs = entrySegments(entryName);
    const virtual = segs.length === 0 ? destVirtual : posix.join(destVirtual, ...segs);
    const { abs } = await this.files.resolveSafe(root, virtual);
    return abs;
  }

  /**
   * Which archive this is, and how tar should be told to read it.
   *
   * **Verified against the shipped image rather than assumed** — the brief calls
   * this out as the class of guess that broke `ps` and `git`. Docker pulls are
   * blocked from this environment, so the check was done the way the media player playlist and codecs work cleared
   * `--no-same-owner`: from busybox's own source and Alpine's build config
   * (`aports@3.22-stable main/busybox/busyboxconfig`, cross-checked on 3.21).
   *
   * The answer is **asymmetric**, which is exactly why guessing would have been
   * wrong in one direction or the other:
   *
   * | format      | read / list | create |
   * |-------------|-------------|--------|
   * | .tar        | yes         | yes    |
   * | .tar.gz/.tgz| yes         | yes    |
   * | .tar.bz2    | yes         | yes    |
   * | .tar.xz     | **yes**     | **no** |
   *
   * Reading uses busybox's *built-in* decompressors: `CONFIG_FEATURE_SEAMLESS_GZ`,
   * `_BZ2`, `_XZ` and `_LZMA` are all `=y`. Creating is different — busybox tar
   * `vfork`s and `execlp`s a separate compressor applet (`archival/tar.c:573-621`),
   * and Alpine sets `CONFIG_BZIP2=y`, `CONFIG_GZIP=y`, but
   * **`# CONFIG_XZ is not set`** (only `unxz`/`xzcat` exist). So `tar -cJf` would
   * fail to exec `xz`. `.tar.xz` is therefore offered for extraction only, and
   * {@link compress} refuses to create one with a message that says why.
   *
   * A name ending in plain `.gz`, `.xz` or `.bz2` is read by content: its
   * first bytes say which compressor wrote it (`1f 8b`, `fd 37 7a 58 5a 00`,
   * `BZh`), and the first 512 decompressed bytes whether a tar is inside
   * (`ustar` at offset 257). A tar inside is a tarball like any `.tar.gz`;
   * anything else is one compressed file ({@link extractLone}). The zip and
   * tar suffixes above are taken as they always were.
   */
  private async detectFormat(path: string, archiveAbs: string): Promise<TarFlavour | "zip" | LoneFlavour> {
    const bySuffix = this.formatBySuffix(path);
    if (bySuffix) return bySuffix;
    if (!LONE_SUFFIX.test(path)) {
      throw new BadRequestException(
        "Unsupported archive format (expected .zip, .tar, .tar.gz, .tgz, .tar.bz2, .tar.xz, .gz, .xz or .bz2)",
      );
    }
    const kind = await this.sniffCompression(archiveAbs);
    if (!kind) {
      throw new BadRequestException(`${basename(path)} is not a gzip, xz or bzip2 file`);
    }
    const head = await this.peekDecompressed(archiveAbs, kind, 512);
    const tar = head.subarray(257, 262).toString("latin1") === "ustar";
    return tar ? TAR_OF[kind] : kind;
  }

  /** The zip and tar formats, by name alone; null for any other name. */
  private formatBySuffix(path: string): TarFlavour | "zip" | null {
    const lower = path.toLowerCase();
    if (lower.endsWith(".zip")) return "zip";
    if (lower.endsWith(".tar.gz") || lower.endsWith(".tgz")) return "targz";
    if (lower.endsWith(".tar.bz2") || lower.endsWith(".tbz2") || lower.endsWith(".tbz")) {
      return "tarbz2";
    }
    if (lower.endsWith(".tar.xz") || lower.endsWith(".txz")) return "tarxz";
    if (lower.endsWith(".tar")) return "tar";
    return null;
  }

  /**
   * The single-letter tar flag for a flavour.
   *
   * `-a` (autodetect by extension) is deliberately NOT used even though busybox
   * has `FEATURE_TAR_AUTODETECT=y`: being explicit means the argv says exactly
   * what will happen, and a future image without autodetect cannot change the
   * meaning of a call silently.
   */
  private tarFlag(flavour: TarFlavour): string {
    switch (flavour) {
      case "targz":
        return "z";
      case "tarbz2":
        return "j";
      case "tarxz":
        return "J";
      default:
        return "";
    }
  }

  private deriveDest(path: string): string {
    const dir = dirname(path);
    const base = deriveName(basename(path));
    return dir === "." ? base : posix.join(dir, base);
  }

  private async statFile(abs: string): Promise<Stats> {
    let stat: Stats;
    try {
      stat = await fs.stat(abs);
    } catch {
      throw new NotFoundException("Archive not found");
    }
    if (stat.isDirectory()) {
      throw new BadRequestException("Path is a directory, not an archive");
    }
    if (!stat.isFile()) {
      throw new BadRequestException("Path is not a regular file");
    }
    return stat;
  }

  private async exists(abs: string): Promise<boolean> {
    try {
      await fs.stat(abs);
      return true;
    } catch {
      return false;
    }
  }
}
