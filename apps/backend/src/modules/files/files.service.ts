import { required } from "../../lib/required";
import {
  ConflictException,
  Injectable,
  NotFoundException,
  BadRequestException,
  Optional,
  PayloadTooLargeException,
  ServiceUnavailableException,
} from "@nestjs/common";
import { join, resolve, relative, basename, dirname, sep } from "path";
import * as fs from "fs/promises";
import { constants as fsConstants, createReadStream, lstatSync, readFileSync, statSync } from "fs";
import type { Dirent, Stats } from "fs";
import * as os from "os";
import { randomUUID } from "crypto";
import type { Readable } from "stream";

import type { AppIdentity } from "../app-identity/app-identity.types";
import type { ModeOp } from "../app-identity/mode-store.service";
import { addOnlyRefusal, FileAccess, type Access } from "./file-access";

const MAX_TEXT_FILE_BYTES = Number(process.env.FILES_MAX_TEXT_BYTES) || 5 * 1024 * 1024;

export function versionOf(stat: Pick<Stats, "mtimeMs" | "size">): string {
  return `${Math.trunc(stat.mtimeMs)}-${stat.size}`;
}

const STAT_BATCH = 256;

const nextTurn = () => new Promise<void>((done) => setImmediate(done));

function entryOf(name: string, path: string, stat: Stats, target: Stats | null): FileEntry {
  const link = stat.isSymbolicLink();
  const shown = link && target ? target : stat;
  return {
    name,
    path,
    type: link && !target ? "file" : shown.isDirectory() ? "directory" : "file",
    size: shown.size,
    modifiedAt: stat.mtime.toISOString(),
    createdAt: stat.ctime.toISOString(),
    mode: (stat.mode & 0o777).toString(8).padStart(3, "0"),
    isSymlink: link,
    version: versionOf(shown),
  };
}

const NO_HARD_LINKS: ReadonlySet<string> = new Set(["EPERM", "ENOTSUP", "EOPNOTSUPP", "EXDEV"]);

function nameTaken(current: string | null): ConflictException {
  return new ConflictException({
    statusCode: 409,
    error: "Conflict",
    code: "NAME_TAKEN",
    message: "That name is taken: pick another",
    current,
  });
}

export interface FileEntry {
  name: string;
  path: string;
  type: "file" | "directory";
  size: number;
  modifiedAt: string;
  createdAt: string;
  mode: string;
  isSymlink: boolean;
  version: string;
}

export interface SearchMatch {
  line: number;
  text: string;
}

export interface SearchHit {
  name: string;
  path: string;
  type: "file" | "directory";
  matches?: SearchMatch[];
}

export interface DirSize {
  bytes: number;
  files: number;
  directories: number;
  truncated: boolean;
}

async function withDiskSpaceCheck<T>(op: () => Promise<T>): Promise<T> {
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

export interface SearchResult {
  items: SearchHit[];
  truncated: boolean;
}

const SEARCH_SKIP_DIRS = new Set(["node_modules", ".git"]);

const SEARCH_READS_PER_YIELD = 64;

export function quickMiss(needle: string): ((buf: Buffer) => boolean) | null {
  if (!/^[\x20-\x7e]+$/.test(needle)) return null;
  const re = new RegExp(needle.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "i");
  return (buf) => !re.test(buf.toString("latin1"));
}

function notesRoot(): string {
  return resolve(process.env.NOTES_DIR || resolve(process.cwd(), "data/notes"));
}

export interface Located {
  rootDir: string;
  abs: string;
  key: string;
}

@Injectable()
export class FilesService {
  constructor(@Optional() private readonly access?: FileAccess) {}

  private homeRoot(): string {
    return resolve(process.env.FILES_ROOT || os.homedir());
  }

  private getRootDir(root: string): string {
    if (root === "home") return this.homeRoot();
    if (root === "notes") return notesRoot();
    throw new BadRequestException(`Unknown root: ${root}`);
  }

  private fullyDecode(input: string): string {
    let prev = input;
    for (let i = 0; i < 6; i++) {
      let next: string;
      try {
        next = decodeURIComponent(prev);
      } catch {
        return prev;
      }
      if (next === prev) return next;
      if (!this.revealsTraversalChar(prev, next)) return prev;
      prev = next;
    }
    return prev;
  }

  private revealsTraversalChar(before: string, after: string): boolean {
    const dotdot = /(?:^|[/\\])\.\.(?:[/\\]|$)/;
    const sep = /[/\\]/;
    return (
      (sep.test(after) && !sep.test(before)) ||
      (dotdot.test(after) && !dotdot.test(before)) ||
      (after.includes("\0") && !before.includes("\0"))
    );
  }

  private async realpathAllowingMissing(p: string): Promise<string> {
    const missing: string[] = [];
    let current = p;
    for (;;) {
      try {
        const real = await fs.realpath(current);
        return missing.length ? resolve(real, ...missing.slice().reverse()) : real;
      } catch (e) {
        if ((e as NodeJS.ErrnoException).code !== "ENOENT") throw e;
        const parent = dirname(current);
        if (parent === current) return p;
        missing.push(basename(current));
        current = parent;
      }
    }
  }

  async resolveSafe(root: string, virtualPath = ""): Promise<Located> {
    const rootDir = this.getRootDir(root);
    let vp = this.fullyDecode(virtualPath ?? "");
    if (vp.includes("\0")) throw new BadRequestException("Invalid path");
    vp = vp.replace(/^[/\\]+/, "");
    const abs = resolve(rootDir, vp);

    if (abs !== rootDir && !abs.startsWith(rootDir + sep)) {
      throw new BadRequestException("Path traversal detected");
    }

    const realRoot = await this.realpathAllowingMissing(rootDir);
    const realTarget = await this.realpathAllowingMissing(abs);
    if (realTarget !== realRoot && !realTarget.startsWith(realRoot + sep)) {
      throw new BadRequestException("Path traversal detected");
    }

    return { rootDir, abs, key: join(rootDir, relative(realRoot, realTarget)) };
  }

  async resolveSafeNoFollow(root: string, virtualPath = ""): Promise<Located> {
    const rootDir = this.getRootDir(root);
    let vp = this.fullyDecode(virtualPath ?? "");
    if (vp.includes("\0")) throw new BadRequestException("Invalid path");
    vp = vp.replace(/^[/\\]+/, "");
    const abs = resolve(rootDir, vp);

    if (abs !== rootDir && !abs.startsWith(rootDir + sep)) {
      throw new BadRequestException("Path traversal detected");
    }
    if (abs === rootDir) return { rootDir, abs, key: rootDir };

    const realRoot = await this.realpathAllowingMissing(rootDir);
    const realParent = await this.realpathAllowingMissing(dirname(abs));
    if (realParent !== realRoot && !realParent.startsWith(realRoot + sep)) {
      throw new BadRequestException("Path traversal detected");
    }
    return {
      rootDir,
      abs,
      key: join(rootDir, relative(realRoot, realParent), basename(abs)),
    };
  }

  can(who: AppIdentity | null, op: ModeOp, key: string): Access | null {
    if (who === null) return "user";
    return this.access?.how(who, op, key) ?? null;
  }

  private addOnly(who: AppIdentity | null, key: string): "folder" | "file" | null {
    return this.access?.addOnly(who, key) ?? null;
  }

  assertCan(who: AppIdentity | null, op: ModeOp, key: string, root: string, path: string): Access {
    if (who === null) return "user";
    if (!this.access) {
      throw new Error("The files service was built without its checks");
    }
    return this.access.assert(who, op, key, { root, path });
  }

  async check(
    who: AppIdentity | null,
    op: ModeOp,
    root: string,
    virtualPath: string,
    { follow = true }: { follow?: boolean } = {},
  ): Promise<Located & { access: Access }> {
    const located = follow
      ? await this.resolveSafe(root, virtualPath)
      : await this.resolveSafeNoFollow(root, virtualPath);
    const access = this.assertCan(who, op, located.key, root, virtualPath);
    return { ...located, access };
  }

  private recordMade(who: AppIdentity | null, access: Access, key: string, kind: "file" | "directory"): void {
    this.access?.made(who, access, key, kind);
  }

  forget(key: string): void {
    this.access?.removed(key);
  }

  private async missingFolders(dir: string): Promise<string[]> {
    const missing: string[] = [];
    let at = dir;
    while (!(await this.exists(at))) {
      missing.unshift(at);
      const up = dirname(at);
      if (up === at) break;
      at = up;
    }
    return missing;
  }

  private async checkWrite(
    who: AppIdentity | null,
    located: Located,
    root: string,
    virtualPath: string,
  ): Promise<{ record: () => void; exclusive: boolean }> {
    const { abs, key } = located;
    const existing = await fs.stat(abs).catch(() => null);
    if (existing) {
      if (existing.isDirectory()) {
        this.assertCan(who, "write", key, root, virtualPath);
        throw new BadRequestException("Path is a directory");
      }
      if (this.addOnly(who, key) === "file") {
        throw nameTaken(versionOf(existing));
      }
      this.assertCan(who, "write", key, root, virtualPath);
      return { record: () => undefined, exclusive: false };
    }
    const folders = await this.missingFolders(dirname(abs));
    const keyOf = (p: string) => join(dirname(key), relative(dirname(abs), p));
    const adds = this.addOnly(who, key);
    if (adds === "folder" || (adds === "file" && folders.length > 1)) {
      throw addOnlyRefusal(required(who, "the app"), { root, path: virtualPath });
    }
    let access = this.can(who, "create", key);
    if (access === null && folders.length > 0 && this.can(who, "create", keyOf(folders[0])) === "mode") {
      access = "mode";
    }
    access ??= this.assertCan(who, "create", key, root, virtualPath);
    const made = access;
    return {
      record: () => {
        for (const folder of folders) {
          this.recordMade(who, made, keyOf(folder), "directory");
        }
        this.recordMade(who, made, key, "file");
      },
      exclusive: adds === "file",
    };
  }

  private async exists(p: string): Promise<boolean> {
    try {
      await fs.stat(p);
      return true;
    } catch {
      return false;
    }
  }

  private async toEntry(rootDir: string, absPath: string): Promise<FileEntry> {
    const stat = await fs.lstat(absPath);
    const target = stat.isSymbolicLink() ? await fs.stat(absPath).catch(() => null) : null;
    return entryOf(basename(absPath), relative(rootDir, absPath), stat, target);
  }

  private toEntrySync(absDir: string, relDir: string, name: string): FileEntry | null {
    const absPath = join(absDir, name);
    const stat = lstatSync(absPath, { throwIfNoEntry: false });
    if (!stat) return null;
    let target: Stats | null = null;
    if (stat.isSymbolicLink()) {
      try {
        target = statSync(absPath);
      } catch {
        target = null;
      }
    }
    return entryOf(name, join(relDir, name), stat, target);
  }

  async list(root: string, virtualPath = "", who: AppIdentity | null = null): Promise<FileEntry[]> {
    const { rootDir, abs } = await this.check(who, "list", root, virtualPath);
    if (!(await this.exists(abs))) throw new NotFoundException("Directory not found");
    const stat = await fs.stat(abs);
    if (!stat.isDirectory()) throw new BadRequestException("Not a directory");

    const names = await fs.readdir(abs);
    const relDir = relative(rootDir, abs);
    const out: FileEntry[] = [];
    for (let i = 0; i < names.length; i += STAT_BATCH) {
      if (i > 0) await nextTurn();
      for (const name of names.slice(i, i + STAT_BATCH)) {
        const entry = this.toEntrySync(abs, relDir, name);
        if (entry) out.push(entry);
      }
    }
    return out;
  }

  private searchBounds() {
    return {
      maxResults: Number(process.env.FILES_SEARCH_MAX_RESULTS) || 100,
      maxEntries: Number(process.env.FILES_SEARCH_MAX_ENTRIES) || 20000,
      maxDepth: Number(process.env.FILES_SEARCH_MAX_DEPTH) || 12,
      budgetMs: Number(process.env.FILES_SEARCH_BUDGET_MS) || 3000,
      maxContentBytes: Number(process.env.FILES_SEARCH_MAX_CONTENT_BYTES) || 256 * 1024,
      maxMatchesPerFile: Number(process.env.FILES_SEARCH_MAX_MATCHES) || 5,
      maxMatchChars: Number(process.env.FILES_SEARCH_MAX_MATCH_CHARS) || 200,
    };
  }

  async search(
    root: string,
    query: string,
    opts: { content?: boolean; path?: string; matches?: boolean } = {},
    who: AppIdentity | null = null,
  ): Promise<SearchResult> {
    const { rootDir } = await this.resolveSafe(root, "");
    const { abs: startDir, key: startKey } = await this.check(who, "list", root, opts.path ?? "");
    const keyOf = (abs: string) => join(startKey, relative(startDir, abs));
    const may = (op: ModeOp, abs: string) => this.can(who, op, keyOf(abs)) !== null;

    const needle = query.toLowerCase();
    const wantContent = opts.content === true;
    const wantMatches = wantContent && opts.matches === true;
    const bounds = this.searchBounds();
    const deadline = Date.now() + bounds.budgetMs;

    const items: SearchHit[] = [];
    let scanned = 0;
    let truncated = false;

    if (needle.length === 0) return { items, truncated };

    const capHit = (): boolean => {
      if (items.length >= bounds.maxResults || scanned >= bounds.maxEntries || Date.now() > deadline) {
        truncated = true;
        return true;
      }
      return false;
    };

    let reads = 0;
    const fastNo = quickMiss(needle);
    const walk = async (absDir: string, depth: number): Promise<void> => {
      if (truncated || depth > bounds.maxDepth) return;

      let entries: Dirent[];
      try {
        entries = await fs.readdir(absDir, { withFileTypes: true });
      } catch {
        return;
      }

      for (const entry of entries) {
        if (capHit()) return;

        const name = entry.name;
        if (entry.isSymbolicLink()) continue;

        const isDir = entry.isDirectory();
        if (isDir && (SEARCH_SKIP_DIRS.has(name) || name.startsWith("."))) {
          continue;
        }

        scanned++;
        const abs = join(absDir, name);
        const type: "file" | "directory" = isDir ? "directory" : "file";

        const nameMatched = name.toLowerCase().includes(needle);
        let matched = nameMatched;
        let matches: SearchMatch[] | undefined;
        if (wantContent && entry.isFile() && may("read", abs)) {
          if (++reads % SEARCH_READS_PER_YIELD === 0) await new Promise((r) => setImmediate(r));
          const found = this.contentLines(abs, needle, bounds, fastNo);
          if (found === null) {
            // Unreadable / binary / oversize — no content answer either way.
          } else if (wantMatches) {
            if (found.length > 0) matches = found;
            matched = matched || found.length > 0;
          } else {
            matched = matched || found.length > 0;
          }
        }

        if (matched) {
          items.push({
            name,
            path: relative(rootDir, abs),
            type,
            ...(matches ? { matches } : {}),
          });
          if (capHit()) return;
        }

        if (isDir && may("list", abs)) {
          await walk(abs, depth + 1);
          if (truncated) return;
        }
      }
    };

    await walk(startDir, 0);
    return { items, truncated };
  }

  private contentLines(
    abs: string,
    needle: string,
    bounds: {
      maxContentBytes: number;
      maxMatchesPerFile: number;
      maxMatchChars: number;
    },
    fastNo: ((buf: Buffer) => boolean) | null,
  ): SearchMatch[] | null {
    try {
      const stat = statSync(abs);
      if (!stat.isFile() || stat.size > bounds.maxContentBytes) return null;
      const buf = readFileSync(abs);
      if (buf.subarray(0, 8192).indexOf(0) !== -1) return null;
      if (fastNo?.(buf)) return [];
      const text = buf.toString("utf-8");
      if (!text.toLowerCase().includes(needle)) return [];

      const out: SearchMatch[] = [];
      const lines = text.split("\n");
      for (let i = 0; i < lines.length; i++) {
        if (out.length >= bounds.maxMatchesPerFile) break;
        const line = lines[i];
        if (!line.toLowerCase().includes(needle)) continue;
        const trimmed = line.trim();
        out.push({
          line: i + 1,
          text: trimmed.length > bounds.maxMatchChars ? trimmed.slice(0, bounds.maxMatchChars) : trimmed,
        });
      }
      return out;
    } catch {
      return null;
    }
  }

  async readFile(
    root: string,
    virtualPath: string,
    who: AppIdentity | null = null,
  ): Promise<{ path: string; content: string; version: string }> {
    const { abs } = await this.check(who, "read", root, virtualPath);
    if (!(await this.exists(abs))) throw new NotFoundException("File not found");
    const stat = await fs.stat(abs);
    if (stat.isDirectory()) throw new BadRequestException("Path is a directory");
    if (stat.size > MAX_TEXT_FILE_BYTES) {
      throw new PayloadTooLargeException(
        `File is too large to open as text (max ${MAX_TEXT_FILE_BYTES} bytes); download it instead`,
      );
    }
    const content = await fs.readFile(abs, "utf-8");
    return { path: virtualPath, content, version: versionOf(stat) };
  }

  async statFile(
    root: string,
    virtualPath: string,
    who: AppIdentity | null = null,
  ): Promise<{ abs: string; size: number; version: string }> {
    const { abs } = await this.check(who, "read", root, virtualPath);
    if (!(await this.exists(abs))) throw new NotFoundException("File not found");
    const stat = await fs.stat(abs);
    if (stat.isDirectory()) throw new BadRequestException("Path is a directory");
    return { abs, size: stat.size, version: versionOf(stat) };
  }

  async readFileStream(root: string, virtualPath: string): Promise<Readable> {
    const { abs } = await this.statFile(root, virtualPath);
    return createReadStream(abs);
  }

  openRange(abs: string, start: number, end: number): Readable {
    return createReadStream(abs, { start, end });
  }

  openFile(abs: string): Readable {
    return createReadStream(abs);
  }

  async writeFile(
    root: string,
    virtualPath: string,
    content: string,
    expected?: string,
    who: AppIdentity | null = null,
  ): Promise<FileEntry> {
    const located = await this.resolveSafe(root, virtualPath);
    const { rootDir, abs } = located;
    const { record, exclusive } = await this.checkWrite(who, located, root, virtualPath);
    await this.assertVersion(abs, expected);
    await withDiskSpaceCheck(() => fs.mkdir(dirname(abs), { recursive: true }));
    await this.writeAtomically(
      abs,
      (staged) => fs.writeFile(staged, content, "utf-8"),
      exclusive ? located : undefined,
    );
    record();
    return this.toEntry(rootDir, abs);
  }

  async createFile(root: string, virtualPath: string, content = ""): Promise<FileEntry> {
    const { rootDir, abs } = await this.resolveSafe(root, virtualPath);
    if (await this.exists(abs)) throw new BadRequestException("Already exists");
    await fs.mkdir(dirname(abs), { recursive: true });
    await fs.writeFile(abs, content, "utf-8");
    return this.toEntry(rootDir, abs);
  }

  async uploadFile(
    root: string,
    virtualPath: string,
    tmpPath: string,
    expected?: string,
    who: AppIdentity | null = null,
  ): Promise<FileEntry> {
    try {
      const located = await this.resolveSafe(root, virtualPath);
      const { rootDir, abs } = located;
      const { record, exclusive } = await this.checkWrite(who, located, root, virtualPath);
      await this.assertVersion(abs, expected);
      await withDiskSpaceCheck(async () => {
        await fs.mkdir(dirname(abs), { recursive: true });
      });

      await this.writeAtomically(abs, (staged) => fs.copyFile(tmpPath, staged), exclusive ? located : undefined);
      record();
      return this.toEntry(rootDir, abs);
    } finally {
      await fs.rm(tmpPath, { force: true });
    }
  }

  private async assertVersion(abs: string, expected?: string): Promise<void> {
    if (expected === undefined) return;
    const stat = await fs.stat(abs).catch(() => null);
    const current = stat ? versionOf(stat) : null;
    if (current === expected) return;
    throw new ConflictException({
      statusCode: 409,
      error: "Conflict",
      message: "The file changed on disk since it was opened",
      current,
    });
  }

  private async writeAtomically(
    abs: string,
    write: (stagedPath: string) => Promise<void>,
    exclusive?: Located,
  ): Promise<void> {
    const staged = join(dirname(abs), `.${basename(abs)}.imbatranim-${randomUUID()}.part`);
    if (exclusive) {
      await this.placeNew(exclusive, (to) => write(to), staged);
      return;
    }
    try {
      await withDiskSpaceCheck(() => write(staged));
      const previous = await fs.stat(abs).catch(() => null);
      if (previous) {
        await fs.chmod(staged, previous.mode).catch(() => undefined);
      }
      await withDiskSpaceCheck(() => fs.rename(staged, abs));
    } catch (err) {
      await fs.rm(staged, { force: true });
      throw err;
    }
  }

  private async placeNew(
    located: Located,
    write: (stagedPath: string) => Promise<void>,
    staged = join(dirname(located.abs), `.${basename(located.abs)}.imbatranim-${randomUUID()}.part`),
  ): Promise<void> {
    const { abs } = located;
    const parent = await fs.lstat(dirname(abs));
    if (!parent.isDirectory()) throw new BadRequestException("Not a folder");
    const where = await this.parentAsChecked(located);
    try {
      await withDiskSpaceCheck(() => write(staged));
      await withDiskSpaceCheck(() =>
        fs.link(staged, abs).catch((err: NodeJS.ErrnoException) => {
          if (!NO_HARD_LINKS.has(err.code ?? "")) throw err;
          return fs.copyFile(staged, abs, fsConstants.COPYFILE_EXCL);
        }),
      );
    } catch (err) {
      if ((err as NodeJS.ErrnoException).code === "EEXIST") {
        const there = await fs.stat(abs).catch(() => null);
        throw nameTaken(there ? versionOf(there) : null);
      }
      throw err;
    } finally {
      await fs.rm(staged, { force: true });
    }
    if ((await fs.realpath(dirname(abs)).catch(() => null)) !== where) {
      await fs.rm(abs, { force: true });
      throw new BadRequestException("The folder changed while writing");
    }
  }

  private async parentAsChecked(located: Located): Promise<string> {
    const { rootDir, abs, key } = located;
    const real = await fs.realpath(dirname(abs));
    const realRoot = await fs.realpath(rootDir);
    if (join(rootDir, relative(realRoot, real)) !== dirname(key)) {
      throw new BadRequestException("The folder changed while writing");
    }
    return real;
  }

  async createDirectory(root: string, virtualPath: string, who: AppIdentity | null = null): Promise<FileEntry> {
    const { rootDir, abs, key } = await this.resolveSafe(root, virtualPath);
    const folders = await this.missingFolders(abs);
    const keyOf = (p: string) => join(key, relative(abs, p));
    const accesses: Access[] = [];
    for (const folder of folders) {
      accesses.push(accesses[0] === "mode" ? "mode" : this.assertCan(who, "create", keyOf(folder), root, virtualPath));
      if (this.addOnly(who, keyOf(folder)) === "file") {
        throw addOnlyRefusal(required(who, "the app"), { root, path: virtualPath });
      }
    }
    if (folders.length === 0) {
      this.assertCan(who, "create", key, root, virtualPath);
      throw new BadRequestException("Already exists");
    }
    await withDiskSpaceCheck(() => fs.mkdir(abs, { recursive: true }));
    folders.forEach((folder, i) => this.recordMade(who, accesses[i], keyOf(folder), "directory"));
    return this.toEntry(rootDir, abs);
  }

  async move(root: string, from: string, to: string, who: AppIdentity | null = null): Promise<FileEntry> {
    const { rootDir, abs: absFrom, key: keyFrom } = await this.check(who, "delete", root, from, { follow: false });
    const { abs: absTo, key: keyTo } = await this.check(who, "create", root, to);
    if (this.addOnly(who, keyTo) !== null) {
      throw addOnlyRefusal(required(who, "the app"), { root, path: to });
    }
    if (!(await this.exists(absFrom))) throw new NotFoundException("Source not found");
    if (absTo === absFrom || absTo.startsWith(absFrom + sep)) {
      throw new BadRequestException("Cannot move a folder into itself");
    }
    if (await this.exists(absTo)) throw new BadRequestException("Destination already exists");
    await withDiskSpaceCheck(async () => {
      await fs.mkdir(dirname(absTo), { recursive: true });
      await fs.rename(absFrom, absTo);
    });
    this.access?.moved(keyFrom, keyTo);
    return this.toEntry(rootDir, absTo);
  }

  async copy(root: string, from: string, to: string, who: AppIdentity | null = null): Promise<FileEntry> {
    const located = await this.resolveSafe(root, from);
    const { rootDir, abs: absFrom, key: keyFrom } = located;
    const target = await this.resolveSafe(root, to);
    const { abs: absTo, key: keyTo } = target;
    const source = await fs.stat(absFrom).catch(() => null);
    this.assertCan(who, source?.isDirectory() ? "list" : "read", keyFrom, root, from);
    const access = this.assertCan(who, "create", keyTo, root, to);
    const adds = this.addOnly(who, keyTo);
    if (
      adds === "folder" ||
      (adds === "file" && (source?.isDirectory() || (await this.missingFolders(dirname(absTo))).length > 1))
    ) {
      throw addOnlyRefusal(required(who, "the app"), { root, path: to });
    }
    if (!(await this.exists(absFrom))) throw new NotFoundException("Source not found");
    if (absTo === absFrom || absTo.startsWith(absFrom + sep)) {
      throw new BadRequestException("Cannot copy a folder into itself");
    }
    if (await this.exists(absTo)) throw new BadRequestException("Destination already exists");
    const stat = await fs.stat(absFrom);
    await withDiskSpaceCheck(async () => {
      await fs.mkdir(dirname(absTo), { recursive: true });
      if (stat.isDirectory()) {
        await fs.cp(absFrom, absTo, { recursive: true });
      } else if (adds === "file") {
        await this.placeNew(target, (staged) => fs.copyFile(absFrom, staged));
      } else {
        await fs.copyFile(absFrom, absTo, fsConstants.COPYFILE_EXCL).catch((err: NodeJS.ErrnoException) => {
          if (err.code === "EEXIST") {
            throw new BadRequestException("Destination already exists");
          }
          throw err;
        });
      }
    });
    this.recordMade(who, access, keyTo, stat.isDirectory() ? "directory" : "file");
    if (access === "mode" && stat.isDirectory()) {
      const inside = await fs.readdir(absTo, {
        recursive: true,
        withFileTypes: true,
      });
      const depth = (d: Dirent) => join(d.parentPath, d.name).split(sep).length;
      inside.sort((a, b) => depth(a) - depth(b));
      for (const inner of inside) {
        const at = join(inner.parentPath, inner.name);
        this.recordMade(who, access, join(keyTo, relative(absTo, at)), inner.isDirectory() ? "directory" : "file");
      }
    }
    return this.toEntry(rootDir, absTo);
  }

  async delete(root: string, virtualPath: string, who: AppIdentity | null = null): Promise<void> {
    const { abs, key } = await this.check(who, "delete", root, virtualPath, {
      follow: false,
    });
    let stat: Stats;
    try {
      stat = await fs.lstat(abs);
    } catch {
      throw new NotFoundException("Not found");
    }
    if (stat.isSymbolicLink()) {
      await fs.unlink(abs);
    } else if (stat.isDirectory()) {
      await fs.rm(abs, { recursive: true });
    } else {
      await fs.unlink(abs);
    }
    this.forget(key);
  }

  async stat(root: string, virtualPath: string, who: AppIdentity | null = null): Promise<FileEntry> {
    const { rootDir, abs, key } = await this.resolveSafe(root, virtualPath);
    if (this.can(who, "read", key) === null) {
      this.assertCan(who, "list", key, root, virtualPath);
    }
    if (!(await this.exists(abs))) throw new NotFoundException("Not found");
    return this.toEntry(rootDir, abs);
  }

  async dirSize(root: string, virtualPath = "", who: AppIdentity | null = null): Promise<DirSize> {
    const { abs } = await this.check(who, "list", root, virtualPath);
    const bounds = this.searchBounds();
    const deadline = Date.now() + bounds.budgetMs;

    let bytes = 0;
    let files = 0;
    let directories = 0;
    let entries = 0;
    let truncated = false;

    const walk = async (dir: string, depth: number): Promise<void> => {
      if (truncated) return;
      if (depth > bounds.maxDepth) {
        truncated = true;
        return;
      }
      let dirents: Dirent[];
      try {
        dirents = await fs.readdir(dir, { withFileTypes: true });
      } catch {
        return;
      }
      for (const d of dirents) {
        if (++entries > bounds.maxEntries || Date.now() > deadline) {
          truncated = true;
          return;
        }
        if (d.isSymbolicLink()) continue;
        const full = join(dir, d.name);
        if (d.isDirectory()) {
          directories++;
          await walk(full, depth + 1);
          if (truncated) return;
        } else if (d.isFile()) {
          const stat = lstatSync(full, { throwIfNoEntry: false });
          if (stat) {
            bytes += stat.size;
            files++;
          }
        }
        if (entries % STAT_BATCH === 0) await nextTurn();
      }
    };

    const st = await fs.lstat(abs).catch(() => null);
    if (!st) throw new NotFoundException("Not found");
    if (!st.isDirectory()) {
      return { bytes: st.size, files: 1, directories: 0, truncated: false };
    }
    await walk(abs, 0);
    return { bytes, files, directories, truncated };
  }
}
