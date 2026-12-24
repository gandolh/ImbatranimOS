import * as fs from "fs/promises";
import { promises } from "fs";
import * as os from "os";
import { basename, join, sep } from "path";
import type { ConfigService } from "@nestjs/config";
import Database from "better-sqlite3";
import { FilesService } from "../files/files.service";
import { TrashService } from "../files/trash.service";
import { ArchiveService } from "../archive/archive.service";
import { DbService } from "../../db/db.service";
import { LogService } from "../logs/log.service";
import { makeLocalIdentity } from "../identity/testing";
import type { DataMovesService } from "../app-data/data-moves.service";
import { BackupService } from "./backup.service";

describe("BackupService — a restore keeps what came after the backup", () => {
  let home: string;
  let outside: string;
  let db: DbService;
  let logs: LogService;
  let trash: TrashService;
  let service: BackupService;
  const prevRoot = process.env.FILES_ROOT;
  const at = (...parts: string[]) => join(home, ...parts);
  const system = (...parts: string[]) => at(".imbatranim", ...parts);

  beforeEach(async () => {
    home = await fs.mkdtemp(join(os.tmpdir(), "imb-newer-home-"));
    outside = await fs.mkdtemp(join(os.tmpdir(), "imb-newer-out-"));
    process.env.FILES_ROOT = home;
    await fs.mkdir(system(), { recursive: true });
    await write("Documents/letter.txt", "dear world");
    await write("Pictures/cat.txt", "a cat");
    await write(".local/share/editor/state.json", "{}");

    const config = {
      get: (key: string) => (key === "DB_PATH" ? system("db.sqlite") : 24),
    } as unknown as ConfigService<never, true>;
    db = new DbService(config);
    db.onModuleInit();
    const files = new FilesService();
    logs = new LogService();
    await logs.onModuleInit();
    trash = new TrashService(files);
    service = new BackupService(
      files,
      new ArchiveService(files),
      db,
      logs,
      makeLocalIdentity(db),
      {
        run: () => Promise.resolve(),
      } as unknown as DataMovesService,
      trash,
    );
  });

  afterEach(async () => {
    jest.restoreAllMocks();
    process.env.FILES_ROOT = prevRoot;
    if (db.db.open) db.db.close();
    await fs.rm(home, { recursive: true, force: true });
    await fs.rm(outside, { recursive: true, force: true });
  });

  const write = async (rel: string, content: string): Promise<void> => {
    await fs.mkdir(join(at(rel), ".."), { recursive: true });
    await fs.writeFile(at(rel), content);
  };
  const read = (...parts: string[]) => fs.readFile(at(...parts), "utf8");

  const takeBackup = async (): Promise<string> => {
    const backup = await service.openBackupStream();
    const chunks: Buffer[] = [];
    backup.stream.on("data", (c: Buffer) => chunks.push(c));
    await backup.done;
    await backup.dispose();
    const dest = join(outside, "backup.tar.gz");
    await fs.writeFile(dest, Buffer.concat(chunks));
    return dest;
  };
  const restore = async (tarball: string) => service.apply((await service.inspect(tarball)).id);

  const scratch = async () => (await fs.readdir(home)).filter((n) => /^\.imbatranim-(restore|rollback)-/.test(n));

  const todos = () => (db.db.prepare("SELECT text FROM todos").all() as { text: string }[]).map((r) => r.text);
  const addTodo = (text: string) => db.db.prepare("INSERT INTO todos (text) VALUES (?)").run(text);

  /** The disk refuses the renames `refused` picks; every other one is real. */
  const refuseRename = (refused: (from: string, to: string) => boolean): void => {
    const real = promises.rename;
    jest
      .spyOn(promises, "rename")
      .mockImplementation((from, to) =>
        refused(String(from), String(to))
          ? Promise.reject(Object.assign(new Error("EIO: i/o error, rename"), { code: "EIO" }))
          : real(from, to),
      );
  };
  const loggedFolders = async () => {
    await logs.flush();
    const { entries } = await logs.tail({ q: "backup.old-files-kept" });
    return entries.map((e) => (e.meta as { folder: string }).folder);
  };

  it("puts back what the backup doesn't hold, and takes the backup's copy of what it does", async () => {
    await write(".imbatranim/browser-profile.key", "the key of this machine");
    await write(".imbatranim/apps/clock@b1/index.html", "clock");
    const tarball = await takeBackup();

    await write("Documents/letter.txt", "edited since");
    await write("Documents/new.txt", "written since");
    await write("Documents/Trip/plan.txt", "a new folder");
    await write("Pictures/dog.txt", "thrown away since");
    await trash.trash("Pictures/dog.txt");

    const answer = await restore(tarball);

    expect(await read("Documents/letter.txt")).toBe("dear world");
    expect(await read("Documents/new.txt")).toBe("written since");
    expect(await read("Documents/Trip/plan.txt")).toBe("a new folder");
    expect(await read(".imbatranim/browser-profile.key")).toBe("the key of this machine");
    expect(await read(".imbatranim/apps/clock@b1/index.html")).toBe("clock");
    expect((await trash.list()).map((e) => e.originalPath)).toEqual(["Pictures/dog.txt"]);
    await trash.restore("dog.txt");
    expect(await read("Pictures/dog.txt")).toBe("thrown away since");
    expect(answer).not.toHaveProperty("keptIn");
    expect(await scratch()).toEqual([]);
  });

  it("leaves no file of the old database beside the restored one", async () => {
    addTodo("in the backup");
    const tarball = await takeBackup();
    addTodo("after the backup");
    await write(".imbatranim/db.sqlite-journal", "an old journal");
    const oldFiles = ["db.sqlite", "db.sqlite-wal", "db.sqlite-shm", "db.sqlite-journal"];
    const oldInodes = await Promise.all(oldFiles.map(async (n) => (await fs.stat(system(n))).ino));

    await restore(tarball);

    const now = (await fs.readdir(system())).filter((n) => n.startsWith("db.sqlite"));
    expect(now).toContain("db.sqlite");
    expect(now).not.toContain("db.sqlite-journal");
    for (const name of now) expect(oldInodes).not.toContain((await fs.stat(system(name))).ino);
    expect(todos()).toEqual(["in the backup"]);
    db.db.close();
    const reopened = new Database(system("db.sqlite"), { readonly: true });
    expect(reopened.pragma("integrity_check", { simple: true })).toBe("ok");
    reopened.close();
  });

  it("sends to the Trash what the backup left no place for, with the place it had", async () => {
    await write("Documents/plan", "a file in the backup");
    await fs.mkdir(at("Documents/50% done"));
    const tarball = await takeBackup();
    await fs.rm(at("Documents/plan"));
    await write("Documents/plan/step.txt", "a folder since");
    await fs.rmdir(at("Documents/50% done"));
    await write("Documents/50% done", "a file since");
    await write("Pictures/dog.txt", "thrown away since");
    await trash.trash("Pictures/dog.txt");

    const answer = await restore(tarball);

    expect(answer).not.toHaveProperty("keptIn");
    expect(await read("Documents/plan")).toBe("a file in the backup");
    expect(await fs.readdir(at("Documents/50% done"))).toEqual([]);
    const binned = await trash.list();
    expect(binned.map((e) => e.originalPath).sort()).toEqual([
      "Documents/50% done",
      "Documents/plan",
      "Pictures/dog.txt",
    ]);
    const back = async (originalPath: string) =>
      (await trash.restore(binned.find((e) => e.originalPath === originalPath)!.id)).path;
    expect(await read(await back("Documents/plan"), "step.txt")).toBe("a folder since");
    expect(await read(await back("Documents/50% done"))).toBe("a file since");
  });

  it("lists in the Trash what it sent there, also when the Trash is emptied just before the file arrives", async () => {
    await write("Documents/plan", "a file in the backup");
    const tarball = await takeBackup();
    await fs.rm(at("Documents/plan"));
    await write("Documents/plan/step.txt", "a folder since");
    const real = promises.rename;
    const emptied: number[] = [];
    jest.spyOn(promises, "rename").mockImplementation(async (from, to) => {
      if (String(to).startsWith(at(".local/share/Trash/files"))) emptied.push((await trash.empty()).removed);
      return real(from, to);
    });

    await restore(tarball);

    expect(emptied).toEqual([0]);
    expect((await trash.list()).map((e) => e.originalPath)).toEqual(["Documents/plan"]);
  });

  it("counts as done when one file can't go back, and says which folder still holds it", async () => {
    const tarball = await takeBackup();
    await write("Documents/letter.txt", "edited since");
    for (const n of ["a", "b", "c"]) await write(`Documents/new-${n}.txt`, `written since, ${n}`);
    refuseRename((from) => from.includes(".imbatranim-rollback-") && from.endsWith("new-b.txt"));

    const answer = await restore(tarball);

    const folder = (await scratch())[0];
    expect(folder).toMatch(/^\.imbatranim-rollback-/);
    expect(answer).toMatchObject({ keptIn: folder });
    expect(await read("Documents/letter.txt")).toBe("dear world");
    expect(await read("Documents/new-a.txt")).toBe("written since, a");
    expect(await read("Documents/new-c.txt")).toBe("written since, c");
    expect(await read(folder, "Documents/new-b.txt")).toBe("written since, b");
    expect(await read(folder, "Documents/letter.txt")).toBe("edited since");
    expect(await loggedFolders()).toEqual([folder]);
  });

  it("keeps the old files, and says where, when the undo of a failed restore fails too", async () => {
    addTodo("in the backup");
    const tarball = await takeBackup();
    addTodo("after the backup");
    await write("Documents/letter.txt", "edited since");
    await write("Documents/new.txt", "written since");
    await write("Pictures/cat.txt", "another cat");
    jest.spyOn(db, "replaceWith").mockImplementationOnce(() => {
      throw new Error("injected: the snapshot would not open");
    });
    refuseRename((from, to) => from.includes(".imbatranim-rollback-") && to === at("Documents"));

    const failure = await restore(tarball).then(
      () => null,
      (err: Error) => err,
    );

    const left = await scratch();
    expect(left).toHaveLength(1);
    expect(left[0]).toMatch(/^\.imbatranim-rollback-/);
    expect(failure?.message).toContain(left[0]);
    expect(await read(left[0], "Documents/letter.txt")).toBe("edited since");
    expect(await read(left[0], "Documents/new.txt")).toBe("written since");
    expect(await read("Pictures/cat.txt")).toBe("another cat");
    expect(todos()).toEqual(["in the backup", "after the backup"]);
    expect(await loggedFolders()).toEqual(left);
  });

  it("makes no database when the undo can't bring the old one back, and says where it is", async () => {
    addTodo("the owner's");
    const tarball = await takeBackup();
    jest.spyOn(db, "replaceWith").mockImplementationOnce(() => {
      throw new Error("injected: the snapshot would not open");
    });
    refuseRename((from, to) => from === system() && to.includes(".imbatranim-restore-"));

    await expect(restore(tarball)).rejects.toThrow("some of your files could not go back");

    const [folder] = await scratch();
    expect(await fs.readdir(system())).not.toContain("db.sqlite");
    expect(await fs.readdir(at(folder, ".imbatranim"))).toContain("db.sqlite");
    expect(db.db.open).toBe(false);
    expect(db.migrationFailure).toContain(folder);
  });

  it("puts everything back when a rename fails in the middle of the swap", async () => {
    const tarball = await takeBackup();
    await write("Documents/letter.txt", "edited since");
    await write("Pictures/cat.txt", "another cat");
    const swapped: string[] = [];
    refuseRename((from, to) => {
      if (!from.includes(".imbatranim-restore-") || !to.startsWith(home + sep)) return false;
      swapped.push(basename(to));
      return swapped.length === 2;
    });

    await expect(restore(tarball)).rejects.toThrow("EIO");

    expect(swapped).toHaveLength(2);
    expect(await read("Documents/letter.txt")).toBe("edited since");
    expect(await read("Pictures/cat.txt")).toBe("another cat");
    expect(await scratch()).toEqual([]);
  });

  it("starts by deleting a restore's leftover copy, and by naming the old files it leaves alone", async () => {
    await write(".imbatranim-restore-1/Documents/letter.txt", "the backup's copy");
    await write(".imbatranim-rollback-1/Documents/letter.txt", "the only copy");

    await service.onApplicationBootstrap();

    expect(await scratch()).toEqual([".imbatranim-rollback-1"]);
    expect(await read(".imbatranim-rollback-1/Documents/letter.txt")).toBe("the only copy");
    expect(await loggedFolders()).toEqual([".imbatranim-rollback-1"]);
  });
});
