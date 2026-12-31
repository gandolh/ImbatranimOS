import {
  BadRequestException,
  ConflictException,
  Injectable,
  Logger,
  NotFoundException,
  Optional,
} from "@nestjs/common";
import { basename, dirname, join, relative, sep } from "path";
import { lstatSync, readFileSync } from "fs";
import * as fs from "fs/promises";
import { giveMode, openFolder, removeUnpacked } from "./closed-folder";
import { FilesService, makeFolders, NO_HARD_LINKS } from "./files.service";
import { numberedName } from "./numbered-name";
import { LogService } from "../logs/log.service";
import { DbService } from "../../db/db.service";
import { homeRoot } from "../app-data/app-data.paths";
import { isWorkFolder } from "../backup/restore-plan";
import { systemsOwn } from "../backup/system-places";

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
async function trashDirs(files: FilesService): Promise<{ filesDir: string; infoDir: string }> {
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

/** Whether `rel` leads up, out of the folder it starts in. A name may begin with two dots, such as `..foo`. */
function climbsOut(rel: string): boolean {
  return rel === ".." || rel.startsWith(`..${sep}`);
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

/** Records that name no entry: "", "." and ".." are folders of the Trash itself. */
const NO_ENTRY: ReadonlySet<string> = new Set([".trashinfo", "..trashinfo", "...trashinfo"]);

const codeOf = (err: unknown): string | undefined => (err as NodeJS.ErrnoException).code;

@Injectable()
export class TrashService {
  private readonly logger = new Logger(TrashService.name);
  /** Names a delete, a restore, a removal or the emptying is working on. */
  private readonly busy = new Set<string>();

  constructor(
    private readonly files: FilesService,
    @Optional() private readonly logs?: LogService,
    @Optional() private readonly db?: DbService,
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
   * The id comes from the client and is joined to the trash directories as it
   * is, so `..`, a separator, or a NUL would otherwise be a way out.
   */
  private assertPlainId(id: string): void {
    if (!id || id === "." || id === ".." || id.includes("/") || id.includes("\0") || basename(id) !== id) {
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
        if (codeOf(err) === "EEXIST") continue;
        if (codeOf(err) === "ENAMETOOLONG") {
          throw new BadRequestException("The name is too long for the Trash. Rename it to something shorter first");
        }
        throw err;
      }
      if (!(await exists(join(filesDir, id)))) return id;
      await fs.rm(infoPath, { force: true });
      this.busy.delete(id);
    }
  }

  /**
   * Move `from` to `to`. Linux moves no folder that its owner can't write into into another one. Only when it refuses,
   * the folder is opened, and it gets its mode back where it lies after that, also when the second try fails. A mode
   * that can't be given is logged: the folder has moved.
   */
  private async move(from: string, to: string): Promise<void> {
    try {
      await fs.rename(from, to);
    } catch (err) {
      if (codeOf(err) !== "EACCES") throw err;
      const mode = await openFolder(from);
      let place = from;
      try {
        await fs.rename(from, to);
        place = to;
      } finally {
        if (mode !== null) await this.close(place, mode);
      }
    }
  }

  private async close(abs: string, mode: number): Promise<void> {
    try {
      await giveMode(abs, mode);
    } catch (err) {
      this.logger.warn(`Could not give ${abs} its mode: ${String(err)}`);
    }
  }

  async trash(virtualPath: string): Promise<{ id: string }> {
    const { rootDir, abs } = await this.files.resolveSafeNoFollow("home", virtualPath);

    const rel = relative(rootDir, abs);
    if (!rel || climbsOut(rel)) {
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

    return this.moveIn(abs, rel.split(sep).join("/"));
  }

  /** Move what lies at `abs` to the Trash, recorded as deleted from `originalPath` in the home. */
  async moveIn(abs: string, originalPath: string): Promise<{ id: string }> {
    const { filesDir, infoDir } = await trashDirs(this.files);
    const info =
      `[Trash Info]\n` + `Path=${this.encodePath(originalPath)}\n` + `DeletionDate=${formatTrashDate(new Date())}\n`;
    const id = await this.claimName(filesDir, infoDir, basename(abs), info);

    try {
      await this.move(abs, join(filesDir, id));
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

  /**
   * Take an entry for `work`, so that no other call moves or deletes it, or removes its
   * record, meanwhile. One that is taken already is on its way out.
   */
  private async withEntry<T>(id: string, work: () => Promise<T>): Promise<T> {
    if (this.busy.has(id)) throw new NotFoundException("No such trash entry");
    this.busy.add(id);
    try {
      return await work();
    } finally {
      this.busy.delete(id);
    }
  }

  async restore(id: string): Promise<{ path: string }> {
    this.assertPlainId(id);
    const { filesDir, infoDir } = await trashDirs(this.files);
    return this.withEntry(id, () => this.bringBack(id, filesDir, infoDir));
  }

  private async bringBack(id: string, filesDir: string, infoDir: string): Promise<{ path: string }> {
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
    if (!rel || climbsOut(rel)) {
      throw new BadRequestException("Trash entry has an invalid original path");
    }
    await this.refuseSystemsOwn(target);

    const source = join(filesDir, id);
    const entry = await fs.lstat(source).catch(() => null);
    if (!entry) throw new NotFoundException("No such trash entry");

    const made: string[] = [];
    for (let dir = dirname(target); !(await exists(dir)); dir = dirname(dir)) made.push(dir);
    let dest: string;
    try {
      await makeFolders(dirname(target));
      dest = await this.place(source, target, entry.isDirectory());
    } catch (err) {
      for (const dir of made) await fs.rmdir(dir).catch(() => undefined);
      if (codeOf(err) === "ENAMETOOLONG") {
        throw new BadRequestException("Can't restore it: its name would be too long");
      }
      if (!(await exists(source))) throw new NotFoundException("No such trash entry");
      throw err;
    }
    await fs.rm(join(infoDir, `${id}.trashinfo`), { force: true });
    return { path: relative(rootDir, dest).split(sep).join("/") };
  }

  /**
   * Refuse a place that a start or the running server takes for its own, as unpacking an archive does. The record may come
   * from an archive too, and nothing tells it from one that {@link moveIn} wrote. So what the person deleted there by hand
   * stays in the Trash as well.
   */
  private async refuseSystemsOwn(target: string): Promise<void> {
    const place = join(await this.files.realpathAllowingMissing(dirname(target)), basename(target));
    const inHome = join((await this.files.placeInHome(dirname(target))) ?? "", basename(target));
    if (isWorkFolder(inHome)) {
      throw new BadRequestException(`Can't restore it: only a restore may use its name in the home folder: ${inHome}`);
    }
    if ((await systemsOwn(homeRoot(), this.db?.path()))(place)) {
      throw new BadRequestException(`Can't restore it: only the system may use its place: ${inHome}`);
    }
  }

  /**
   * Put `source` at the first free name from `target` on, and return that place. A file is
   * linked in, which fails over anything at the name, and then leaves the Trash. A folder,
   * or a file where there are no hard links, first takes the name with an empty one that
   * the move then replaces. Either way two restores can't pick the same name.
   */
  private async place(source: string, target: string, isFolder: boolean): Promise<string> {
    let linking = !isFolder;
    for (let n = 1; ;) {
      const dest = join(dirname(target), numberedName(basename(target), n, isFolder));
      try {
        if (linking) await fs.link(source, dest);
        else await (isFolder ? fs.mkdir(dest) : fs.writeFile(dest, "", { flag: "wx" }));
      } catch (err) {
        if (codeOf(err) === "EEXIST") n++;
        else if (linking && NO_HARD_LINKS.has(codeOf(err) ?? "")) linking = false;
        else throw err;
        continue;
      }
      try {
        await (linking ? fs.unlink(source) : this.move(source, dest));
        return dest;
      } catch (err) {
        // Only what was put there goes: `rmdir` leaves a folder with anything in it.
        await (isFolder ? fs.rmdir(dest) : fs.unlink(dest)).catch(() => undefined);
        throw err;
      }
    }
  }

  async remove(id: string): Promise<void> {
    this.assertPlainId(id);
    const { filesDir, infoDir } = await trashDirs(this.files);
    const original = await this.withEntry(id, async () => {
      const path = this.originalPathOf(infoDir, id);
      await removeUnpacked(join(filesDir, id));
      await fs.rm(join(infoDir, `${id}.trashinfo`), { force: true });
      return path;
    });
    this.logs?.record("warn", "files.deleted", "A trashed item was deleted for good", {
      originalPath: original ?? `(unknown, trash id ${id})`,
    });
  }

  /**
   * Delete everything. An item that can't be deleted stays listed, the others go, and the first error is the answer. The
   * log says how many went, and how many stayed.
   */
  async empty(): Promise<{ removed: number }> {
    const { filesDir, infoDir } = await trashDirs(this.files);
    const names = await fs.readdir(filesDir).catch(() => [] as string[]);
    const infos = await fs.readdir(infoDir).catch(() => [] as string[]);
    const listed = new Set(names);
    // A record without a file is left over, unless a delete has not moved its file yet.
    const records = infos.filter((info) => info.endsWith(".trashinfo") && !NO_ENTRY.has(info));
    const ids = new Set([...names, ...records.map((info) => info.slice(0, -".trashinfo".length))]);
    let removed = 0;
    const refusals: unknown[] = [];
    for (const id of ids) {
      if (this.busy.has(id)) continue;
      this.busy.add(id);
      try {
        const there = await exists(join(filesDir, id));
        // Its delete ended after the folder was read, so it is newer than this emptying.
        if (there && !listed.has(id)) continue;
        await removeUnpacked(join(filesDir, id));
        if (there) removed++;
        await fs.rm(join(infoDir, `${id}.trashinfo`), { force: true });
      } catch (err) {
        refusals.push(err);
      } finally {
        this.busy.delete(id);
      }
    }
    this.logs?.record("warn", "files.trash.emptied", "The Trash was emptied", {
      items: removed,
      ...(refusals.length > 0 && { stayed: refusals.length }),
    });
    for (const stray of infos.filter((info) => !info.endsWith(".trashinfo") || NO_ENTRY.has(info))) {
      await fs.rm(join(infoDir, stray), { recursive: true, force: true });
    }
    if (refusals.length > 0) throw refusals[0];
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
