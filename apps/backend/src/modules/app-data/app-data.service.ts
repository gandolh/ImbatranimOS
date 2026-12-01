import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  Logger,
  PayloadTooLargeException,
  ServiceUnavailableException,
} from "@nestjs/common";
import { createHash, randomUUID } from "crypto";
import type { Stats } from "fs";
import * as fs from "fs/promises";
import { basename, dirname, join, relative, resolve, sep } from "path";

import type { AppIdentity } from "../app-identity/app-identity.types";
import { InstalledApps } from "../app-identity/installed-apps";
import { ModeStore } from "../app-identity/mode-store.service";
import {
  DATA_KINDS,
  folderOf,
  homeRoot,
  MAX_DATA_BYTES,
  normaliseDataPath,
  STAGED_NAME,
  type DataKind,
} from "./app-data.paths";

export interface DataFile {
  path: string;
  content: string;
  version: string;
}

export interface DataEntry {
  name: string;
  path: string;
  type: "file" | "directory";
  size: number;
  modifiedAt: string;
}

export function dataVersion(bytes: Buffer | string): string {
  return createHash("sha256").update(bytes).digest("hex").slice(0, 32);
}

@Injectable()
export class AppDataService {
  private readonly logger = new Logger(AppDataService.name);
  private readonly turns = new Map<string, Promise<void>>();

  constructor(
    private readonly modes: ModeStore,
    private readonly installed: InstalledApps,
  ) {}

  folder(appId: string, kind: DataKind): string {
    return folderOf(appId, kind, homeRoot());
  }

  async read(identity: AppIdentity, kind: DataKind, rawPath: string): Promise<DataFile | null> {
    const { folder, abs, path } = await this.resolve(identity, kind, rawPath);
    this.adoptFolder(identity, folder, await this.lstat(folder));
    const stat = await this.stat(abs);
    if (!stat) {
      this.modes.assert(identity, "traverse", dirname(abs));
      return null;
    }
    if (stat.isDirectory()) {
      throw new BadRequestException(`${path} is a folder`);
    }
    this.modes.assert(identity, "read", abs);
    if (stat.size > MAX_DATA_BYTES) {
      throw new PayloadTooLargeException(`${path} is larger than ${MAX_DATA_BYTES} bytes`);
    }
    const bytes = await fs.readFile(abs);
    return {
      path,
      content: bytes.toString("utf8"),
      version: dataVersion(bytes),
    };
  }

  async write(
    identity: AppIdentity,
    kind: DataKind,
    rawPath: string,
    content: string,
    expected?: string | null,
  ): Promise<{ path: string; version: string }> {
    const { path, version } = await this.writeFile(identity, kind, rawPath, content, { expected, asApp: true });
    return { path, version };
  }

  async place(
    identity: AppIdentity,
    kind: DataKind,
    rawPath: string,
    content: string,
  ): Promise<{ path: string; version: string; written: boolean }> {
    return this.writeFile(identity, kind, rawPath, content, {
      expected: null,
      asApp: false,
    });
  }

  private async writeFile(
    identity: AppIdentity,
    kind: DataKind,
    rawPath: string,
    content: string,
    { expected, asApp }: { expected?: string | null; asApp: boolean },
  ): Promise<{ path: string; version: string; written: boolean }> {
    const bytes = Buffer.from(content, "utf8");
    if (bytes.length > MAX_DATA_BYTES) {
      throw new PayloadTooLargeException(`A data file holds at most ${MAX_DATA_BYTES} bytes`);
    }
    const { folder, abs, path } = await this.resolve(identity, kind, rawPath);
    return this.inTurn(folder, async () => {
      if (asApp) this.assertPresent(identity);
      await this.ensureFolder(identity, folder);
      const existing = await this.lstat(abs);
      if (existing?.isDirectory()) {
        throw new BadRequestException(`${path} is a folder`);
      }
      if (existing && !asApp && this.modes.stat(abs) === null) {
        const current = dataVersion(await fs.readFile(abs));
        if (current === dataVersion(bytes)) {
          this.modes.create(identity, abs, "file");
          return { path, version: current, written: false };
        }
        throw conflict(path, current);
      }
      if (existing) {
        this.modes.assert(identity, "write", abs);
      } else {
        await this.ensureFolders(identity, folder, dirname(abs));
        this.modes.assert(identity, "create", abs);
      }

      if (expected !== undefined) {
        const current = existing ? dataVersion(await fs.readFile(abs)) : null;
        if (!asApp && current === dataVersion(bytes)) {
          return { path, version: current, written: false };
        }
        if (current !== expected) throw conflict(path, current);
      }

      await this.writeAtomically(abs, bytes);
      if (!existing) this.modes.create(identity, abs, "file");
      return { path, version: dataVersion(bytes), written: true };
    });
  }

  async list(identity: AppIdentity, kind: DataKind, rawPath = ""): Promise<DataEntry[]> {
    const { folder, abs, path } = await this.resolve(identity, kind, rawPath, true);
    this.adoptFolder(identity, folder, await this.lstat(folder));
    const stat = await this.stat(abs);
    if (!stat) return [];
    if (!stat.isDirectory()) {
      throw new BadRequestException(`${path} is not a folder`);
    }
    this.modes.assert(identity, "list", abs);
    const out: DataEntry[] = [];
    for (const dirent of await fs.readdir(abs, { withFileTypes: true })) {
      if (STAGED_NAME.test(dirent.name)) {
        if (dirent.isFile()) await this.dropIfStale(join(abs, dirent.name));
        continue;
      }
      if (!dirent.isFile() && !dirent.isDirectory()) continue;
      const entry = await this.lstat(join(abs, dirent.name));
      if (!entry) continue;
      out.push({
        name: dirent.name,
        path: path === "" ? dirent.name : `${path}/${dirent.name}`,
        type: entry.isDirectory() ? "directory" : "file",
        size: entry.isDirectory() ? 0 : entry.size,
        modifiedAt: entry.mtime.toISOString(),
      });
    }
    return out.sort((a, b) => a.name.localeCompare(b.name));
  }

  async remove(identity: AppIdentity, kind: DataKind, rawPath: string, expected?: string): Promise<boolean> {
    const { folder, abs, path } = await this.resolve(identity, kind, rawPath, false, { followLeaf: false });
    return this.inTurn(folder, async () => {
      this.assertPresent(identity);
      this.adoptFolder(identity, folder, await this.lstat(folder));
      const stat = await this.lstat(abs);
      if (!stat) return false;
      this.modes.assert(identity, "delete", abs);
      if (expected !== undefined) {
        if (!stat.isFile()) throw new BadRequestException(`${path} is not a file`);
        const current = dataVersion(await fs.readFile(abs));
        if (current !== expected) throw conflict(path, current);
      }
      await fs.rm(abs, { recursive: true, force: true });
      this.modes.remove(abs);
      return true;
    });
  }

  async removeFolders(appIds: readonly string[], kinds: readonly DataKind[] = DATA_KINDS): Promise<void> {
    for (const appId of appIds) {
      for (const kind of kinds) {
        const folder = this.folder(appId, kind);
        await this.inTurn(folder, async () => {
          await fs.rm(folder, { recursive: true, force: true });
          this.modes.remove(folder);
        });
      }
    }
  }

  async removeCaches(appIds: readonly string[]): Promise<void> {
    try {
      await this.removeFolders(appIds, ["cache"]);
    } catch (err) {
      this.logger.warn(`Could not remove the caches of ${appIds.join(", ")}: ${String(err)}`);
    }
  }

  private async resolve(
    identity: AppIdentity,
    kind: DataKind,
    rawPath: string,
    allowRoot = false,
    { followLeaf = true }: { followLeaf?: boolean } = {},
  ): Promise<{ folder: string; abs: string; path: string }> {
    const home = homeRoot();
    const folder = folderOf(identity.appId, kind, home);
    const path = normaliseDataPath(rawPath, allowRoot);
    const abs = path === "" ? folder : resolve(folder, path);
    if (!within(folder, abs)) throw leaves();

    const own = await this.lstat(folder);
    if (own && !own.isDirectory()) {
      throw new BadRequestException(`${identity.appId}'s ${kind} folder is not a folder`);
    }
    const realHome = await realpathAllowingMissing(home);
    const realFolder = await realpathAllowingMissing(folder);
    if (!within(realHome, realFolder) || realFolder === realHome) {
      throw leaves();
    }
    const checked = followLeaf || abs === folder ? abs : dirname(abs);
    const realTarget = await realpathAllowingMissing(checked);
    if (!within(realFolder, realTarget)) throw leaves();
    return { folder, abs, path };
  }

  private async ensureFolder(identity: AppIdentity, folder: string): Promise<void> {
    await diskFull(() => fs.mkdir(folder, { recursive: true }));
    this.adoptFolder(identity, folder, await this.lstat(folder));
  }

  private adoptFolder(identity: AppIdentity, folder: string, stat: Stats | null): void {
    if (!stat || this.modes.stat(folder) !== null) return;
    this.modes.create(identity, folder, "directory");
  }

  private async ensureFolders(identity: AppIdentity, folder: string, dir: string): Promise<void> {
    if (dir === folder) return;
    const parts = relative(folder, dir).split(sep);
    let at = folder;
    for (const part of parts) {
      at = join(at, part);
      const stat = await this.lstat(at);
      if (stat?.isDirectory()) continue;
      if (stat) throw new BadRequestException(`${part} is a file, not a folder`);
      this.modes.assert(identity, "create", at);
      await diskFull(() => fs.mkdir(at));
      this.modes.create(identity, at, "directory");
    }
  }

  private async writeAtomically(abs: string, bytes: Buffer): Promise<void> {
    const staged = join(dirname(abs), `.${basename(abs)}.imbatranim-${randomUUID()}.part`);
    try {
      await diskFull(async () => {
        const file = await fs.open(staged, "w", 0o600);
        try {
          await file.writeFile(bytes);
          await file.sync();
        } finally {
          await file.close();
        }
      });
      await diskFull(() => fs.rename(staged, abs));
      await syncFolder(dirname(abs));
    } catch (err) {
      await fs.rm(staged, { force: true });
      throw err;
    }
  }

  private async dropIfStale(staged: string): Promise<void> {
    const stat = await this.lstat(staged);
    if (!stat?.isFile()) return;
    if (Date.now() - stat.mtimeMs < STALE_STAGED_MS) return;
    await fs.rm(staged, { force: true }).catch(() => undefined);
  }

  private assertPresent(identity: AppIdentity): void {
    if (this.installed.isGone(identity.appId)) {
      throw new ForbiddenException(`${identity.appId} is not installed`);
    }
  }

  private async inTurn<T>(key: string, work: () => Promise<T>): Promise<T> {
    const before = this.turns.get(key) ?? Promise.resolve();
    let done!: () => void;
    const mine = new Promise<void>((r) => (done = r));
    const queued = before.then(() => mine);
    this.turns.set(key, queued);
    await before;
    try {
      return await work();
    } finally {
      done();
      if (this.turns.get(key) === queued) this.turns.delete(key);
    }
  }

  private async lstat(p: string): Promise<Stats | null> {
    try {
      return await fs.lstat(p);
    } catch (err) {
      if (isMissing(err)) return null;
      throw err;
    }
  }

  private async stat(p: string): Promise<Stats | null> {
    try {
      return await fs.stat(p);
    } catch (err) {
      if (isMissing(err)) return null;
      throw err;
    }
  }
}

function conflict(path: string, current: string | null): ConflictException {
  return new ConflictException({
    statusCode: 409,
    error: "Conflict",
    message: `${path} changed since it was read`,
    current,
  });
}

function within(root: string, p: string): boolean {
  return p === root || p.startsWith(root + sep);
}

const STALE_STAGED_MS = 60 * 60 * 1000;

async function syncFolder(path: string): Promise<void> {
  let dir: fs.FileHandle | undefined;
  try {
    dir = await fs.open(path, "r");
    await dir.sync();
  } catch {
    // The data is written; only its durability across a crash is weaker.
  } finally {
    await dir?.close().catch(() => undefined);
  }
}

function leaves(): BadRequestException {
  return new BadRequestException("That path leads out of the app's folder");
}

function isMissing(err: unknown): boolean {
  const code = (err as NodeJS.ErrnoException).code;
  return code === "ENOENT" || code === "ENOTDIR";
}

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

async function realpathAllowingMissing(p: string): Promise<string> {
  const missing: string[] = [];
  let current = p;
  for (;;) {
    try {
      const real = await fs.realpath(current);
      return missing.length ? resolve(real, ...missing.reverse()) : real;
    } catch (err) {
      if (!isMissing(err)) throw err;
      const parent = dirname(current);
      if (parent === current) return p;
      missing.push(basename(current));
      current = parent;
    }
  }
}
