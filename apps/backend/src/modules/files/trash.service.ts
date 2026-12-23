import { BadRequestException, ConflictException, Injectable, NotFoundException, Optional } from "@nestjs/common";
import { basename, dirname, join, relative, sep } from "path";
import { lstatSync, readFileSync } from "fs";
import * as fs from "fs/promises";
import { FilesService } from "./files.service";
import { numberedName } from "./numbered-name";
import { LogService } from "../logs/log.service";

const ITEMS_PER_TURN = 256;

/**
 * Trash, following the freedesktop spec.
 *
 * The filesystem here is real, so the real spec is used rather than an
 * invented scheme: `~/.local/share/Trash/{files,info}`, one `<name>.trashinfo`
 * per entry recording where it came from and when it went. That means the bin
 * is intelligible from the Terminal too, which is on-soul for this project.
 *
 * Trashing is `rename`, never copy: same filesystem, so it is atomic and
 * instant regardless of how large the folder is, and cannot half-fail partway
 * through a big directory.
 *
 * Scope is the `home` root only. The `notes` root is a different directory
 * tree, so a cross-root rename would fail with EXDEV; `notes` keeps
 * confirm-then-permanent deletion.
 */

export const TRASH_DIR = join(".local", "share", "Trash");

export interface TrashEntry {
  /** Name inside Trash/files — the handle for restore/delete. */
  id: string;
  /** Original display name. */
  name: string;
  /** Original path relative to the home root, from the .trashinfo. */
  originalPath: string;
  deletedAt: string;
  isDirectory: boolean;
  sizeBytes: number;
}

function formatTrashDate(d: Date): string {
  const p = (n: number) => String(n).padStart(2, "0");
  return (
    `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}` +
    `T${p(d.getHours())}:${p(d.getMinutes())}:${p(d.getSeconds())}`
  );
}

/**
 * The Trash's two folders, made when they are missing. A link in the place of one is
 * refused: what lies behind it isn't the Trash's to list, to fill or to empty.
 */
export async function trashDirs(files: FilesService): Promise<{ filesDir: string; infoDir: string }> {
  const { rootDir, abs } = await files.resolveSafe("home", TRASH_DIR);
  const filesDir = join(abs, "files");
  const infoDir = join(abs, "info");
  for (const dir of [abs, filesDir, infoDir]) {
    const before = await fs.lstat(dir).catch(() => null);
    if (before === null) await fs.mkdir(dir, { recursive: true });
    else if (!before.isDirectory()) {
      const place = relative(rootDir, dir);
      throw new ConflictException(`The Trash can't be used: ${place} in the home folder is a link or a file`);
    }
  }
  return { filesDir, infoDir };
}

/** Whether anything, a dangling link included, has this path. */
async function exists(path: string): Promise<boolean> {
  try {
    await fs.lstat(path);
    return true;
  } catch {
    return false;
  }
}

/** An entry's info, or null when there is none or it isn't a plain file. */
function readInfo(infoDir: string, id: string): string | null {
  const path = join(infoDir, `${id}.trashinfo`);
  try {
    return lstatSync(path).isFile() ? readFileSync(path, "utf8") : null;
  } catch {
    return null;
  }
}

@Injectable()
export class TrashService {
  /** Names a delete, a removal or the emptying is working on. */
  private readonly busy = new Set<string>();

  constructor(
    private readonly files: FilesService,
    @Optional() private readonly logs?: LogService,
  ) {}

  /**
   * The spec stores Path= percent-encoded. Encode every component but keep the
   * separators readable, matching what other implementations write.
   */
  private encodePath(p: string): string {
    return p.split("/").map(encodeURIComponent).join("/");
  }

  /**
   * Reject an id that is anything other than a bare filename.
   *
   * The id comes from the client and is used to build a path inside the trash
   * directories, so `..`, a separator, or a NUL would otherwise be a way out.
   * `resolveSafe` is applied on top of this; both layers are deliberate.
   */
  private assertPlainId(id: string): void {
    if (
      !id ||
      id === "." ||
      id === ".." ||
      id.includes("/") ||
      id.includes("\\") ||
      id.includes("\0") ||
      basename(id) !== id
    ) {
      throw new BadRequestException("Invalid trash id");
    }
  }

  /**
   * Take a name for a new entry, per the spec's -1/-2 rule, by making its record
   * with the exclusive flag. `files/` is read again once the record is there, so a
   * file without a record is not moved over. The caller releases the name from
   * `busy` when it has moved the file or given up.
   */
  private async claimName(filesDir: string, infoDir: string, name: string, info: string): Promise<string> {
    const dot = name.indexOf(".", 1);
    for (let n = 0; ; n++) {
      const id = n === 0 ? name : dot > 0 ? `${name.slice(0, dot)}-${n}${name.slice(dot)}` : `${name}-${n}`;
      if ((await exists(join(filesDir, id))) || this.busy.has(id)) continue;
      this.busy.add(id);
      const infoPath = join(infoDir, `${id}.trashinfo`);
      try {
        await fs.writeFile(infoPath, info, { encoding: "utf8", flag: "wx" });
      } catch (err) {
        this.busy.delete(id);
        if ((err as NodeJS.ErrnoException).code === "EEXIST") continue;
        throw err;
      }
      if (!(await exists(join(filesDir, id)))) return id;
      await fs.rm(infoPath, { force: true });
      this.busy.delete(id);
    }
  }

  async trash(virtualPath: string): Promise<{ id: string }> {
    const { rootDir, abs } = await this.files.resolveSafeNoFollow("home", virtualPath);

    const rel = relative(rootDir, abs);
    if (!rel || rel.startsWith("..")) {
      throw new BadRequestException("Cannot trash the home root");
    }
    if (rel === TRASH_DIR || rel.startsWith(TRASH_DIR + sep)) {
      throw new BadRequestException("Cannot trash the Trash");
    }

    try {
      await fs.lstat(abs);
    } catch {
      throw new NotFoundException("Not found");
    }

    const { filesDir, infoDir } = await trashDirs(this.files);
    const info =
      `[Trash Info]\n` +
      `Path=${this.encodePath(rel.split(sep).join("/"))}\n` +
      `DeletionDate=${formatTrashDate(new Date())}\n`;
    const id = await this.claimName(filesDir, infoDir, basename(abs), info);

    try {
      await fs.rename(abs, join(filesDir, id));
    } catch (err) {
      await fs.rm(join(infoDir, `${id}.trashinfo`), { force: true });
      throw err;
    } finally {
      this.busy.delete(id);
    }
    return { id };
  }

  async list(): Promise<TrashEntry[]> {
    const { filesDir, infoDir } = await trashDirs(this.files);
    const names = await fs.readdir(filesDir).catch(() => [] as string[]);
    const out: TrashEntry[] = [];

    for (const [i, id] of names.entries()) {
      if (i > 0 && i % ITEMS_PER_TURN === 0) await new Promise<void>((done) => setImmediate(done));
      const raw = readInfo(infoDir, id);
      if (raw === null) continue;
      const pathLine = /^Path=(.*)$/m.exec(raw)?.[1] ?? "";
      const dateLine = /^DeletionDate=(.*)$/m.exec(raw)?.[1] ?? "";
      let originalPath: string;
      try {
        originalPath = decodeURIComponent(pathLine);
      } catch {
        originalPath = pathLine;
      }

      const st = lstatSync(join(filesDir, id), { throwIfNoEntry: false });
      if (!st) continue;

      out.push({
        id,
        name: basename(originalPath) || id,
        originalPath,
        deletedAt: dateLine,
        isDirectory: st.isDirectory(),
        sizeBytes: st.isDirectory() ? 0 : st.size,
      });
    }
    return out.sort((a, b) => b.deletedAt.localeCompare(a.deletedAt));
  }

  async restore(id: string): Promise<{ path: string }> {
    this.assertPlainId(id);
    const { filesDir, infoDir } = await trashDirs(this.files);

    const infoPath = join(infoDir, `${id}.trashinfo`);
    const raw = readInfo(infoDir, id);
    if (raw === null) throw new NotFoundException("No such trash entry");
    const pathLine = /^Path=(.*)$/m.exec(raw)?.[1] ?? "";
    let original: string;
    try {
      original = decodeURIComponent(pathLine);
    } catch {
      throw new BadRequestException("Corrupt trash entry");
    }

    const { rootDir, abs: target } = await this.files.resolveSafe("home", original);
    const rel = relative(rootDir, target);
    if (!rel || rel.startsWith("..")) {
      throw new BadRequestException("Trash entry has an invalid original path");
    }

    const source = join(filesDir, id);
    try {
      await fs.lstat(source);
    } catch {
      throw new NotFoundException("No such trash entry");
    }

    await fs.mkdir(dirname(target), { recursive: true });
    const isFolder = (await fs.lstat(source)).isDirectory();
    const dest = await this.claimPlace(target, isFolder);
    try {
      await fs.rename(source, dest);
    } catch (err) {
      // Only what is still the empty claim goes: `rmdir` leaves a folder with anything in it.
      await (isFolder ? fs.rmdir(dest) : fs.unlink(dest)).catch(() => undefined);
      if ((err as NodeJS.ErrnoException).code === "ENOENT") throw new NotFoundException("No such trash entry");
      throw err;
    }
    await fs.rm(infoPath, { force: true });
    return { path: relative(rootDir, dest).split(sep).join("/") };
  }

  /**
   * Take the first free name from `target` on, by making an empty file or folder
   * there that the move then replaces: a second restore can't pick the same one.
   */
  private async claimPlace(target: string, isFolder: boolean): Promise<string> {
    for (let n = 1; ; n++) {
      const dest = join(dirname(target), numberedName(basename(target), n));
      try {
        await (isFolder ? fs.mkdir(dest) : fs.writeFile(dest, "", { flag: "wx" }));
        return dest;
      } catch (err) {
        if ((err as NodeJS.ErrnoException).code !== "EEXIST") throw err;
      }
    }
  }

  async remove(id: string): Promise<void> {
    this.assertPlainId(id);
    const { infoDir } = await trashDirs(this.files);
    const original = this.originalPathOf(infoDir, id);
    const { abs } = await this.files.resolveSafe("home", [TRASH_DIR.split(sep).join("/"), "files", id].join("/"));
    if (this.busy.has(id)) throw new NotFoundException("No such trash entry");
    this.busy.add(id);
    try {
      await fs.rm(abs, { recursive: true, force: true });
      await fs.rm(join(infoDir, `${id}.trashinfo`), { force: true });
    } finally {
      this.busy.delete(id);
    }
    this.logs?.record("warn", "files.deleted", "A trashed item was deleted for good", {
      originalPath: original ?? `(unknown, trash id ${id})`,
    });
  }

  async empty(): Promise<{ removed: number }> {
    const { filesDir, infoDir } = await trashDirs(this.files);
    const names = await fs.readdir(filesDir).catch(() => [] as string[]);
    const infos = await fs.readdir(infoDir).catch(() => [] as string[]);
    // A record without a file is left over, unless a delete has not moved its file yet.
    const records = infos.filter((info) => info.endsWith(".trashinfo"));
    const ids = new Set([...names, ...records.map((info) => info.slice(0, -".trashinfo".length))]);
    let removed = 0;
    for (const id of ids) {
      if (this.busy.has(id)) continue;
      this.busy.add(id);
      try {
        if (await exists(join(filesDir, id))) removed++;
        await fs.rm(join(filesDir, id), { recursive: true, force: true });
        await fs.rm(join(infoDir, `${id}.trashinfo`), { force: true });
      } finally {
        this.busy.delete(id);
      }
    }
    for (const stray of infos.filter((info) => !info.endsWith(".trashinfo"))) {
      await fs.rm(join(infoDir, stray), { recursive: true, force: true });
    }
    this.logs?.record("warn", "files.trash.emptied", "The Trash was emptied", {
      items: removed,
    });
    return { removed };
  }

  /** The path an item had before it was trashed, or null if unknowable. */
  private originalPathOf(infoDir: string, id: string): string | null {
    const raw = readInfo(infoDir, id);
    if (raw === null) return null;
    const pathLine = /^Path=(.*)$/m.exec(raw)?.[1] ?? "";
    try {
      return decodeURIComponent(pathLine);
    } catch {
      return pathLine || null;
    }
  }
}
