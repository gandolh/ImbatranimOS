import { randomBytes } from "crypto";
import { existsSync } from "fs";
import * as fs from "fs/promises";
import * as os from "os";
import { join } from "path";
import type { ConfigService } from "@nestjs/config";
import type { DataMovesService } from "../app-data/data-moves.service";
import { ArchiveService } from "../archive/archive.service";
import { DbService } from "../../db/db.service";
import { FilesService } from "../files/files.service";
import { TrashService } from "../files/trash.service";
import { makeLocalIdentity } from "../identity/testing";
import { LogService } from "../logs/log.service";
import { BackupService } from "./backup.service";

/** GNU tar and busybox's end differently when a file changes under them, and the image has busybox's. */
const BUSYBOX = "/bin/busybox";
const PROGRAMS = ["the first tar in PATH", ...(existsSync(BUSYBOX) ? ["busybox tar"] : [])];
const MIB = 1024 * 1024;
const WITH_MANY_BYTES_MS = 60_000;

describe.each(PROGRAMS)("a tar.gz of files that are being written, with %s", (program) => {
  let root: string;
  let home: string;
  let db: DbService;
  let archives: ArchiveService;
  let service: BackupService;
  /** Too many bytes for the pipes, and nothing gzip can make smaller: `tar` waits inside this file until it is read. */
  let film: Buffer;
  const prevRoot = process.env.FILES_ROOT;
  const prevPath = process.env.PATH;

  beforeEach(async () => {
    root = await fs.mkdtemp(join(os.tmpdir(), "imb-live-"));
    home = join(root, "home");
    process.env.FILES_ROOT = home;
    await fs.mkdir(join(home, ".imbatranim"), { recursive: true });
    if (program === "busybox tar") {
      await fs.mkdir(join(root, "bin"));
      await fs.symlink(BUSYBOX, join(root, "bin", "tar"));
      process.env.PATH = `${join(root, "bin")}:${prevPath}`;
    }
    film = randomBytes(8 * MIB);
    await fs.mkdir(join(home, "Videos"));
    await fs.writeFile(join(home, "Videos", "film"), film);

    db = new DbService({
      get: (key: string) => (key === "DB_PATH" ? join(home, ".imbatranim", "db.sqlite") : 24),
    } as unknown as ConfigService<never, true>);
    db.onModuleInit();
    const files = new FilesService();
    const logs = new LogService();
    await logs.onModuleInit();
    archives = new ArchiveService(files);
    const moves = { run: () => Promise.resolve() } as unknown as DataMovesService;
    service = new BackupService(files, archives, db, logs, makeLocalIdentity(db), moves, new TrashService(files));
  });

  afterEach(async () => {
    process.env.FILES_ROOT = prevRoot;
    process.env.PATH = prevPath;
    if (db.db.open) db.db.close();
    await fs.rm(root, { recursive: true, force: true });
  });

  /** Take a backup, and do `change` while `tar` is in the middle of the film. */
  async function backUpWhile(change: () => Promise<void>): Promise<string> {
    const backup = await service.openBackupStream();
    const ended = backup.done.then(
      () => null,
      (err: unknown) => err,
    );
    const chunks: Buffer[] = [];
    let bytes = 0;
    let changed = false;
    for await (const chunk of backup.stream as AsyncIterable<Buffer>) {
      chunks.push(chunk);
      bytes += chunk.length;
      if (!changed && bytes > MIB) {
        changed = true;
        await change();
      }
    }
    const err = await ended;
    await backup.dispose();
    if (err !== null) throw err as Error;
    const path = join(root, "backup.tar.gz");
    await fs.writeFile(path, Buffer.concat(chunks));
    return path;
  }

  it(
    "is a backup that restores, with what a growing file held when it was reached",
    async () => {
      const path = await backUpWhile(() => fs.appendFile(join(home, "Videos", "film"), "the next scene"));
      expect((await fs.stat(join(home, "Videos", "film"))).size).toBe(8 * MIB + 14);

      await service.apply((await service.inspect(path)).id);

      expect((await fs.readFile(join(home, "Videos", "film"))).equals(film)).toBe(true);
    },
    WITH_MANY_BYTES_MS,
  );

  it(
    "is no backup when a file lost what was still to be read",
    async () => {
      await expect(backUpWhile(() => fs.truncate(join(home, "Videos", "film"), 100))).rejects.toThrow("Backup failed");
    },
    WITH_MANY_BYTES_MS,
  );

  it(
    "is an archive made in Files, whose own folder changes as it is made",
    async () => {
      // `tar` makes the archive inside the folder that it packs, so the folder is never as it was.
      const made = await archives.compress("home", ["Videos"], "Videos/made.tar.gz", "targz");

      expect(made.entries).toBe(1);
      const { dest } = await archives.extract("home", "Videos/made.tar.gz", "copy");
      expect(dest).toBe("copy");
      expect((await fs.readFile(join(home, "copy", "Videos", "film"))).equals(film)).toBe(true);
    },
    WITH_MANY_BYTES_MS,
  );
});
