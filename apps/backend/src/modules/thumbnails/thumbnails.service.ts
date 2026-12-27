import { Injectable, Logger } from "@nestjs/common";
import { createHash, randomBytes } from "crypto";
import { constants } from "fs";
import * as fs from "fs/promises";
import { join } from "path";

import { homeRoot, KIND_DIRS, VENDOR_DIR } from "../app-data/app-data.paths";
import type { AppIdentity } from "../app-identity/app-identity.types";
import { FilesService } from "../files/files.service";
import { makeThumbnail } from "./thumbnails.process";

/** The most processes at a time. */
const MAX_RUNNING = 2;
/** The most the kept thumbnails take together. */
const MAX_KEPT_BYTES = 200 * 1024 * 1024;
/** What is left after a clean-up, so that the next picture doesn't start another one. */
const KEPT_AFTER_CLEANUP = 0.9 * MAX_KEPT_BYTES;

/**
 * Small versions of the pictures in the user's folders, made when they are first asked for and kept in the caches
 * folder, which no backup holds. A file's modified time there is when its thumbnail was last used.
 */
@Injectable()
export class ThumbnailsService {
  private readonly logger = new Logger(ThumbnailsService.name);
  /** By name, so that everybody who asks for one picture waits for one process. */
  private readonly asked = new Map<string, Promise<Buffer | null>>();
  private running = 0;
  private readonly waiting: (() => void)[] = [];
  /** The bytes that are kept, unknown until the first count. */
  private keptBytes: number | null = null;
  private cleanup: Promise<void> = Promise.resolve();

  constructor(private readonly files: FilesService) {}

  /**
   * The thumbnail of a file, or null when none can be made of it. A path that `who` may not read is refused as
   * `FilesService` refuses it.
   */
  async of(who: AppIdentity | null, root: string, path: string): Promise<Buffer | null> {
    const { abs, version } = await this.files.statFile(root, path, who);
    const name = `${createHash("sha256").update(`${abs}\0${version}`).digest("hex")}.webp`;
    const asked = this.asked.get(name);
    if (asked) return asked;
    const answer = this.keptOrMade(abs, name).finally(() => this.asked.delete(name));
    this.asked.set(name, answer);
    return answer;
  }

  private async keptOrMade(abs: string, name: string): Promise<Buffer | null> {
    const dir = join(homeRoot(), KIND_DIRS.cache, VENDOR_DIR, "thumbnails");
    const kept = join(dir, name);
    try {
      const bytes = await fs.readFile(kept);
      const now = new Date();
      await fs.utimes(kept, now, now);
      return bytes;
    } catch {
      // Not made yet, or cleaned up.
    }
    await this.turn();
    const staged = join(dir, `${name}.${randomBytes(6).toString("hex")}`);
    try {
      await fs.mkdir(dir, { recursive: true, mode: 0o700 });
      const bytes = await this.make(abs, staged);
      if (!bytes) return null;
      await fs.rename(staged, kept);
      // One that fails is tried again after the next picture, and this one is kept all the same.
      this.cleanup = this.cleanup
        .then(() => this.cleanUp(dir, bytes.length))
        .catch((err: unknown) => this.warn("The kept thumbnails could not be cleaned up", err));
      await this.cleanup;
      return bytes;
    } catch (err) {
      this.warn("A thumbnail could not be kept", err);
      return null;
    } finally {
      await fs.rm(staged, { force: true }).catch(() => undefined);
      this.done();
    }
  }

  private async make(abs: string, staged: string): Promise<Buffer | null> {
    // A pipe with a picture's name would hold an ordinary open forever.
    const picture = await fs.open(abs, constants.O_RDONLY | constants.O_NONBLOCK);
    try {
      if (!(await picture.stat()).isFile()) return null;
      const thumbnail = await fs.open(staged, "wx", 0o600);
      try {
        if (!(await makeThumbnail(picture, thumbnail))) return null;
      } finally {
        await thumbnail.close();
      }
    } finally {
      await picture.close();
    }
    const bytes = await fs.readFile(staged);
    return bytes.length > 0 ? bytes : null;
  }

  /** Waits until fewer than {@link MAX_RUNNING} are at work. Each turn ends with {@link done}. */
  private async turn(): Promise<void> {
    if (this.running < MAX_RUNNING) this.running++;
    else await new Promise<void>((resolve) => this.waiting.push(resolve));
  }

  private done(): void {
    const next = this.waiting.shift();
    if (next) next();
    else this.running--;
  }

  private warn(what: string, err: unknown): void {
    this.logger.warn(`${what}: ${(err as NodeJS.ErrnoException).code ?? String(err)}`);
  }

  /** Counts what is kept, once at first and then only past the limit, and deletes what was used longest ago. */
  private async cleanUp(dir: string, added: number): Promise<void> {
    if (this.keptBytes !== null) {
      this.keptBytes += added;
      if (this.keptBytes <= MAX_KEPT_BYTES) return;
    }
    const kept: { path: string; size: number; used: number }[] = [];
    let total = 0;
    for (const name of await fs.readdir(dir)) {
      const path = join(dir, name);
      const stat = await fs.stat(path).catch(() => null);
      if (!stat?.isFile()) continue;
      kept.push({ path, size: stat.size, used: stat.mtimeMs });
      total += stat.size;
    }
    if (total > MAX_KEPT_BYTES) {
      kept.sort((a, b) => a.used - b.used);
      for (const file of kept) {
        if (total <= KEPT_AFTER_CLEANUP) break;
        await fs.rm(file.path, { force: true });
        total -= file.size;
      }
    }
    this.keptBytes = total;
  }
}
