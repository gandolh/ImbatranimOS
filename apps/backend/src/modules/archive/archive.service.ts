import { required } from "../../lib/required";
import {
  BadRequestException,
  ConflictException,
  HttpException,
  Injectable,
  InternalServerErrorException,
  NotFoundException,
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
import { openZipEntry, readZipDirectory, ZipFormatError } from "./zip-reader";
import { DEFLATE_LEVEL, ZipWriter } from "./zip-writer";
import { FilesService } from "../files/files.service";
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
const TAR_MAX_BUFFER = Number(process.env.ARCHIVE_TAR_MAX_BUFFER) || 32 * 1024 * 1024;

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
const NO_HARD_LINKS: ReadonlySet<string> = new Set(["EPERM", "ENOTSUP", "EOPNOTSUPP", "EXDEV"]);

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

export function loneOutputName(archiveName: string): string | null {
  const name = archiveName.replace(LONE_SUFFIX, "");
  return name === "" || name === "." || name === ".." ? null : name;
}

export function numberedName(name: string, n: number): string {
  if (n === 1) return name;
  const dot = name.lastIndexOf(".");
  return dot > 0 ? `${name.slice(0, dot)} (${n})${name.slice(dot)}` : `${name} (${n})`;
}

function deriveName(fileName: string): string {
  const base = fileName.replace(/\.(zip|tgz|tbz2?|txz|tar\.gz|tar\.bz2|tar\.xz|tar|gz|xz|bz2)$/i, "");
  return base === "." || base === ".." ? "" : base;
}

const isLone = (format: string): format is LoneFlavour => format === "gz" || format === "xz" || format === "bz2";

async function diskFull<T>(op: () => Promise<T>): Promise<T> {
  try {
    return await op();
  } catch (err) {
    const code = (err as NodeJS.ErrnoException).code;
    if (code === "ENOSPC" || code === "EDQUOT") {
      throw new ServiceUnavailableException("The disk is full — free some space and try again.");
    }
    throw err;
  }
}

const JOB_TTL_MS = 5 * 60 * 1000;
const MAX_JOBS = 50;

export function decodeEntryName(bytes: Uint8Array, utf8Flag: boolean): { name: string; repaired: boolean } {
  const strict = new TextDecoder("utf-8", { fatal: true });
  try {
    return { name: strict.decode(bytes), repaired: false };
  } catch {
    const lossy = new TextDecoder("utf-8", { fatal: false }).decode(bytes);
    void utf8Flag;
    return { name: lossy, repaired: true };
  }
}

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

  constructor(private readonly files: FilesService) {}

  private readonly jobs = new Map<string, { job: ArchiveJob; startedAt: number }>();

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
    const refused: { name: string; reason: string }[] = [];
    for (const entry of raw.entries) {
      try {
        await this.resolveEntry(root, destVirtual, "", entry.name);
        entries.push(entry);
      } catch (err) {
        refused.push({
          name: entry.name,
          reason: err instanceof Error ? err.message : "refused",
        });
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

  private async listZip(archiveAbs: string): Promise<{
    entries: ArchiveEntry[];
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
    let encrypted = false;
    for (const e of directory.entries) {
      if ((e.flags & 0x1) !== 0) encrypted = true;
      const { name, repaired } = decodeEntryName(e.nameBytes, (e.flags & 0x800) !== 0);
      entries.push({
        name,
        size: e.size,
        compressedSize: e.compressedSizeIsZip64 ? null : e.compressedSize,
        directory: name.endsWith("/"),
        modified: dosDateToIso(e.dosDate, e.dosTime),
        nameRepaired: repaired,
      });
    }
    return { entries, encrypted, truncated: declared > total };
  }

  private async listTar(
    archiveAbs: string,
    flavour: TarFlavour,
  ): Promise<{
    entries: ArchiveEntry[];
    encrypted: boolean;
    truncated: boolean;
  }> {
    const flag = this.tarFlag(flavour);
    const { stdout } = await execFileAsync("tar", [`-tv${flag}f`, archiveAbs], {
      timeout: TAR_TIMEOUT_MS,
      env: childEnv(),
      maxBuffer: TAR_MAX_BUFFER,
    });
    const lines = stdout.split("\n").filter((l) => l.trim().length > 0);
    const truncated = lines.length > MAX_ENTRIES();
    const entries: ArchiveEntry[] = [];
    for (const line of lines.slice(0, MAX_ENTRIES())) {
      entries.push(parseTarListLine(line));
    }
    return { entries, encrypted: false, truncated };
  }

  async extract(root: string, path: string, dest?: string, entries?: string[]): Promise<ExtractResult> {
    const only = entries && entries.length > 0 ? new Set(entries) : undefined;
    const { abs: archiveAbs } = await this.files.resolveSafe(root, path);
    const stat = await this.statFile(archiveAbs);
    if (stat.size > MAX_ARCHIVE_BYTES()) {
      throw new PayloadTooLargeException(`Archive is too large to extract (max ${MAX_ARCHIVE_BYTES()} bytes)`);
    }

    const format = await this.detectFormat(path, archiveAbs);
    if (isLone(format)) {
      return this.extractLone(root, path, archiveAbs, format, dest, only);
    }

    if (dest === undefined && !deriveName(basename(path))) {
      throw new BadRequestException(`Can't name a folder for ${basename(path)}: rename it first`);
    }
    const destVirtual = dest ?? (await this.freeDest(root, this.deriveDest(path)));
    const { abs: destAbs } = await this.files.resolveSafe(root, destVirtual);

    await fs.mkdir(destAbs, { recursive: true });

    if (format === "zip") {
      return this.extractZip(root, destVirtual, destAbs, archiveAbs, only);
    }
    return this.extractTar(root, destVirtual, destAbs, archiveAbs, format, only);
  }

  private async extractZip(
    root: string,
    destVirtual: string,
    destAbs: string,
    archiveAbs: string,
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
    const byName = new Map(directory.entries.map((e) => [e.name, e] as const));
    const names = [...byName.keys()];

    const absByName = new Map<string, string>();
    for (const name of names) {
      absByName.set(name, await this.resolveEntry(root, destVirtual, destAbs, name));
    }
    if (only) {
      for (const wanted of only) {
        if (!byName.has(wanted)) {
          throw new BadRequestException(`That archive does not contain an entry named ${wanted}`);
        }
      }
    }

    const tmpVirtual = join(
      dirname(destVirtual) || ".",
      `.archive-tmp-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    );
    const { abs: stagingAbs } = await this.files.resolveSafe(root, tmpVirtual);
    await fs.mkdir(stagingAbs, { recursive: true });
    try {
      let fileCount = 0;
      let actualTotal = 0;
      const extractOne = async (name: string): Promise<void> => {
        const rel = relative(destAbs, required(absByName.get(name), name));
        if (!rel) return;
        const target = join(stagingAbs, rel);
        if (name.endsWith("/")) {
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
          await pipeline(
            await openZipEntry(archiveAbs, required(byName.get(name), name)),
            counted,
            createWriteStream(target),
          );
        } catch (err) {
          if (err instanceof PayloadTooLargeException) throw err;
          throw new BadRequestException("Corrupt or unreadable zip archive");
        }
        fileCount++;
      };
      const wanted = names.filter((name) => !only || only.has(name));
      let next = 0;
      const failures: Error[] = [];
      const worker = async (): Promise<void> => {
        while (failures.length === 0 && next < wanted.length) {
          const name = wanted[next++] as string;
          try {
            await extractOne(name);
          } catch (err) {
            failures.push(err instanceof Error ? err : new BadRequestException("Corrupt or unreadable zip archive"));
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

  private async extractTar(
    root: string,
    destVirtual: string,
    destAbs: string,
    archiveAbs: string,
    flavour: TarFlavour,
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
    });
    try {
      const entries = await this.mergeTree(staged.stagingAbs, destAbs);
      return { dest: destVirtual, entries, totalBytes: staged.totalBytes };
    } finally {
      await fs.rm(staged.stagingAbs, { recursive: true, force: true });
    }
  }

  async stageTarExtraction(opts: {
    root: string;
    destVirtual: string;
    tmpVirtual: string;
    archiveAbs: string;
    flavour: TarFlavour;
    only?: Set<string>;
    maxTotalBytes?: number;
  }): Promise<{ stagingAbs: string; members: string[]; totalBytes: number }> {
    const { root, destVirtual, tmpVirtual, archiveAbs, flavour, only } = opts;
    const flag = this.tarFlag(flavour);
    const listArgs = [`-t${flag}f`, archiveAbs];
    const { stdout } = await execFileAsync("tar", listArgs, {
      timeout: TAR_TIMEOUT_MS,
      env: childEnv(),
      maxBuffer: TAR_MAX_BUFFER,
    });
    const members = stdout.split("\n").filter((l) => l.length > 0);

    if (members.length > MAX_ENTRIES()) {
      throw new PayloadTooLargeException(`Archive has too many entries (max ${MAX_ENTRIES()})`);
    }

    for (const member of members) {
      await this.resolveEntry(root, destVirtual, "", member);
    }
    if (only) {
      const declared = new Set(members);
      for (const wanted of only) {
        if (!declared.has(wanted)) {
          throw new BadRequestException(`That archive does not contain an entry named ${wanted}`);
        }
      }
    }

    const { abs: stagingAbs } = await this.files.resolveSafe(root, tmpVirtual);
    await fs.mkdir(stagingAbs, { recursive: true });

    try {
      const extractArgs = [
        `-x${flag}f`,
        archiveAbs,
        "-C",
        stagingAbs,
        "--no-same-owner",
        ...(only ? ["--", ...members.filter((m) => only.has(m))] : []),
      ];
      await execFileAsync("tar", extractArgs, {
        timeout: TAR_TIMEOUT_MS,
        env: childEnv(),
      });

      const totalBytes = await this.verifyExtractedTree(stagingAbs, opts.maxTotalBytes);
      return { stagingAbs, members, totalBytes };
    } catch (err) {
      await fs.rm(stagingAbs, { recursive: true, force: true });
      throw err;
    }
  }

  private async verifyExtractedTree(rootAbs: string, maxTotalBytes = MAX_TOTAL_BYTES()): Promise<number> {
    const realRoot = await fs.realpath(rootAbs);
    let total = 0;
    let count = 0;
    const walk = async (absDir: string): Promise<void> => {
      const dirents = await fs.readdir(absDir, { withFileTypes: true });
      for (const d of dirents) {
        const abs = join(absDir, d.name);
        if (++count > MAX_ENTRIES()) {
          throw new PayloadTooLargeException(`Archive has too many entries (max ${MAX_ENTRIES()})`);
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
          total += st.size;
          if (total >= maxTotalBytes) {
            throw new PayloadTooLargeException(`Archive uncompresses past the size cap (max ${maxTotalBytes} bytes)`);
          }
        }
      }
    };
    await walk(rootAbs);
    return total;
  }

  private async mergeTree(fromAbs: string, toAbs: string): Promise<number> {
    let files = 0;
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
    await merge(fromAbs, toAbs);
    return files;
  }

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

    const parent = posix.dirname(path.replace(/\\/g, "/"));
    const folderVirtual = dest ?? (parent === "." ? "" : parent);
    const { abs: folderAbs } = await this.files.resolveSafe(root, folderVirtual);
    const made = await fs.mkdir(folderAbs, { recursive: true }).catch(() => undefined);
    const folder = await fs.stat(folderAbs).catch(() => null);
    if (!folder?.isDirectory()) {
      throw new BadRequestException(`Not a folder: ${folderVirtual || "/"}`);
    }
    const realFolder = await fs.realpath(folderAbs);
    await this.sweepStaged(realFolder);

    const staged = join(realFolder, `.extract-${randomUUID()}.part`);
    let created = false;
    let ok = false;
    let handle: fs.FileHandle | undefined;
    try {
      const writer = await diskFull(() => fs.open(staged, "wx"));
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
    } finally {
      if (created) await fs.rm(staged, { force: true });
      await handle?.close().catch(() => undefined);
      if (!ok && made !== undefined) await removeMade(folderAbs, made);
    }
  }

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

  private loneName(path: string): string {
    const name = loneOutputName(basename(path));
    if (!name) {
      throw new BadRequestException(`Can't name the file inside ${basename(path)}: rename it first`);
    }
    return name;
  }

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
      new InternalServerErrorException(`Can't unpack ${kind} files here: ${command} is not available`);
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

  protected decompressorCommand(kind: Exclude<LoneFlavour, "gz">): string {
    return kind === "xz" ? "xzcat" : "bzcat";
  }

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

  async compress(root: string, paths: string[], dest: string, format: ArchiveFormat): Promise<CompressResult> {
    const { rootDir } = await this.files.resolveSafe(root, "");
    const { abs: destAbs } = await this.files.resolveSafe(root, dest);

    const sources: { abs: string; rel: string }[] = [];
    for (const p of paths) {
      const { abs } = await this.files.resolveSafe(root, p);
      if (!(await this.exists(abs))) {
        throw new NotFoundException(`Not found: ${p}`);
      }
      sources.push({ abs, rel: relative(rootDir, abs) });
    }

    await fs.mkdir(dirname(destAbs), { recursive: true });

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
    await execFileAsync("tar", ["-czf", destAbs, "-C", rootDir, "--no-same-owner", ...rels], {
      timeout: TAR_TIMEOUT_MS,
      env: childEnv(),
    });
    const { stdout } = await execFileAsync("tar", ["-tzf", destAbs], {
      timeout: TAR_TIMEOUT_MS,
      env: childEnv(),
      maxBuffer: TAR_MAX_BUFFER,
    });
    const members = stdout.split("\n").filter((l) => l && !l.endsWith("/"));
    const st = await fs.stat(destAbs);
    return { dest: basename(destAbs), entries: members.length, bytes: st.size };
  }

  private async resolveEntry(root: string, destVirtual: string, _destAbs: string, entryName: string): Promise<string> {
    const name = entryName.replace(/\/+$/, "");
    if (name.length === 0) {
      const { abs } = await this.files.resolveSafe(root, destVirtual);
      return abs;
    }
    if (name.includes("\0")) {
      throw new BadRequestException("Invalid entry name (NUL byte)");
    }
    if (/^([/\\]|[a-zA-Z]:)/.test(name)) {
      throw new BadRequestException(`Refusing absolute archive entry: ${name}`);
    }
    const segs = name.split(/[/\\]+/);
    if (segs.some((s) => s === "..")) {
      throw new BadRequestException(`Refusing archive entry that escapes the destination: ${name}`);
    }
    const virtual = posix.join(destVirtual, ...segs);
    const { abs } = await this.files.resolveSafe(root, virtual);
    return abs;
  }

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
