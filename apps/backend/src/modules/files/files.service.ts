import { required } from "../../lib/required";
import {
  ConflictException,
  Injectable,
  Logger,
  InternalServerErrorException,
  NotFoundException,
  BadRequestException,
  Optional,
  PayloadTooLargeException,
  ServiceUnavailableException,
} from "@nestjs/common";
import { join, resolve, relative, basename, dirname, sep } from "path";
import * as fs from "fs/promises";
import { isUtf8 } from "buffer";
import { constants as fsConstants, createReadStream, lstatSync, readFileSync, statSync } from "fs";
import type { Dirent, Stats } from "fs";
import * as os from "os";
import { randomUUID } from "crypto";
import type { Readable } from "stream";

import type { AppIdentity } from "../app-identity/app-identity.types";
import type { ModeOp } from "../app-identity/mode-store.service";
import { removeUnpacked } from "./closed-folder";
import { addOnlyRefusal, FileAccess, type Access } from "./file-access";
import { numberedName } from "./numbered-name";

const MAX_TEXT_FILE_BYTES = Number(process.env.FILES_MAX_TEXT_BYTES) || 5 * 1024 * 1024;

/**
 * A cheap "has this file changed" token: the modification time in
 * whole milliseconds and the size. Content hashes would mean reading large
 * files on every listing; two writes inside one millisecond with the same size
 * are the accepted blind spot.
 */
export function versionOf(stat: Pick<Stats, "mtimeMs" | "size">): string {
  return `${Math.trunc(stat.mtimeMs)}-${stat.size}`;
}

const STAT_BATCH = 256;

/** The most bytes Linux takes in the name of one file. */
const MAX_NAME_BYTES = 255;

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

/** What `link` answers where hard links are not to be had. */
export const NO_HARD_LINKS: ReadonlySet<string> = new Set(["EPERM", "ENOTSUP", "EOPNOTSUPP", "EXDEV"]);

/**
 * Where the bytes of `abs` wait beside it until they are all there. A name may have 255 bytes, so only the
 * first 40 characters of the file's go in. `STAGED_NAME` (app-data) tells such a file left by a crash.
 */
function stagedBeside(abs: string): string {
  const start = [...basename(abs)].slice(0, 40).join("");
  return join(dirname(abs), `.${start}.imbatranim-${randomUUID()}.part`);
}

function nameTaken(current: string | null): ConflictException {
  return new ConflictException({
    statusCode: 409,
    error: "Conflict",
    code: "NAME_TAKEN",
    message: "That name is taken. Pick another",
    current,
  });
}

function nameTooLong(): BadRequestException {
  return new BadRequestException("That name is too long. Choose a shorter one.");
}

export interface FileEntry {
  name: string;
  path: string;
  type: "file" | "directory";
  size: number;
  modifiedAt: string;
  /** ctime — POSIX has no true birth time on every filesystem. */
  createdAt: string;
  /** POSIX permission bits as octal, e.g. "644". Display only. */
  mode: string;
  /** True when the entry itself is a symlink (type reflects its target). */
  isSymlink: boolean;
  /** {@link versionOf} the file (its target, for a symlink). Send it back as `expected`. */
  version: string;
}

/** One line inside a file that matched a `content=1` search. */
export interface SearchMatch {
  /** 1-based line number, so it can be handed straight to an editor. */
  line: number;
  /** The line itself, trimmed and length-capped — a preview, not the file. */
  text: string;
}

/** One hit from {@link FilesService.search}. `path` is root-relative. */
export interface SearchHit {
  name: string;
  path: string;
  type: "file" | "directory";
  /**
   * Which lines matched, for a `content=1` search that asked for them
   *. Absent on name-only matches and on every request that did
   * not opt in, so the response stays byte-identical for the command palette
   * and the file manager's search box.
   */
  matches?: SearchMatch[];
}

/** Recursive size of a directory, with the caps that stopped the walk. */
export interface DirSize {
  bytes: number;
  files: number;
  directories: number;
  /** True when an entry/depth/time cap stopped the walk — the number is a floor. */
  truncated: boolean;
}

/**
 * Makes `dir` and each folder missing above it; the first one it made, if any. Something else may have one of their
 * names, such as a link to nothing.
 */
export async function makeFolders(dir: string): Promise<string | undefined> {
  try {
    return await fs.mkdir(dir, { recursive: true });
  } catch (err) {
    if (["ENOENT", "ENOTDIR", "EEXIST"].includes((err as NodeJS.ErrnoException).code ?? "")) {
      throw new BadRequestException("Not a folder");
    }
    throw err;
  }
}

/** Whether `to` is `from` or lies in it, as the two were named or through a link. */
function isInside(from: Located, to: Located): boolean {
  return to.abs === from.abs || to.abs.startsWith(from.abs + sep) || to.key.startsWith(from.key + sep);
}

async function withDiskSpaceCheck<T>(op: () => Promise<T>): Promise<T> {
  try {
    return await op();
  } catch (err) {
    const code = (err as NodeJS.ErrnoException).code;
    if (code === "ENOSPC" || code === "EDQUOT") {
      throw new ServiceUnavailableException("The disk is full. Free some space and try again.");
    }
    throw err;
  }
}

/** The two steps of the Trash an upload needs. The Trash is built on this service, so the route hands it in. */
export interface TrashSteps {
  trash(path: string): Promise<{ id: string }>;
  restore(id: string): Promise<unknown>;
}

export interface SearchResult {
  items: SearchHit[];
  /** True when any bound (results/entries/depth/time) stopped the walk early. */
  truncated: boolean;
}

const SEARCH_SKIP_DIRS = new Set(["node_modules", ".git"]);

const SEARCH_READS_PER_YIELD = 64;

/**
 * For an ASCII needle, a test that rules a file out without decoding it: a case-insensitive search of its bytes
 * read as latin1, ten times cheaper than decoding UTF-8 and lowercasing (5,641 source files: 22 ms against 212,
 * 2026-11-24). True means no match; a file it doesn't rule out gets the exact UTF-8 test. The two can differ only
 * for text that spells a letter with a sign whose lowercase is ASCII (the Kelvin sign), which the exact test
 * matches and this does not. Null for a needle with any other character.
 */
export function quickMiss(needle: string): ((buf: Buffer) => boolean) | null {
  if (!/^[\x20-\x7e]+$/.test(needle)) return null;
  const re = new RegExp(needle.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "i");
  return (buf) => !re.test(buf.toString("latin1"));
}

function notesRoot(): string {
  return resolve(process.env.NOTES_DIR || resolve(process.cwd(), "data/notes"));
}

/** A path resolved inside a root: where it is, and the key its modes and grants are kept under. */
export interface Located {
  rootDir: string;
  /** The jailed path, as named (a link in it is not followed). */
  abs: string;
  /**
   * The absolute path the modes and grants check: the real path of the
   * target (its parent's, for a call that acts on a link itself), under the
   * root as configured, so a link inside the home can't lead past a check.
   */
  key: string;
}

/**
 * The jailed file API, with the caller checked.
 *
 * Every method a route calls takes the calling app last: null (the default)
 * is the user, who may do anything in the jail; an app may do what its modes
 * allow (its own folders) and what its running copy was given (see
 * {@link FileAccess}). The OS's own callers (archives, backups, git) leave it
 * out and act as the user.
 */
@Injectable()
export class FilesService {
  private readonly logger = new Logger(FilesService.name);

  /**
   * The checks are optional only so the OS's own users can build the service
   * by hand (`new FilesService()` in their specs): without them, any call that
   * names an app is refused rather than let through.
   */
  constructor(@Optional() private readonly access?: FileAccess) {}

  /**
   * The real home root: FILES_ROOT env override, else the process user's home
   * dir. In the container this IS /home/imbatranim. Resolved per-call so an
   * env change (tests) takes effect without a module reload.
   */
  private homeRoot(): string {
    return resolve(process.env.FILES_ROOT || os.homedir());
  }

  /** Resolve a root name to an absolute directory. Throws if unknown. */
  private getRootDir(root: string): string {
    if (root === "home") return this.homeRoot();
    if (root === "notes") return notesRoot();
    throw new BadRequestException(`Unknown root: ${root}`);
  }

  /**
   * The path a caller named, under a root and not above it. The name is taken as it is: a route has decoded
   * it once, so a `%` or a backslash in it is a letter of the file's name. Only leading slashes are cut, so
   * that an absolute path starts at the root too.
   */
  private lexical(rootDir: string, virtualPath: string): string {
    if (virtualPath.includes("\0")) throw new BadRequestException("Invalid path");
    const abs = resolve(rootDir, virtualPath.replace(/^\/+/, ""));
    if (abs !== rootDir && !abs.startsWith(rootDir + sep)) {
      throw new BadRequestException("Path traversal detected");
    }
    return abs;
  }

  /**
   * realpath that tolerates a not-yet-existing leaf, or one named below a plain
   * file: walks up to the nearest existing ancestor, canonicalises THAT (following symlinks), then re-appends
   * the missing (symlink-free, because non-existent) tail. This is what makes
   * the jail symlink-proof for create/upload/mkdir targets.
   *
   * A name that is too long for the disk is refused here, so every action says the
   * same. In a folder that is missing too, the disk answers only that it is missing.
   */
  private async realpathAllowingMissing(p: string): Promise<string> {
    const missing: string[] = [];
    let current = p;
    for (;;) {
      try {
        const real = await fs.realpath(current);
        return missing.length ? resolve(real, ...missing.slice().reverse()) : real;
      } catch (e) {
        const { code } = e as NodeJS.ErrnoException;
        const name = basename(current);
        if (code === "ENAMETOOLONG" || Buffer.byteLength(name) > MAX_NAME_BYTES) throw nameTooLong();
        if (code !== "ENOENT" && code !== "ENOTDIR") throw e;
        const parent = dirname(current);
        if (parent === current) return p;
        missing.push(name);
        current = parent;
      }
    }
  }

  /**
   * Resolve a root-relative virtual path to an absolute, jailed host path.
   *
   * Defence in depth:
   *  1. Reject NUL bytes.
   *  2. Strip leading slashes so the path is always root-relative
   *     (an absolute input can never re-root the resolve).
   *  3. Lexical jail: the resolved path must equal the root or sit under
   *     `root + sep` — kills `../` escapes.
   *  4. Symlink jail: realpath both the root and the target (or its nearest
   *     existing ancestor) and re-verify containment — kills symlink escapes.
   */
  async resolveSafe(root: string, virtualPath = ""): Promise<Located> {
    const rootDir = this.getRootDir(root);
    const abs = this.lexical(rootDir, virtualPath);

    const realRoot = await this.realpathAllowingMissing(rootDir);
    const realTarget = await this.realpathAllowingMissing(abs);
    if (realTarget !== realRoot && !realTarget.startsWith(realRoot + sep)) {
      throw new BadRequestException("Path traversal detected");
    }

    return { rootDir, abs, key: join(rootDir, relative(realRoot, realTarget)) };
  }

  /**
   * Like {@link resolveSafe}, but validates realpath containment on the PARENT
   * directory only and never follows a symlink AT the leaf.
   *
   * `resolveSafe` realpaths the leaf, which follows a symlink there — so a
   * broken link (its target ENOENTs) reads as "not found" (404) and a link
   * pointing out of the jail reads as an escape (400). Both mean the UI can
   * never remove such a link. Operations that act on the link ITSELF
   * (delete/trash/rename) resolve through this instead: the parent chain must still sit
   * inside the jail (symlink-proof), but the leaf is taken lexically so it can
   * be `lstat`/`unlink`ed as the link it is, never its target.
   */
  async resolveSafeNoFollow(root: string, virtualPath = ""): Promise<Located> {
    const rootDir = this.getRootDir(root);
    const abs = this.lexical(rootDir, virtualPath);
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

  /** Where `abs` really lies in the home, links on the way followed: "" for the home itself, null for a place elsewhere. */
  async placeInHome(abs: string): Promise<string | null> {
    const home = await this.realpathAllowingMissing(this.homeRoot());
    const place = relative(home, await this.realpathAllowingMissing(abs));
    return place === ".." || place.startsWith(`..${sep}`) ? null : place;
  }

  /** Why `who` may do `op` to `key`, or null. The user always may. */
  can(who: AppIdentity | null, op: ModeOp, key: string): Access | null {
    if (who === null) return "user";
    return this.access?.how(who, op, key) ?? null;
  }

  /**
   * When `who` may make something at `key` only because it was given an
   * `assets/` folder to add to: what it may make there (see
   * `FileAccess.addOnly`). Null for everyone else.
   */
  private addOnly(who: AppIdentity | null, key: string): "folder" | "file" | null {
    return this.access?.addOnly(who, key) ?? null;
  }

  /** {@link can}, refusing with a 403 that names the path as `who` gave it. */
  assertCan(who: AppIdentity | null, op: ModeOp, key: string, root: string, path: string): Access {
    if (who === null) return "user";
    if (!this.access) {
      throw new Error("The files service was built without its checks");
    }
    return this.access.assert(who, op, key, { root, path });
  }

  /** Resolve a path and check `who` may do `op` to it; the key it was checked under. */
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

  /** Record what `who` just made at `key` (see `FileAccess.made`). */
  private recordMade(who: AppIdentity | null, access: Access, key: string, kind: "file" | "directory"): void {
    this.access?.made(who, access, key, kind);
  }

  /** Forget the modes kept for a path that went away (deleted, trashed). */
  forget(key: string): void {
    this.access?.removed(key);
  }

  /**
   * The folders between `dir`'s nearest existing ancestor and `dir`, which a
   * write is about to make, outermost first. Each is checked as a `create`
   * when the write is allowed by the app's own modes; one it was given
   * carries the folders the owner typed with the file.
   */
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

  /**
   * Check, then record, the write of a file at `abs`: `write` over one that
   * is there, `create` (and each missing folder above it) for a new one.
   * Returns the record to make once the bytes are in place, and whether the
   * file must be placed only if nothing is there by then: a caller that may
   * make it but not write over it (an app adding to an `assets/` folder) is
   * never let replace a file that appeared since this check.
   *
   * An app that was given a place to add files to but may not write over
   * one there, asking for a name that is taken, is answered 409 with the
   * file's version: the name is the app's to change.
   */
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

  /** What is at `p` itself: a link whose target is gone counts, unlike in {@link exists}. */
  private async entryAt(p: string): Promise<Stats | null> {
    return fs.lstat(p).catch(() => null);
  }

  private async toEntry(rootDir: string, absPath: string): Promise<FileEntry> {
    const stat = await fs.lstat(absPath);
    const target = stat.isSymbolicLink() ? await fs.stat(absPath).catch(() => null) : null;
    return entryOf(basename(absPath), relative(rootDir, absPath), stat, target);
  }

  /**
   * {@link toEntry} for one entry of a listing, synchronously (see {@link STAT_BATCH}),
   * with its path in the root given. Null when the entry vanished since `readdir`.
   */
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
    // Below a plain file is "Not a directory" too: the save dialog takes a 404 as a name it may write.
    const stat = await fs.stat(abs).catch((err: NodeJS.ErrnoException) => {
      if (err.code === "ENOTDIR") return null;
      throw new NotFoundException("Directory not found");
    });
    if (!stat?.isDirectory()) throw new BadRequestException("Not a directory");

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

  /**
   * Bounds for the search walk. Read per-call (not module-level consts) so tests
   * can dial them down via env without a module reload — the same idiom as
   * {@link FilesService.homeRoot}. Defaults keep a single search from walking the
   * whole disk or stalling the event loop.
   */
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

  /**
   * Jailed, bounded, live filename/content search under a root.
   *
   * Jail: the root is resolved through {@link resolveSafe} (lexical + symlink
   * containment). The walk starts at that real root and only ever `join`s
   * dirent names onto the current dir — no `..`, and symlinks are never
   * followed — so every emitted `path` (relative to the root) provably stays
   * inside the jail without a per-hit re-check.
   *
   * Bounds: results/entries/depth/time caps (see {@link searchBounds}); hitting
   * any returns the partial list with `truncated: true`. `node_modules`, `.git`
   * and dot-directories are always skipped.
   *
   * Scope: `opts.path` starts the walk at a subfolder — jailed by
   * the same `resolveSafe`, and every bound still applies. Emitted paths stay
   * **root**-relative whatever the scope, so a scoped response is shaped
   * exactly like an unscoped one and no consumer has to know which it asked
   * for.
   */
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

  /**
   * Cheap text-content grep for the search walk, now reporting *which* lines
   * matched.
   *
   * Returns `null` when the file was not searchable at all — unreadable,
   * oversized, or binary (a NUL in the sniff window) — and an array otherwise,
   * empty when nothing matched. That three-way answer is why it is not a
   * boolean: "no match" and "never looked" are different facts, and the caller
   * used to conflate them.
   *
   * Line extraction is a scan over the buffer that was read anyway, capped at
   * `maxMatchesPerFile` lines each trimmed to `maxMatchChars`, so the cost of
   * the extra data is bounded by two constants rather than by file size. Reads
   * at most one file into the heap at a time. Never throws upward.
   */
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
  ): Promise<{ path: string; content: string; version: string; utf8: boolean }> {
    const { abs } = await this.check(who, "read", root, virtualPath);
    if (!(await this.exists(abs))) throw new NotFoundException("File not found");
    const stat = await fs.stat(abs);
    if (stat.isDirectory()) throw new BadRequestException("Path is a directory");
    if (stat.size > MAX_TEXT_FILE_BYTES) {
      throw new PayloadTooLargeException(
        `File is too large to open as text (max ${MAX_TEXT_FILE_BYTES} bytes); download it instead`,
      );
    }
    const bytes = await fs.readFile(abs);
    // Decoding puts a replacement character where the bytes are not UTF-8, so an editor must not save that back.
    return { path: virtualPath, content: bytes.toString("utf-8"), version: versionOf(stat), utf8: isUtf8(bytes) };
  }

  /**
   * Resolve a file inside the jail and return its absolute path + size,
   * validated (exists, not a directory). Used by the download route to build
   * Range responses without a second resolve/stat when it opens the stream.
   */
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

  /**
   * Open a byte range of an already-jailed absolute path (from `statFile`).
   * `start`/`end` are inclusive, as HTTP Range semantics require.
   */
  openRange(abs: string, start: number, end: number): Readable {
    return createReadStream(abs, { start, end });
  }

  /**
   * Open the whole of an already-jailed absolute path (from `statFile`), so the
   * download route need not re-resolve + re-stat a path it already validated.
   */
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
    const { rootDir, abs, key } = located;
    const { record, exclusive } = await this.checkWrite(who, located, root, virtualPath);
    await this.assertVersion(key, expected);
    await withDiskSpaceCheck(() => makeFolders(dirname(key)));
    await this.writeAtomically(located, (staged) => fs.writeFile(staged, content, "utf-8"), exclusive);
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

  /**
   * Move an already-on-disk upload (multer diskStorage temp file) into the
   * jail. Copying from the temp path avoids ever holding the whole upload in the
   * JS heap. The temp file is always removed, even if the destination path is
   * rejected by the jail.
   */
  async uploadFile(
    root: string,
    virtualPath: string,
    tmpPath: string,
    expected?: string,
    who: AppIdentity | null = null,
  ): Promise<FileEntry> {
    try {
      const located = await this.resolveSafe(root, virtualPath);
      const { rootDir, abs, key } = located;
      const { record, exclusive } = await this.checkWrite(who, located, root, virtualPath);
      await this.assertVersion(key, expected);
      await withDiskSpaceCheck(() => makeFolders(dirname(key)));

      await this.writeAtomically(located, (staged) => fs.copyFile(tmpPath, staged), exclusive);
      record();
      return this.toEntry(rootDir, abs);
    } finally {
      await fs.rm(tmpPath, { force: true });
    }
  }

  /**
   * {@link uploadFile} for the user, with the old file kept in the Trash. The new one is staged first, then the
   * old one goes to the Trash, then the new one takes the name: until the last two steps nothing has moved, and
   * when the last one fails the old file comes back.
   *
   * It acts on the name itself, as a delete does: a link of that name goes to the Trash and its target stays.
   * The name is taken with a step that fails when something has it. A file that got there in between goes to the
   * Trash too, so of two uploads at once neither is lost. A folder is never moved.
   */
  async uploadOver(
    root: string,
    virtualPath: string,
    tmpPath: string,
    bin: TrashSteps,
    expected?: string,
  ): Promise<FileEntry> {
    let staged: string | null = null;
    let old: string | null = null;
    try {
      const { rootDir, abs, key } = await this.resolveSafeNoFollow(root, virtualPath);
      if (Buffer.byteLength(basename(key)) > MAX_NAME_BYTES) throw nameTooLong();
      await this.assertVersion(key, expected);
      await withDiskSpaceCheck(() => makeFolders(dirname(key)));

      const waiting = stagedBeside(key);
      staged = waiting;
      await withDiskSpaceCheck(() => fs.copyFile(tmpPath, waiting));
      const before = await fs.stat(key).catch(() => null);
      if (before?.isFile()) await fs.chmod(waiting, before.mode).catch(() => undefined);
      do {
        await this.parentAsChecked({ rootDir, abs: key, key });
        old = (await this.toTrash(rootDir, key, bin)) ?? old;
      } while (!(await withDiskSpaceCheck(() => this.takeName(waiting, key))));
      // The next upload of that name may have moved it to the Trash already.
      const placed = (await this.entryAt(key)) ?? (await fs.lstat(waiting));
      return entryOf(basename(abs), relative(rootDir, abs), placed, null);
    } catch (err) {
      if (old !== null) {
        await bin.restore(old).catch(() => {
          throw new InternalServerErrorException("The upload failed, and the old file is in the Trash");
        });
      }
      throw err;
    } finally {
      if (staged) await fs.rm(staged, { force: true });
      await fs.rm(tmpPath, { force: true });
    }
  }

  /** Moves the file or link at `key` to the Trash and gives its id there; null when nothing has the name by then. */
  private async toTrash(rootDir: string, key: string, bin: TrashSteps): Promise<string | null> {
    const there = await this.entryAt(key);
    if (!there) return null;
    if (there.isDirectory()) throw new BadRequestException("Path is a directory");
    try {
      return (await withDiskSpaceCheck(() => bin.trash(relative(rootDir, key)))).id;
    } catch (err) {
      const gone = err instanceof NotFoundException || (err as NodeJS.ErrnoException).code === "ENOENT";
      if (gone) return null;
      throw err;
    }
  }

  /** Gives a staged file the name `at`, by a hard link or by a copy where there are none. False when something has it. */
  private async takeName(staged: string, at: string): Promise<boolean> {
    return this.unlessTaken(() =>
      fs.link(staged, at).catch((err: NodeJS.ErrnoException) => {
        if (!NO_HARD_LINKS.has(err.code ?? "")) throw err;
        return fs.copyFile(staged, at, fsConstants.COPYFILE_EXCL);
      }),
    );
  }

  /**
   * The save precondition. With no `expected` token this is
   * today's blind overwrite, so every existing caller is unchanged. With one,
   * the file must still be the version the editor read: a `git checkout` in
   * the Terminal or a second window that wrote it meanwhile answers 409 with
   * the current token (`null` when the file is gone), and nothing is written.
   */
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

  /**
   * Write the file at `located` by staging beside it and renaming over it, both at
   * its `key`: a save through a link writes the file behind the link, and the link
   * stays. A link whose target is gone has no file behind it, so it is replaced.
   *
   * Writing straight onto the file (`fs.writeFile`, `copyFile`) TRUNCATES it before
   * writing, so a failure part-way through — a full disk, an OOM kill, a
   * container restart — left the user's file truncated and the original bytes
   * gone. Both save paths come through here: `writeFile` (`PUT /files/content`:
   * Notepad, the file manager's text writes, the REST client's collections) and
   * `uploadFile` (Code Editor, Markdown Editor, Paint, images, and Office's
   * apps from the Marketplace).
   *
   * `rename` within the same directory is atomic on POSIX: either the new bytes
   * are fully in place or the old file is untouched. Staging in the
   * destination's own directory rather than the OS temp dir is what makes that
   * guarantee hold — a rename across filesystems is not atomic and would fall
   * back to a copy. The cost: a save needs write permission on the directory,
   * not just the file.
   *
   * The folder must still be the one the path was checked as when the file is
   * renamed: one swapped for a link meanwhile is refused.
   *
   * `exclusive` places the staged file only if nothing is there by then, and at the
   * path as it was named: see {@link placeNew}.
   */
  private async writeAtomically(
    located: Located,
    write: (stagedPath: string) => Promise<void>,
    exclusive: boolean,
  ): Promise<void> {
    if (exclusive) {
      await this.placeNew(located, write);
      return;
    }
    const { rootDir, key } = located;
    const staged = stagedBeside(key);
    try {
      await withDiskSpaceCheck(() => write(staged));
      const previous = await fs.stat(key).catch(() => null);
      if (previous) {
        await fs.chmod(staged, previous.mode).catch(() => undefined);
      }
      await this.parentAsChecked({ rootDir, abs: key, key });
      await withDiskSpaceCheck(() => fs.rename(staged, key));
    } catch (err) {
      await fs.rm(staged, { force: true });
      throw err;
    }
  }

  /**
   * Make a new file at `located` and never replace anything: what an app that
   * may only add files to a folder writes. The bytes are staged beside it
   * and placed with a hard link, which fails with EEXIST over anything there
   * (a dangling symlink included) where a rename would replace it; a file
   * system without hard links gets an exclusive copy instead. A taken name
   * answers 409.
   *
   * The folder it lands in must be a real folder, and still the one the
   * path was checked as once the file is in: a link swapped in for it
   * meanwhile is found, the new file taken back out, and the write refused.
   */
  private async placeNew(
    located: Located,
    write: (stagedPath: string) => Promise<void>,
    staged = stagedBeside(located.abs),
  ): Promise<void> {
    const { abs } = located;
    const parent = await fs.lstat(dirname(abs));
    if (!parent.isDirectory()) throw new BadRequestException("Not a folder");
    const where = await this.parentAsChecked(located);
    try {
      await withDiskSpaceCheck(() => write(staged));
      if (!(await withDiskSpaceCheck(() => this.takeName(staged, abs)))) {
        const there = await fs.stat(abs).catch(() => null);
        throw nameTaken(there ? versionOf(there) : null);
      }
    } finally {
      await fs.rm(staged, { force: true });
    }
    if ((await fs.realpath(dirname(abs)).catch(() => null)) !== where) {
      await fs.rm(abs, { force: true });
      throw new BadRequestException("The folder changed while writing");
    }
  }

  /**
   * The real path of the folder `located` is in, refused unless it is the
   * folder the path was checked as (its key's parent).
   */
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
    await withDiskSpaceCheck(() => makeFolders(abs));
    folders.forEach((folder, i) => this.recordMade(who, accesses[i], keyOf(folder), "directory"));
    return this.toEntry(rootDir, abs);
  }

  async move(root: string, from: string, to: string, who: AppIdentity | null = null): Promise<FileEntry> {
    const source = await this.check(who, "delete", root, from, { follow: false });
    const { rootDir, abs: absFrom, key: keyFrom } = source;
    const target = await this.check(who, "create", root, to);
    const { abs: absTo, key: keyTo } = target;
    if (this.addOnly(who, keyTo) !== null) {
      throw addOnlyRefusal(required(who, "the app"), { root, path: to });
    }
    if (!(await this.entryAt(absFrom))) throw new NotFoundException("Source not found");
    if (isInside(source, target)) {
      throw new BadRequestException("Cannot move a folder into itself");
    }
    if (await this.entryAt(absTo)) throw new BadRequestException("Destination already exists");
    await withDiskSpaceCheck(async () => {
      await makeFolders(dirname(absTo));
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
    if (isInside(located, target)) {
      throw new BadRequestException("Cannot copy a folder into itself");
    }
    if (await this.entryAt(absTo)) throw new BadRequestException("Destination already exists");
    const stat = await fs.stat(absFrom);
    await withDiskSpaceCheck(async () => {
      await makeFolders(dirname(absTo));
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
    await this.recordCopy(who, access, target, stat.isDirectory());
    return this.toEntry(rootDir, absTo);
  }

  /**
   * {@link copy} under the first free name of {@link numberedName} from `to` on, which may be the source's own
   * name. A name is taken by the step that makes it, which fails when something has it, so copies made at the
   * same moment get names of their own. Each name is checked for `who` before it is tried: an app that was given
   * one name gets no other, and isn't told whether that one is there.
   */
  async copyNumbered(root: string, from: string, to: string, who: AppIdentity | null = null): Promise<FileEntry> {
    const source = await this.resolveSafe(root, from);
    const first = await this.resolveSafeNoFollow(root, to);
    const { rootDir } = first;
    const stat = await fs.stat(source.abs).catch(() => null);
    const folder = stat?.isDirectory() === true;
    this.assertCan(who, folder ? "list" : "read", source.key, root, from);
    if (first.abs === rootDir) throw new BadRequestException("Destination already exists");
    for (let n = 1; ; n++) {
      const name = numberedName(basename(first.abs), n, folder);
      const at = { rootDir, abs: join(dirname(first.abs), name), key: join(dirname(first.key), name) };
      const path = relative(rootDir, at.abs);
      const access = this.assertCan(who, "create", at.key, root, path);
      if (this.addOnly(who, at.key) !== null) throw addOnlyRefusal(required(who, "the app"), { root, path });
      if (!stat) throw new NotFoundException("Source not found");
      if (Buffer.byteLength(name) > MAX_NAME_BYTES) throw nameTooLong();
      if (folder && at.abs !== source.abs && isInside(source, at)) {
        throw new BadRequestException("Cannot copy a folder into itself");
      }
      const made = await withDiskSpaceCheck(async () => {
        await makeFolders(dirname(at.abs));
        return folder ? this.copyFolderTo(source.abs, at.abs) : this.copyFileTo(source.abs, at.abs);
      });
      if (!made) continue;
      await this.recordCopy(who, access, at, folder);
      return this.toEntry(rootDir, at.abs);
    }
  }

  /** Copies a file to a name nobody has. False when something has it. */
  private async copyFileTo(from: string, to: string): Promise<boolean> {
    return this.unlessTaken(() => fs.copyFile(from, to, fsConstants.COPYFILE_EXCL));
  }

  /** {@link copyFileTo} for a folder, or for a link to one, which stays a link. A copy that fails halfway goes again. */
  private async copyFolderTo(from: string, to: string): Promise<boolean> {
    const own = await fs.lstat(from);
    if (own.isSymbolicLink()) {
      const target = resolve(dirname(from), await fs.readlink(from));
      return this.unlessTaken(() => fs.symlink(target, to));
    }
    if (!(await this.unlessTaken(() => fs.mkdir(to)))) return false;
    try {
      await fs.cp(from, to, { recursive: true });
      await fs.chmod(to, own.mode);
      return true;
    } catch (err) {
      await removeUnpacked(to).catch((left) =>
        this.logger.warn(`Could not delete the half copy ${to}: ${String(left)}`),
      );
      throw err;
    }
  }

  /** Runs a step that makes a name and fails when something has it. False when something has it. */
  private async unlessTaken(make: () => Promise<unknown>): Promise<boolean> {
    try {
      await make();
      return true;
    } catch (err) {
      if ((err as NodeJS.ErrnoException).code === "EEXIST") return false;
      throw err;
    }
  }

  /** Record what a copy made at `at`, and all that is in it when it is a folder in the app's own. */
  private async recordCopy(who: AppIdentity | null, access: Access, at: Located, folder: boolean): Promise<void> {
    this.recordMade(who, access, at.key, folder ? "directory" : "file");
    if (access !== "mode" || !folder) return;
    const inside = await fs.readdir(at.abs, {
      recursive: true,
      withFileTypes: true,
    });
    const depth = (d: Dirent) => join(d.parentPath, d.name).split(sep).length;
    inside.sort((a, b) => depth(a) - depth(b));
    for (const inner of inside) {
      const path = join(inner.parentPath, inner.name);
      this.recordMade(who, access, join(at.key, relative(at.abs, path)), inner.isDirectory() ? "directory" : "file");
    }
  }

  async delete(root: string, virtualPath: string, who: AppIdentity | null = null): Promise<void> {
    const { rootDir, abs, key } = await this.check(who, "delete", root, virtualPath, {
      follow: false,
    });
    if (abs === rootDir) throw new BadRequestException("The root folder can't be deleted");
    const stat = await this.entryAt(abs);
    if (!stat) throw new NotFoundException("Not found");
    if (stat.isSymbolicLink()) {
      await fs.unlink(abs);
    } else if (stat.isDirectory()) {
      await removeUnpacked(abs);
    } else {
      await fs.unlink(abs);
    }
    this.forget(key);
  }

  /**
   * One entry, as a listing has it: a file the caller may read, or a folder
   * it may list. Lets an app given one file learn its size without listing
   * the folder it is in.
   */
  async stat(root: string, virtualPath: string, who: AppIdentity | null = null): Promise<FileEntry> {
    const { rootDir, abs, key } = await this.resolveSafe(root, virtualPath);
    if (this.can(who, "read", key) === null) {
      this.assertCan(who, "list", key, root, virtualPath);
    }
    if (!(await this.exists(abs))) throw new NotFoundException("Not found");
    return this.toEntry(rootDir, abs);
  }

  /**
   * Recursive size of a directory, bounded exactly like {@link search}.
   *
   * Computed in Node rather than by shelling out to `du`: the same lesson the
   * `ps` fix taught — the shipped image is busybox, and depending on whichever
   * userland happens to be present is how a feature ends up silently dead in
   * production.
   *
   * The caps mean a query pointed at a huge tree returns an honest floor with
   * `truncated: true` rather than hanging. Symlinks are never followed, so the
   * walk cannot leave the jail or loop.
   */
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
