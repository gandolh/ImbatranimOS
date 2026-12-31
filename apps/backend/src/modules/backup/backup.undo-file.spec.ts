import { type ChildProcess, execFileSync, spawn } from "child_process";
import { createHash } from "crypto";
import nodeFs, { promises } from "fs";
import * as fs from "fs/promises";
import { tmpdir } from "os";
import { basename, dirname, join, relative } from "path";
import Database from "better-sqlite3";
import {
  backUp,
  compileBackend,
  homeOf,
  inAProcess,
  type Place,
  startMachine,
} from "../../../test/fixtures/stopped-restore";
import { DbService } from "../../db/db.service";
import { LocalIdentityService } from "../local-identity/local-identity.service";
import { LogService } from "../logs/log.service";

const UNDO_FILE = ".imbatranim-undo.json";
const DONE_FILE = ".imbatranim-undo-done.json";
const OLD_DATABASE = ".imbatranim-undo-database";
const NOTICE_FILE = ".imbatranim-undo-notice";
const MARK_FILE = ".imbatranim-undo-open";
const KEPT_FILE = ".imbatranim-undo-kept";
const KEPT_FAILED_FILE = ".imbatranim-undo-kept-failed";
const UNDONE = { title: "A restore was interrupted", body: "Your files are as they were before it." };
/** A restore and the start after it take a second, and more than Jest's five on a busy machine. */
jest.setTimeout(30_000);
const refused = () => Object.assign(new Error("EIO: i/o error"), { code: "EIO" });

describe("a restore's undo file", () => {
  let place: Place;
  let machine: Awaited<ReturnType<typeof startMachine>>;
  let program: ChildProcess | undefined;
  const prevRoot = process.env.FILES_ROOT;
  const prevPath = process.env.PATH;
  const at = (...parts: string[]) => join(homeOf(place), ...parts);
  const read = (...parts: string[]) => fs.readFile(at(...parts), "utf8");
  const write = async (rel: string, content: string): Promise<void> => {
    await fs.mkdir(dirname(at(rel)), { recursive: true });
    await fs.writeFile(at(rel), content);
  };
  const addTodo = (text: string) => machine.db.db.prepare("INSERT INTO todos (text) VALUES (?)").run(text);
  const todosIn = (db: Database.Database) =>
    (db.prepare("SELECT text FROM todos").all() as { text: string }[]).map((row) => row.text);
  const todos = () => todosIn(machine.db.db);
  const ofRestores = async () => (await fs.readdir(homeOf(place))).filter((n) => n.startsWith(".imbatranim-")).sort();
  /** What restores left in the home, but for the notice's file, which waits for whoever asks first. */
  const leftovers = async () => (await ofRestores()).filter((n) => n !== NOTICE_FILE);
  const restart = async () => {
    machine.db.onApplicationShutdown();
    machine = await startMachine(place);
  };

  beforeEach(async () => {
    place = { root: await fs.mkdtemp(join(tmpdir(), "imb-undo-file-")), db: "home/.imbatranim/db.sqlite" };
    await write("Documents/letter.txt", "dear world");
    await fs.mkdir(at(".imbatranim"));
    jest.spyOn(console, "error").mockImplementation(() => undefined);
  });

  afterEach(async () => {
    jest.restoreAllMocks();
    program?.kill("SIGKILL");
    program = undefined;
    machine.db.onApplicationShutdown();
    if (prevRoot === undefined) delete process.env.FILES_ROOT;
    else process.env.FILES_ROOT = prevRoot;
    process.env.PATH = prevPath;
    execFileSync("chmod", ["-R", "u+rwX", place.root]);
    await fs.rm(place.root, { recursive: true, force: true });
  });

  /** A machine with a backup that has Music, which the home has no more, and a letter edited since. */
  const withBackup = async (extra: Record<string, string> = {}, before?: () => void) => {
    machine = await startMachine(place);
    addTodo("in the backup");
    before?.();
    await write("Music/song.txt", "la la");
    for (const [rel, content] of Object.entries(extra)) await write(rel, content);
    const tarball = join(place.root, "backup.tar.gz");
    await backUp(machine.service, tarball);
    await fs.rm(at("Music"), { recursive: true });
    await write("Documents/letter.txt", "edited since");
    addTodo("since the backup");
    return async () => machine.service.apply((await machine.service.inspect(tarball)).id);
  };

  /** Another program that has the database open: it ran `sql`, and stays. */
  const openElsewhere = async (sql: string): Promise<ChildProcess> => {
    const code = `const db = new (require("better-sqlite3"))(process.argv[1]);
      db.exec(process.argv[2]); process.stdin.resume(); console.log("open");`;
    const child = spawn(process.execPath, ["-e", code, join(place.root, place.db), sql], {
      stdio: ["pipe", "pipe", "inherit"],
    });
    program = child;
    await new Promise((resolve, reject) => {
      child.stdout.once("data", resolve);
      child.once("exit", () => reject(new Error("the other program ended by itself")));
    });
    return child;
  };

  /** Everything in the home but the system log: name, mode, size and checksum. */
  const homeNow = async (): Promise<string[]> => {
    const all = await fs.readdir(homeOf(place), { recursive: true, withFileTypes: true });
    const lines = all.map(async (entry) => {
      const path = join(entry.parentPath, entry.name);
      const { mode } = await fs.lstat(path);
      const bytes = entry.isFile() ? await fs.readFile(path) : Buffer.alloc(0);
      const sum = createHash("sha256").update(bytes).digest("hex");
      return `${relative(homeOf(place), path)} ${mode.toString(8)} ${bytes.length} ${sum}`;
    });
    return (await Promise.all(lines)).filter((line) => !line.startsWith(".imbatranim/logs/system.log")).sort();
  };

  /** From here on the program `sync` is this script, in the folder of the test. */
  const syncIs = async (script: string): Promise<void> => {
    const bin = join(place.root, "bin");
    await fs.mkdir(bin);
    await fs.writeFile(join(bin, "sync"), `#!/bin/sh\n${script}\n`, { mode: 0o755 });
    process.env.PATH = `${bin}:${prevPath}`;
  };

  /**
   * What the restore moves and what it has written out, one line each, in one order for the program
   * `sync` and for this process. The moves between two others are one line.
   */
  const watchDisk = async (): Promise<() => Promise<string[]>> => {
    const log = join(place.root, "order.txt");
    const undoFile = `rollback/${UNDO_FILE}`;
    const doneFile = `rollback/${DONE_FILE}`;
    const short = (path: string) =>
      relative(place.root, path).replace(/^home\/\.imbatranim-(restore|rollback)-[0-9a-f-]{36}/, "$1");
    const note = (line: string) => nodeFs.appendFileSync(log, `${line}\n`);
    const moved = (to: unknown) => {
      const place = short(String(to));
      note([undoFile, doneFile, short(databaseAt())].includes(place) ? `rename to ${place}` : "moves");
    };
    const databaseAt = () => join(place.root, place.db);
    const { renameSync, fsyncSync } = nodeFs;
    const { rename } = promises;
    jest.spyOn(nodeFs, "renameSync").mockImplementation((from, to) => {
      renameSync(from, to);
      moved(to);
    });
    jest.spyOn(promises, "rename").mockImplementation(async (from, to) => {
      await rename(from, to);
      moved(to);
    });
    jest.spyOn(nodeFs, "fsyncSync").mockImplementation((fd) => {
      fsyncSync(fd);
      note(`sync ${short(nodeFs.readlinkSync(`/proc/self/fd/${fd}`))}`);
    });
    await syncIs(`/bin/sync "$@" && [ -f "$2/Music/song.txt" ] && echo "sync $1 $2" >> "${log}"`);
    return async () => {
      const lines = (await fs.readFile(log, "utf8")).trimEnd().split("\n");
      const named = lines.map((line) => (line.startsWith("sync -f ") ? `sync -f ${short(line.slice(8))}` : line));
      return named.filter((line, i) => line !== "moves" || named[i - 1] !== "moves");
    };
  };

  /** The restore fails once the backup's database is in, as its last part does. */
  const failLate = () =>
    jest.spyOn(LocalIdentityService.prototype, "revokeAll").mockImplementationOnce(() => {
      throw new Error("injected: the sign-ins could not be ended");
    });

  /** The disk refuses to delete the undo file, `times` times. */
  const keepUndoFile = (times: number) => {
    const real = nodeFs.rmSync;
    let left = times;
    jest.spyOn(nodeFs, "rmSync").mockImplementation((path, options) => {
      if (String(path).endsWith(UNDO_FILE) && left-- > 0) throw refused();
      real(path, options);
    });
  };

  /** The disk refuses the last step of the restore, which gives the undo file its other name. */
  const refuseLastStep = () => {
    const real = nodeFs.renameSync;
    jest.spyOn(nodeFs, "renameSync").mockImplementation((from, to) => {
      if (String(to).endsWith(DONE_FILE)) throw refused();
      real(from, to);
    });
  };

  /** `restore` goes up to its last step and never further, and the machine is off: a stop there leaves it like this. */
  const stopBeforeLastStep = async (restore: () => Promise<unknown>): Promise<void> => {
    const { rm } = promises;
    await new Promise<void>((stopped, failed) => {
      jest.spyOn(promises, "rm").mockImplementation(async (path, options) => {
        await rm(path, options);
        if (!String(path).endsWith("/backup-staging")) return;
        stopped();
        await new Promise(() => undefined);
      });
      restore().then(() => failed(new Error("the restore went on to its end")), failed);
    });
    machine.db.onApplicationShutdown();
    jest.restoreAllMocks();
    jest.spyOn(console, "error").mockImplementation(() => undefined);
  };

  /** How SQLite writes a commit out: 2 is at once ("full"), 1 is when the system does it ("normal"). */
  const syncLevel = (db: Database.Database) => db.pragma("synchronous", { simple: true });

  type Entry = { name: string; existed: boolean; mode?: unknown; staged?: unknown };
  const planOf = (entries: Entry[], database: string | null) =>
    JSON.stringify({ staging: ".imbatranim-restore-1", entries, database });

  /** Write the undo file as a restore does, with what the backup's entry of each name is like, wherever that lies now. */
  const writePlan = async (entries: Entry[], database: string | null): Promise<void> => {
    const plan = entries.map((entry) => {
      const waiting = at(".imbatranim-restore-1", entry.name);
      const theBackups = nodeFs.existsSync(waiting) ? waiting : at(entry.name);
      const { ino, size, mtimeNs } = nodeFs.lstatSync(theBackups, { bigint: true });
      return { ...entry, staged: { number: String(ino), size: String(size), time: String(mtimeNs) } };
    });
    await write(join(".imbatranim-rollback-1", UNDO_FILE), planOf(plan, database));
  };

  /** What a stop leaves in the middle of a swap: the letters are parked, the backup's are in, Music is not yet. */
  const cutShort = async (): Promise<void> => {
    machine = await startMachine(place);
    addTodo("the owner's");
    machine.db.onApplicationShutdown();
    await write(".imbatranim-rollback-1/Documents/letter.txt", "edited since");
    await write(".imbatranim-restore-1/Music/song.txt", "la la");
    await write(".imbatranim-restore-1/.imbatranim/backup-staging/db.sqlite", "the backup's");
    const entries = [
      { name: "Documents", existed: true },
      { name: "Music", existed: false },
      { name: ".imbatranim", existed: true },
    ];
    await writePlan(entries, null);
  };

  /** The restore's own undo can't move the old Documents back. */
  const keepDocumentsAway = () => {
    const real = promises.rename;
    jest
      .spyOn(promises, "rename")
      .mockImplementation((from, to) =>
        String(to) === at("Documents") && String(from).includes("rollback")
          ? Promise.reject(refused())
          : real(from, to),
      );
  };

  it("goes when the restore undid itself, and no start touches what was made since", async () => {
    const restore = await withBackup();
    failLate();
    keepDocumentsAway();

    await expect(restore()).rejects.toThrow("some of your files could not go back");
    jest.restoreAllMocks();
    const [folder] = await leftovers();
    expect(await fs.readdir(at(folder))).toEqual(["Documents"]);
    await write("Documents/letter.txt", "written after the failure");
    await write("Music/mine.txt", "made after the failure");
    await restart();

    expect(await read("Documents/letter.txt")).toBe("written after the failure");
    expect(await read("Music/mine.txt")).toBe("made after the failure");
    expect(await read(folder, "Documents/letter.txt")).toBe("edited since");
    expect(todos()).toEqual(["in the backup", "since the backup"]);
    expect(machine.service.claimNotice()).toBeNull();
  });

  it("is the last thing a restore needs: when it can't be renamed, the restore undoes itself", async () => {
    const restore = await withBackup();
    refuseLastStep();

    await expect(restore()).rejects.toThrow("EIO");

    expect(await read("Documents/letter.txt")).toBe("edited since");
    expect(todos()).toEqual(["in the backup", "since the backup"]);
    expect(await leftovers()).toEqual([]);
    expect(await fs.readdir(homeOf(place))).not.toContain("Music");
  });

  it("keeps the staged copy beside it when it can't go at all, so the next start sees what is back", async () => {
    const restore = await withBackup();
    refuseLastStep();
    keepUndoFile(1);
    await expect(restore()).rejects.toThrow("EIO");
    expect((await leftovers()).map((n) => n.split("-")[1])).toEqual(["restore", "rollback"]);
    await write("Music/mine.txt", "made after the failure");
    await write("Documents/letter.txt", "written after the failure");

    await restart();

    expect(await read("Music/mine.txt")).toBe("made after the failure");
    expect(await read("Documents/letter.txt")).toBe("written after the failure");
    expect(await leftovers()).toEqual([]);
  });

  it("keeps the desktop closed, and everything where it is, while a step of the undo fails", async () => {
    await cutShort();
    const real = nodeFs.renameSync;
    jest.spyOn(nodeFs, "renameSync").mockImplementation((from, to) => {
      if (String(to) === at("Documents")) throw refused();
      real(from, to);
    });

    machine = await startMachine(place);

    expect(machine.db.migrationFailure).toContain("putting the old files back failed: EIO");
    expect(machine.db.migrationFailure).toContain(".imbatranim-rollback-1");
    expect(machine.service.claimNotice()).toBeNull();
    expect(await leftovers()).toEqual([".imbatranim-restore-1", ".imbatranim-rollback-1"]);
    expect(await read(".imbatranim-rollback-1/Documents/letter.txt")).toBe("edited since");
    expect(await read(".imbatranim-restore-1/Documents/letter.txt")).toBe("dear world");
    expect(await read(".imbatranim-restore-1/Music/song.txt")).toBe("la la");

    jest.restoreAllMocks();
    machine = await startMachine(place);

    expect(machine.db.migrationFailure).toBeNull();
    expect(await read("Documents/letter.txt")).toBe("edited since");
    expect(todos()).toEqual(["the owner's"]);
    expect(await leftovers()).toEqual([]);
  });

  const documentsAs = (staged: unknown): Entry => ({ name: "Documents", existed: true, staged });

  /** A database with its log and all, which isn't this machine's. */
  const another = () => join(place.root, "another/db.sqlite");
  const OF_ANOTHER = ["", "-wal", "-shm", "-journal"];

  it.each([
    ["is no JSON", () => "{"],
    ["leads out of the home", () => planOf([{ name: "../x", existed: false }], null)],
    ["names no staging folder", () => '{"staging":"Documents","entries":[],"database":null}'],
    ["names another database", () => planOf([{ name: "Documents", existed: true }], another())],
    ["has a mode in words", () => planOf([{ name: "Documents", existed: true, mode: "555" }], null)],
    ["has a mode that is none", () => planOf([{ name: "Documents", existed: true, mode: 0o10000 }], null)],
    ["has a file number that is no text", () => planOf([documentsAs({ number: 1, size: "4096", time: "1" })], null)],
    ["has a size that is no number", () => planOf([documentsAs({ number: "1", size: "4 kB", time: "1" })], null)],
    ["lacks the time of an entry", () => planOf([documentsAs({ number: "1", size: "4096" })], null)],
    ["says nothing of an entry in words", () => planOf([documentsAs(null)], null)],
  ])("keeps the desktop closed, and moves nothing, when it %s", async (_, text) => {
    await cutShort();
    await write(join(".imbatranim-rollback-1", UNDO_FILE), text());
    await write(join(".imbatranim-rollback-1", OLD_DATABASE), "the old database");
    await fs.mkdir(dirname(another()));
    for (const suffix of OF_ANOTHER) await fs.writeFile(another() + suffix, `another one's ${suffix}`);

    machine = await startMachine(place);

    expect(machine.db.migrationFailure).toContain("putting the old files back failed");
    expect(machine.db.migrationFailure).toContain(".imbatranim-rollback-1");
    expect(await read("Documents/letter.txt")).toBe("dear world");
    expect(await read(".imbatranim-rollback-1/Documents/letter.txt")).toBe("edited since");
    expect(await read(".imbatranim-rollback-1", OLD_DATABASE)).toBe("the old database");
    expect(await leftovers()).toEqual([".imbatranim-restore-1", ".imbatranim-rollback-1"]);
    for (const suffix of OF_ANOTHER) {
      expect(await fs.readFile(another() + suffix, "utf8")).toBe(`another one's ${suffix}`);
    }
  });

  it("keeps the desktop closed, and moves nothing, when it can't be read", async () => {
    await cutShort();
    await fs.rm(at(".imbatranim-rollback-1", UNDO_FILE));
    await fs.mkdir(at(".imbatranim-rollback-1", UNDO_FILE));

    machine = await startMachine(place);

    expect(machine.db.migrationFailure).toContain("EISDIR");
    expect(await read("Documents/letter.txt")).toBe("dear world");
    expect(await read(".imbatranim-rollback-1/Documents/letter.txt")).toBe("edited since");
    expect(await leftovers()).toEqual([".imbatranim-restore-1", ".imbatranim-rollback-1"]);
  });

  it.each(["data/db.sqlite", "home/db.sqlite"])(
    "puts the old database back over the backup's at %s, which is this machine's own place",
    async (db) => {
      place.db = db;
      const own = join(place.root, db);
      await fs.mkdir(dirname(own), { recursive: true });
      machine = await startMachine(place);
      addTodo("the owner's");
      machine.db.onApplicationShutdown();
      await write(join(".imbatranim-rollback-1", UNDO_FILE), planOf([], own));
      await fs.rename(own, at(".imbatranim-rollback-1", OLD_DATABASE));
      for (const suffix of ["", "-wal"]) await fs.writeFile(own + suffix, "the backup's");

      machine = await startMachine(place);

      expect(machine.db.migrationFailure).toBeNull();
      expect(todos()).toEqual(["the owner's"]);
      expect(await leftovers()).toEqual([]);
    },
  );

  it("leaves an old entry that never moved alone, also when somebody deleted the staged copy", async () => {
    await cutShort();
    await fs.rm(at(".imbatranim-restore-1"), { recursive: true });

    machine = await startMachine(place);

    expect(machine.db.migrationFailure).toBeNull();
    expect(todos()).toEqual(["the owner's"]);
    expect(await read("Documents/letter.txt")).toBe("edited since");
  });

  it("makes room when something new lies in the place of an old folder", async () => {
    await cutShort();
    await fs.rename(at("Documents"), at(".imbatranim-restore-1/Documents"));
    await write("Documents/log.txt", "made by a start that stayed closed");

    machine = await startMachine(place);

    expect(machine.db.migrationFailure).toBeNull();
    expect(await fs.readdir(at("Documents"))).toEqual(["letter.txt"]);
    expect(await read("Documents/letter.txt")).toBe("edited since");
  });

  describe("the notice about an undone restore", () => {
    const logged = async () => (await machine.logs.tail({ q: "backup.restore-undone" })).entries.length;

    it("waits until somebody asks, however often the machine starts, and is told once", async () => {
      await cutShort();
      machine = await startMachine(place);
      expect(await fs.readFile(at(NOTICE_FILE), "utf8")).toBe("");
      const rest = async () => (await homeNow()).filter((line) => !line.startsWith(NOTICE_FILE));
      const before = await rest();
      await restart();
      await restart();

      expect(machine.service.claimNotice()).toEqual(UNDONE);
      expect(machine.service.claimNotice()).toBeNull();

      expect(await homeNow()).toEqual(before);
      expect(await logged()).toBe(1);
      await restart();
      expect(machine.service.claimNotice()).toBeNull();
      expect(todos()).toEqual(["the owner's"]);
    });

    it("isn't in a backup", async () => {
      await cutShort();
      machine = await startMachine(place);
      const tarball = join(place.root, "backup.tar.gz");

      await backUp(machine.service, tarball);

      expect(await ofRestores()).toEqual([NOTICE_FILE]);
      const names = execFileSync("tar", ["-tzf", tarball], { encoding: "utf8" }).split("\n");
      expect(names).toContain("./Documents/letter.txt");
      expect(names.filter((name) => name.includes("undo"))).toEqual([]);
    });

    it("comes once more after the next start when its file can't go", async () => {
      await cutShort();
      machine = await startMachine(place);
      const real = nodeFs.rmSync;
      const spy = jest.spyOn(nodeFs, "rmSync").mockImplementation((path, options) => {
        if (String(path) === at(NOTICE_FILE)) throw refused();
        real(path, options);
      });

      expect(machine.service.claimNotice()).toEqual(UNDONE);
      expect(machine.service.claimNotice()).toBeNull();

      spy.mockRestore();
      await restart();
      expect(machine.service.claimNotice()).toEqual(UNDONE);
      expect(await ofRestores()).toEqual([]);
    });

    it("is there before the undo file goes, so a stop between the two loses nothing", async () => {
      await cutShort();
      keepUndoFile(1);
      machine = await startMachine(place);
      expect(machine.db.migrationFailure).toContain("EIO");
      expect(await ofRestores()).toEqual([".imbatranim-restore-1", ".imbatranim-rollback-1", NOTICE_FILE]);

      await fs.rm(at(".imbatranim-rollback-1", UNDO_FILE));
      machine = await startMachine(place);

      expect(machine.service.claimNotice()).toEqual(UNDONE);
      expect(await ofRestores()).toEqual([]);
    });

    it("comes from the start that did the undo alone when the disk takes no new file", async () => {
      await cutShort();
      const real = nodeFs.openSync;
      jest.spyOn(nodeFs, "openSync").mockImplementation((path, ...how) => {
        if (String(path) === at(NOTICE_FILE)) throw Object.assign(new Error("ENOSPC"), { code: "ENOSPC" });
        return real(path, ...how);
      });

      machine = await startMachine(place);

      expect(machine.db.migrationFailure).toBeNull();
      expect(await read("Documents/letter.txt")).toBe("edited since");
      expect(machine.service.claimNotice()).toEqual(UNDONE);
      expect(await ofRestores()).toEqual([]);
    });

    it("doesn't come when a failed restore undid itself and only its undo file stayed", async () => {
      const restore = await withBackup();
      refuseLastStep();
      keepUndoFile(1);
      await expect(restore()).rejects.toThrow("EIO");
      jest.restoreAllMocks();

      await restart();

      expect(machine.service.claimNotice()).toBeNull();
      expect(await logged()).toBe(0);
      expect(await ofRestores()).toEqual([]);
    });

    it("comes when a start moves an old folder back after the desktop went on", async () => {
      const restore = await withBackup();
      failLate();
      keepDocumentsAway();
      keepUndoFile(1);
      await expect(restore()).rejects.toThrow("some of your files could not go back");
      jest.restoreAllMocks();

      await restart();

      expect(await read("Documents/letter.txt")).toBe("edited since");
      expect(machine.service.claimNotice()).toEqual(UNDONE);
      expect(await logged()).toBe(1);
    });

    it("is there before the first move, and waits until the undo is done", async () => {
      await cutShort();
      await write(join(".imbatranim-rollback-1", MARK_FILE), "");
      const real = nodeFs.renameSync;
      const there: boolean[] = [];
      jest.spyOn(nodeFs, "renameSync").mockImplementation((from, to) => {
        there.push(nodeFs.existsSync(at(NOTICE_FILE)));
        if (there.length === 2) throw refused();
        real(from, to);
      });

      machine = await startMachine(place);

      expect(there).toEqual([true, true]);
      expect(machine.db.migrationFailure).toContain("EIO");
      expect(machine.service.claimNotice()).toBeNull();
      expect(await logged()).toBe(0);
      machine = await startMachine(place);
      expect(machine.db.migrationFailure).toBeNull();
      expect(machine.service.claimNotice()).toEqual(UNDONE);
      expect(await logged()).toBe(1);
    });

    /** A start that undid a restore and stopped before its line was in the log. */
    const stoppedBeforeTheLine = async () => {
      await cutShort();
      const record = jest.spyOn(LogService.prototype, "record").mockImplementation(() => undefined);
      machine = await startMachine(place);
      record.mockRestore();
      expect(await fs.readFile(at(NOTICE_FILE), "utf8")).toBe("");
    };

    it("has its line in the log from the next start when the first one stopped before it", async () => {
      await stoppedBeforeTheLine();
      expect(await logged()).toBe(0);

      await restart();
      await restart();

      expect(await logged()).toBe(1);
      expect(machine.service.claimNotice()).toEqual(UNDONE);
    });

    it("has a line of its own when the log has one about an earlier restore", async () => {
      await cutShort();
      machine = await startMachine(place);
      expect(machine.service.claimNotice()).toEqual(UNDONE);
      machine.db.onApplicationShutdown();
      await stoppedBeforeTheLine();
      expect(await logged()).toBe(1);

      await restart();

      expect(await logged()).toBe(2);
    });

    it("has a line of its own also when nobody asked about an earlier restore", async () => {
      await cutShort();
      machine = await startMachine(place);
      machine.db.onApplicationShutdown();
      await stoppedBeforeTheLine();
      expect(await logged()).toBe(1);

      await restart();
      await restart();

      expect(await logged()).toBe(2);
      expect(machine.service.claimNotice()).toEqual(UNDONE);
    });

    it("comes all the same when its file is there already and the disk refuses it a new time", async () => {
      await cutShort();
      await write(NOTICE_FILE, "");
      let refusals = 0;
      for (const name of ["utimesSync", "lutimesSync", "futimesSync"] as const) {
        jest.spyOn(nodeFs, name).mockImplementation(() => {
          refusals++;
          throw refused();
        });
      }

      machine = await startMachine(place);

      expect(refusals).toBe(1);
      expect(machine.db.migrationFailure).toBeNull();
      expect(await read("Documents/letter.txt")).toBe("edited since");
      expect(machine.service.claimNotice()).toEqual(UNDONE);
      expect(await ofRestores()).toEqual([]);
    });

    it("has its line also when an older log can't be read", async () => {
      await stoppedBeforeTheLine();
      await write(".imbatranim/logs/system.log.1", "older");
      await fs.chmod(at(".imbatranim/logs/system.log.1"), 0);

      await restart();

      expect((await read(".imbatranim/logs/system.log")).split("backup.restore-undone")).toHaveLength(2);
      expect(machine.service.claimNotice()).toEqual(UNDONE);
    });

    describe("when somebody has something else of its name", () => {
      let scratch: string;
      let backend: string;
      const LIMIT = 30_000;

      beforeAll(async () => {
        scratch = await fs.mkdtemp(join(tmpdir(), "imb-undo-notice-"));
        backend = compileBackend(scratch);
      }, 60_000);
      afterAll(() => fs.rm(scratch, { recursive: true, force: true }));

      it.each([
        ["a folder", () => write(join(NOTICE_FILE, "mine.txt"), "mine"), () => read(NOTICE_FILE, "mine.txt"), "mine"],
        [
          "a link",
          () => fs.symlink("not-there", at(NOTICE_FILE)),
          async () => [await fs.readlink(at(NOTICE_FILE)), nodeFs.existsSync(at("not-there"))],
          ["not-there", false],
        ],
        [
          "a link to a file",
          () => fs.symlink("Documents/letter.txt", at(NOTICE_FILE)),
          async () => [await fs.readlink(at(NOTICE_FILE)), await read("Documents/letter.txt")],
          ["Documents/letter.txt", "edited since"],
        ],
        [
          "a pipe",
          () => Promise.resolve(execFileSync("mkfifo", [at(NOTICE_FILE)])),
          async () => (await fs.lstat(at(NOTICE_FILE))).isFIFO(),
          true,
        ],
      ])(
        "leaves %s alone, and it brings no notice",
        async (_, make, look, content) => {
          await cutShort();
          await make();

          await inAProcess(backend, { does: "start", place, last: 0 }, LIMIT);

          expect(await look()).toEqual(content);
          machine = await startMachine(place);
          expect(machine.db.migrationFailure).toBeNull();
          expect(machine.service.claimNotice()).toBeNull();
          expect(await logged()).toBe(1);

          machine.db.onApplicationShutdown();
          await cutShort();
          machine = await startMachine(place);
          expect(machine.service.claimNotice()).toEqual(UNDONE);
          expect(await look()).toEqual(content);
          expect(await ofRestores()).toEqual([NOTICE_FILE]);
        },
        2 * LIMIT,
      );

      it.each([
        ["a folder", () => fs.mkdir(at(NOTICE_FILE))],
        ["a link", () => fs.symlink("not-there", at(NOTICE_FILE))],
        ["a link to a file", () => fs.symlink("mine.txt", at(NOTICE_FILE))],
        ["a pipe", () => Promise.resolve(execFileSync("mkfifo", [at(NOTICE_FILE)]))],
      ])(
        "changes nothing about %s, not its times either",
        async (_, make) => {
          await write("mine.txt", "mine");
          await make();
          const look = () =>
            Promise.all(
              [NOTICE_FILE, "mine.txt"].map(async (name) => {
                const { ino, mode, size, mtimeNs, ctimeNs } = await fs.lstat(at(name), { bigint: true });
                return { name, ino, mode, size, mtimeNs, ctimeNs };
              }),
            );
          const before = await look();
          await cutShort();

          await inAProcess(backend, { does: "start", place, last: 0 }, LIMIT);

          expect(await read("Documents/letter.txt")).toBe("edited since");
          expect(await look()).toEqual(before);
        },
        2 * LIMIT,
      );
    });
  });

  const newerIn = async (folder: string) => (await fs.readdir(at(folder))).filter((n) => n.startsWith("newer-")).sort();

  it("has what was made in an old folder's place kept beside it, when it couldn't go either", async () => {
    const restore = await withBackup();
    failLate();
    keepDocumentsAway();
    keepUndoFile(1);
    await expect(restore()).rejects.toThrow("some of your files could not go back");
    jest.restoreAllMocks();
    await write("Documents/new work.txt", "written after the failure");

    await restart();

    expect(machine.db.migrationFailure).toBeNull();
    expect(await fs.readdir(at("Documents"))).toEqual(["letter.txt"]);
    expect(await read("Documents/letter.txt")).toBe("edited since");
    const folders = await leftovers();
    expect(folders).toEqual([expect.stringMatching(/^\.imbatranim-rollback-/)]);
    const kept = await newerIn(folders[0]);
    expect(kept).toEqual([expect.stringMatching(/^newer-.*-Documents$/)]);
    const { entries } = await machine.logs.tail({ q: "An earlier restore left files behind" });
    expect(entries.map((entry) => entry.msg)).toEqual([expect.stringContaining(folders[0])]);
    await restart();
    expect(await read(folders[0], kept[0], "new work.txt")).toBe("written after the failure");
  });

  it.each([
    ["Documents", "Documents"],
    ["the system's folder", ".imbatranim"],
    ["a name of 254 bytes", "ț".repeat(127)],
  ])("has every file kept that was made at %s while an undo stopped there twice", async (_, name) => {
    machine = await startMachine(place);
    addTodo("the owner's");
    machine.db.onApplicationShutdown();
    await write(`${name}/old.txt`, "the owner's");
    await fs.mkdir(at(".imbatranim-rollback-1"));
    await fs.rename(at(name), at(".imbatranim-rollback-1", name));
    await write(join(name, "backup.txt"), "the backup's");
    await fs.mkdir(at(".imbatranim-restore-1"));
    await writePlan([{ name, existed: true }], null);
    const real = nodeFs.renameSync;
    let refusals = 2;
    jest.spyOn(nodeFs, "renameSync").mockImplementation((from, to) => {
      if (String(to) === at(name) && refusals-- > 0) throw refused();
      real(from, to);
    });

    for (const made of ["first.txt", "second.txt"]) {
      machine = await startMachine(place);
      expect(machine.db.migrationFailure).toContain("EIO");
      await write(join(name, made), `the ${made}`);
    }
    machine = await startMachine(place);

    expect(machine.db.migrationFailure).toBeNull();
    expect(todos()).toEqual(["the owner's"]);
    expect(await read(name, "old.txt")).toBe("the owner's");
    expect(await fs.readdir(at(name))).not.toContain("second.txt");
    expect(await leftovers()).toEqual([".imbatranim-rollback-1"]);
    const kept = await newerIn(".imbatranim-rollback-1");
    const files = kept.map(async (n) =>
      (await fs.readdir(at(".imbatranim-rollback-1", n))).filter((f) => f !== "logs"),
    );
    expect((await Promise.all(files)).flat().sort()).toEqual(["first.txt", "second.txt"]);
  });

  describe("when there are two of them", () => {
    it.each([
      ["older", 1, 2],
      ["newer", 2, 1],
    ])("the newest goes first, also when the %s one's folder has the first name", async (_, older, newest) => {
      const restore = await withBackup();
      const again = join(place.root, "again.tar.gz");
      await fs.copyFile(join(place.root, "backup.tar.gz"), again);
      failLate();
      keepDocumentsAway();
      keepUndoFile(1);
      await expect(restore()).rejects.toThrow("some of your files could not go back");
      jest.restoreAllMocks();
      await write("Documents/letter.txt", "written after the failure");
      const folders = async () => (await leftovers()).filter((n) => n.includes("-rollback-"));
      const [failed] = await folders();
      await stopBeforeLastStep(async () => machine.service.apply((await machine.service.inspect(again)).id));
      const [stopped] = (await folders()).filter((n) => n !== failed);
      expect(await read(failed, "Documents/letter.txt")).toBe("edited since");
      expect(await read(stopped, "Documents/letter.txt")).toBe("written after the failure");
      expect(await read("Documents/letter.txt")).toBe("dear world");
      await fs.rename(at(failed), at(`.imbatranim-rollback-${older}`));
      await fs.rename(at(stopped), at(`.imbatranim-rollback-${newest}`));

      machine = await startMachine(place);

      expect(machine.db.migrationFailure).toBeNull();
      expect(await read("Documents/letter.txt")).toBe("edited since");
      expect(await fs.readdir(homeOf(place))).not.toContain("Music");
      expect(todos()).toEqual(["in the backup", "since the backup"]);
      expect(await leftovers()).toEqual([`.imbatranim-rollback-${older}`]);
      const kept = await newerIn(`.imbatranim-rollback-${older}`);
      expect(kept).toEqual([expect.stringMatching(/^newer-.*-Documents$/)]);
      expect(await read(`.imbatranim-rollback-${older}`, kept[0], "letter.txt")).toBe("written after the failure");
    });

    it("the desktop stays closed, and nothing moves, while the time of one can't be read", async () => {
      await cutShort();
      await write(join(".imbatranim-rollback-2", UNDO_FILE), planOf([], null));
      const { lstatSync } = nodeFs;
      jest.spyOn(nodeFs, "lstatSync").mockImplementation(((path: string, options: object) => {
        if (path === at(".imbatranim-rollback-2", UNDO_FILE)) throw refused();
        return lstatSync(path, options);
      }) as typeof lstatSync);

      machine = await startMachine(place);

      expect(machine.db.migrationFailure).toContain("putting the old files back failed: EIO");
      expect(machine.db.migrationFailure).toContain(".imbatranim-rollback-2");
      expect(await read("Documents/letter.txt")).toBe("dear world");
      expect(await read(".imbatranim-rollback-1/Documents/letter.txt")).toBe("edited since");
      jest.restoreAllMocks();
      machine = await startMachine(place);
      expect(machine.db.migrationFailure).toBeNull();
      expect(await read("Documents/letter.txt")).toBe("edited since");
      expect(await leftovers()).toEqual([]);
    });
  });

  describe("keeps what was made since it was written, beside the old files", () => {
    const FOLDER = ".imbatranim-rollback-1";
    const UNDO = join(FOLDER, UNDO_FILE);

    /** Wait until a file made now has a later time than the undo file. The disk's clock goes in steps. */
    const nextTick = async () => {
      const probe = join(place.root, "probe");
      const { mtimeNs } = await fs.lstat(at(UNDO), { bigint: true });
      do await fs.writeFile(probe, "");
      while ((await fs.lstat(probe, { bigint: true })).mtimeNs <= mtimeNs);
    };
    const start = async () => {
      machine = await startMachine(place);
      expect(machine.db.migrationFailure).toBeNull();
    };
    /** What lies beside the old files, each by the name it had. */
    const newer = async (folder = FOLDER) =>
      Object.fromEntries(
        (await newerIn(folder)).map((n) => [n.replace(/^newer-([0-9a-f-]{36}-)?/, ""), at(folder, n)]),
      );
    /** The disk refuses what `refuses` says yes to, once, for a move by a start or by the restore's last step. */
    const refuseMove = (refuses: (from: string, to: string) => boolean) => {
      const real = nodeFs.renameSync;
      let left = 1;
      jest.spyOn(nodeFs, "renameSync").mockImplementation((from, to) => {
        if (refuses(String(from), String(to)) && left-- > 0) throw refused();
        real(from, to);
      });
    };
    /** The restore's own undo can't move the entry of the backup away again. */
    const keepInPlace = (name: string) => {
      const real = promises.rename;
      jest
        .spyOn(promises, "rename")
        .mockImplementation((from, to) =>
          String(from) === at(name) && String(to).includes("-restore-") ? Promise.reject(refused()) : real(from, to),
        );
    };
    const theFolder = async () => (await leftovers()).filter((n) => n.includes("-rollback-")).join();

    it("when a file changed in a folder from the backup, also with its old time", async () => {
      await write("Documents/deep/plan.txt", "in the backup");
      await cutShort();
      await nextTick();
      await fs.appendFile(at("Documents/deep/plan.txt"), ", and what was added");
      await fs.utimes(at("Documents/deep/plan.txt"), 1, 1);

      await start();

      expect(await fs.readdir(at("Documents"))).toEqual(["letter.txt"]);
      expect(await read("Documents/letter.txt")).toBe("edited since");
      const { Documents, ...others } = await newer();
      expect(await fs.readFile(join(Documents, "deep/plan.txt"), "utf8")).toBe("in the backup, and what was added");
      expect(others).toEqual({});
      expect(todos()).toEqual(["the owner's"]);
    });

    it("when a file from the backup changed right in the home", async () => {
      await cutShort();
      await write("list.txt", "in the backup");
      await write(join(FOLDER, "list.txt"), "the owner's");
      await write("new.txt", "only in the backup");
      const names = ["list.txt", "new.txt"];
      await writePlan([...names.map((name) => ({ name, existed: name === "list.txt" }))], null);
      await nextTick();
      for (const name of names) await fs.appendFile(at(name), ", changed");

      await start();

      expect(await read("list.txt")).toBe("the owner's");
      const kept = await newer();
      expect(Object.keys(kept).sort()).toEqual(names);
      expect(await fs.readFile(kept["list.txt"], "utf8")).toBe("in the backup, changed");
      expect(await fs.readFile(kept["new.txt"], "utf8")).toBe("only in the backup, changed");
    });

    it("when folders were made anew and the staged copy was deleted", async () => {
      await cutShort();
      await nextTick();
      await fs.rm(at(".imbatranim-restore-1"), { recursive: true });
      await fs.rm(at("Documents"), { recursive: true });
      await write("Documents/mine.txt", "in a new folder");
      await write("Music/mine.txt", "in another one");

      await start();

      expect(await read("Documents/letter.txt")).toBe("edited since");
      const { Documents, Music, ...others } = await newer();
      expect(await fs.readFile(join(Documents, "mine.txt"), "utf8")).toBe("in a new folder");
      expect(await fs.readFile(join(Music, "mine.txt"), "utf8")).toBe("in another one");
      expect(others).toEqual({});
    });

    it("when the disk can't say what changed", async () => {
      await write("Documents/shut/file.txt", "in the backup");
      await fs.chmod(at("Documents/shut"), 0);
      await cutShort();

      await start();

      expect(await read("Documents/letter.txt")).toBe("edited since");
      expect(Object.keys(await newer())).toEqual(["Documents"]);
    });

    /** A restore that was stopped before its last step: the backup's entries are in, and the owner's beside them. */
    const stoppedWith = async (...names: string[]): Promise<string> => {
      const restore = await withBackup(Object.fromEntries(names.map((name) => [name, "in the backup"])));
      for (const name of names) await write(name, "the owner's");
      await stopBeforeLastStep(restore);
      for (const name of names) expect(await read(name)).toBe("in the backup");
      return theFolder();
    };
    /** With the desktop off: an old file goes over one entry with its times, and then into the place of another. */
    const putOldFile = async (over: string, inPlaceOf: string) => {
      const old = join(place.root, "old.txt");
      await fs.writeFile(old, "an old file");
      await fs.utimes(old, 1, 1);
      execFileSync("cp", ["-p", old, at(over)]);
      execFileSync("mv", ["-f", old, at(inPlaceOf)]);
    };

    it("when an old file was put over an entry with its times, or in its place", async () => {
      const folder = await stoppedWith("list.txt", "plan.txt");
      await putOldFile("list.txt", "plan.txt");

      await start();

      expect([await read("list.txt"), await read("plan.txt")]).toEqual(["the owner's", "the owner's"]);
      const kept = await newer(folder);
      expect(Object.keys(kept).sort()).toEqual(["list.txt", "plan.txt"]);
      for (const path of Object.values(kept)) expect(await fs.readFile(path, "utf8")).toBe("an old file");
    });

    it("and every entry when an older version wrote it, which said nothing of them", async () => {
      const folder = await stoppedWith("list.txt", "plan.txt");
      const plan = JSON.parse(await read(folder, UNDO_FILE)) as { entries: Entry[] };
      const entries = plan.entries.map(({ staged, ...entry }) => {
        expect(staged).toBeDefined();
        return entry;
      });
      await write(join(folder, UNDO_FILE), JSON.stringify({ ...plan, entries }));
      await putOldFile("list.txt", "plan.txt");

      await start();

      expect([await read("list.txt"), await read("plan.txt")]).toEqual(["the owner's", "the owner's"]);
      expect(await leftovers()).toEqual([folder]);
      const kept = await newer(folder);
      expect(Object.keys(kept).sort()).toEqual([".imbatranim", "Documents", "Music", "list.txt", "plan.txt"]);
      expect(await fs.readFile(kept["list.txt"], "utf8")).toBe("an old file");
      expect(await fs.readFile(join(kept.Documents, "letter.txt"), "utf8")).toBe("dear world");
      expect(todos()).toEqual(["in the backup", "since the backup"]);
    });

    describe("also when no restore wrote it", () => {
      /** An undo file from somewhere, that says that a restore brought `names`, which are the owner's. */
      const fromSomewhere = async (names: string[], staged?: (name: string) => unknown): Promise<void> => {
        machine = await startMachine(place);
        addTodo("the owner's");
        machine.db.onApplicationShutdown();
        await write("Pictures/cat.txt", "a cat");
        await write(UNDO, planOf([...names.map((name) => ({ name, existed: false, staged: staged?.(name) }))], null));
        await fs.utimes(at(UNDO), 4_102_444_800, 4_102_444_800);
      };

      it("the owner's folders, whatever its date says", async () => {
        await fromSomewhere(["Documents", "Pictures"]);

        await start();

        const kept = await newer();
        expect(Object.keys(kept).sort()).toEqual(["Documents", "Pictures"]);
        expect(await fs.readFile(join(kept.Documents, "letter.txt"), "utf8")).toBe("dear world");
        expect(await fs.readFile(join(kept.Pictures, "cat.txt"), "utf8")).toBe("a cat");
        expect(todos()).toEqual(["the owner's"]);
      });

      it.each<[string, ((name: string) => unknown) | undefined]>([
        ["says nothing of it", undefined],
        [
          "has its right number",
          (name) => ({ number: String(nodeFs.lstatSync(at(name), { bigint: true }).ino), size: "1", time: "1" }),
        ],
      ])("the system's folder, when it %s, and the machine doesn't take itself for a new one", async (_, staged) => {
        await fromSomewhere([".imbatranim"], staged);

        for (let starts = 0; starts < 2; starts++) {
          machine = await startMachine(place);
          expect(machine.db.migrationFailure).toContain(FOLDER);
        }

        const kept = await newer();
        const database = new Database(join(kept[".imbatranim"], "db.sqlite"), { readonly: true });
        expect(todosIn(database)).toEqual(["the owner's"]);
        database.close();
      });
    });

    it("and the folder that took the place of the system's one, when it is another", async () => {
      const folder = await stoppedWith();
      await fs.rename(at(".imbatranim"), join(place.root, "the backup's"));
      await write(".imbatranim/mine.txt", "mine");

      await start();

      expect(todos()).toEqual(["in the backup", "since the backup"]);
      const kept = await newer(folder);
      expect(Object.keys(kept)).toEqual([".imbatranim"]);
      expect(await fs.readFile(join(kept[".imbatranim"], "mine.txt"), "utf8")).toBe("mine");
    });

    const numbersOf = async (path: string) => {
      const { ino, size, mtimeNs } = await fs.lstat(path, { bigint: true });
      return { ino, size, mtimeNs };
    };

    it.each<[string, (entry: string, twin: string) => Promise<unknown>]>([
      ["ino", (entry, twin) => fs.rename(twin, entry)],
      [
        "size",
        async (entry, twin) => {
          await fs.appendFile(entry, ", changed");
          execFileSync("touch", ["-r", twin, entry]);
        },
      ],
      [
        "mtimeNs",
        async (entry) => {
          await fs.writeFile(entry, "IN THE BACKUP");
          await fs.utimes(entry, 1, 1);
        },
      ],
    ])("when an entry has another %s and nothing else about it tells", async (name, change) => {
      const folder = await stoppedWith("list.txt");
      const twin = join(place.root, "twin.txt");
      execFileSync("cp", ["-p", at("list.txt"), twin]);
      const before = await numbersOf(at("list.txt"));
      await change(at("list.txt"), twin);
      const after = await numbersOf(at("list.txt"));
      expect(Object.entries(after).filter(([key, value]) => value !== before[key as keyof typeof before])).toEqual([
        [name, after[name as keyof typeof after]],
      ]);

      await start();

      expect(await read("list.txt")).toBe("the owner's");
      expect(Object.keys(await newer(folder))).toEqual(["list.txt"]);
    });

    it("when an old folder took the place of the one with the database", async () => {
      place.db = "home/data/db.sqlite";
      await fs.mkdir(at("data"));
      const other = join(place.root, "other");
      await fs.mkdir(other);
      await fs.writeFile(join(other, "old.txt"), "an old file");
      const folder = await stoppedWith("data/list.txt");
      await fs.rename(at("data"), join(place.root, "the backup's"));
      await fs.rename(other, at("data"));

      await start();

      expect(todos()).toEqual(["in the backup", "since the backup"]);
      expect(await read("data/list.txt")).toBe("the owner's");
      const { data, ...others } = await newer(folder);
      expect(await fs.readdir(data)).toEqual(["old.txt"]);
      expect(others).toEqual({});
    });

    it("and no file, folder or link that only moved, nor the folder with the database", async () => {
      place.db = "home/data/db.sqlite";
      await fs.mkdir(at("data"));
      await write("later.txt", "in the backup");
      await fs.utimes(at("later.txt"), 4_102_444_800, 4_102_444_800);
      await write("earlier.txt", "in the backup");
      execFileSync("touch", ["-d", "1960-01-01T00:00:00Z", at("earlier.txt")]);
      await fs.symlink("nowhere", at("link"));
      const names = ["later.txt", "earlier.txt", "data/list.txt", "deep/down/file.txt"];
      const restore = await withBackup({ "data/list.txt": "in the backup", "deep/down/file.txt": "in the backup" });
      for (const name of names) await write(name, "the owner's");
      await fs.rm(at("link"));
      await fs.symlink("elsewhere", at("link"));
      await stopBeforeLastStep(restore);
      expect([await read("later.txt"), await fs.readlink(at("link"))]).toEqual(["in the backup", "nowhere"]);
      expect((await fs.lstat(at("later.txt"))).mtimeMs).toBe(4_102_444_800_000);
      expect((await fs.lstat(at("earlier.txt"))).mtimeMs).toBeLessThan(0);

      await start();

      expect(await leftovers()).toEqual([]);
      for (const name of names) expect(await read(name)).toBe("the owner's");
      expect(await fs.readlink(at("link"))).toBe("elsewhere");
      expect(todos()).toEqual(["in the backup", "since the backup"]);
    });

    it("and nothing of the backup that only moved, whatever letters its names have", async () => {
      await fs.writeFile(Buffer.concat([Buffer.from(at("Documents/")), Buffer.from([0x63, 0xe9])]), "an old name");
      await cutShort();
      await nextTick();
      await fs.rename(at("Documents"), at("elsewhere"));
      await fs.rename(at("elsewhere"), at("Documents"));

      await start();

      expect(await read("Documents/letter.txt")).toBe("edited since");
      expect(await leftovers()).toEqual([]);
    });

    it.each([
      ["goes with the backup's folder", "", {}],
      ["doesn't hide a change beside it", ", changed", { data: "in the backup, changed" }],
    ])("and the restored database in a folder of the backup %s", async (_, change, kept) => {
      place.db = "home/data/db.sqlite";
      await fs.mkdir(at("data"));
      await start();
      addTodo("the owner's");
      machine.db.onApplicationShutdown();
      await fs.mkdir(at(FOLDER));
      await fs.rename(at("data"), at(FOLDER, "data"));
      await write("data/list.txt", "in the backup");
      await fs.mkdir(at(".imbatranim-restore-1"));
      await writePlan([{ name: "data", existed: true }], null);
      await nextTick();
      for (const suffix of ["", "-wal", "-shm"]) await write(`data/db.sqlite${suffix}`, "the backup's");
      if (change !== "") await fs.appendFile(at("data/list.txt"), change);

      await start();

      expect(todos()).toEqual(["the owner's"]);
      const texts = Object.entries(await newer().catch(() => ({}))).map(async ([name, path]) => [
        name,
        await fs.readFile(join(path as string, "list.txt"), "utf8"),
      ]);
      expect(Object.fromEntries(await Promise.all(texts))).toEqual(kept);
    });

    it("when the desktop went on with the backup's settings folder and database", async () => {
      const restore = await withBackup();
      failLate();
      keepInPlace(".imbatranim");
      keepUndoFile(1);
      await expect(restore()).rejects.toThrow("some of your files could not go back");
      jest.restoreAllMocks();
      addTodo("written after the failure");
      expect(todos()).toEqual(["in the backup", "written after the failure"]);

      await restart();

      expect(todos()).toEqual(["in the backup", "since the backup"]);
      const kept = await newer(await theFolder());
      expect(Object.keys(kept)).toEqual([".imbatranim"]);
      const db = new Database(join(kept[".imbatranim"], "db.sqlite"), { readonly: true });
      expect(todosIn(db)).toEqual(["in the backup", "written after the failure"]);
      db.close();
    });

    /** A restore failed and could put neither the old database back nor the undo file away; then a row was written. */
    const withOldDatabaseAside = async () => {
      place.db = "data/db.sqlite";
      await fs.mkdir(join(place.root, "data"));
      const restore = await withBackup();
      failLate();
      refuseMove((from) => from.endsWith(OLD_DATABASE));
      keepUndoFile(1);
      await expect(restore()).rejects.toThrow("some of your files could not go back");
      jest.restoreAllMocks();
      const other = await openElsewhere("SELECT 1");
      addTodo("written after the failure");
      machine.db.onApplicationShutdown();
      other.kill("SIGKILL");
      await new Promise((resolve) => other.once("exit", resolve));
      expect((await fs.stat(join(place.root, "data/db.sqlite-wal"))).size).toBeGreaterThan(0);
    };
    /** The rows in place, and those in the only database that lies beside the old files. */
    const bothDatabases = async () => {
      const kept = await newer(await theFolder());
      expect(Object.keys(kept)).toEqual(["1-database"]);
      const db = new Database(join(kept["1-database"], "db.sqlite"));
      const beside = todosIn(db);
      db.close();
      return { inPlace: todos(), beside };
    };
    const BOTH = {
      inPlace: ["in the backup", "since the backup"],
      beside: ["in the backup", "written after the failure"],
    };

    it("when the desktop went on with the backup's database, with the rows that are in its log", async () => {
      await withOldDatabaseAside();

      await start();

      expect(await bothDatabases()).toEqual(BOTH);
      expect(await read("Documents/letter.txt")).toBe("edited since");
    });

    it("when the start stopped between that database and its log", async () => {
      await withOldDatabaseAside();
      refuseMove((from) => from.endsWith("db.sqlite-wal"));
      machine = await startMachine(place);
      expect(machine.db.migrationFailure).toContain("EIO");

      await start();

      expect(await bothDatabases()).toEqual(BOTH);
    });

    it("and writes over no database that lies there already", async () => {
      await withOldDatabaseAside();
      const folder = await theFolder();
      await write(join(folder, "newer-1-database/db.sqlite"), "somebody's");

      await start();

      expect(await read(folder, "newer-1-database/db.sqlite")).toBe("somebody's");
      expect((await fs.readdir(at(folder, "newer-2-database"))).sort()).toEqual(["db.sqlite", "db.sqlite-wal"]);
      expect(todos()).toEqual(["in the backup", "since the backup"]);
    });

    it("and nothing when the desktop stayed closed after the restore failed", async () => {
      const restore = await withBackup();
      failLate();
      const real = promises.rename;
      jest.spyOn(promises, "rename").mockImplementation((from, to) => {
        const stays = [String(from), String(to)].includes(at("Music")) && !String(from).includes("-restore-");
        const isOldDatabase = String(to) === at(".imbatranim") && String(from).includes("-rollback-");
        return stays || isOldDatabase ? Promise.reject(refused()) : real(from, to);
      });
      keepUndoFile(1);
      await expect(restore()).rejects.toThrow("some of your files could not go back");
      jest.restoreAllMocks();
      expect(machine.db.migrationFailure).toContain("a restore did not finish");

      await start();

      expect(todos()).toEqual(["in the backup", "since the backup"]);
      expect(await fs.readdir(homeOf(place))).not.toContain("Music");
      expect(await leftovers()).toEqual([]);
    });

    it("in files also when the disk took no mark that the desktop went on", async () => {
      const restore = await withBackup();
      failLate();
      keepInPlace("Music");
      keepUndoFile(1);
      const real = nodeFs.openSync;
      jest.spyOn(nodeFs, "openSync").mockImplementation((path, ...how) => {
        if (String(path).endsWith(MARK_FILE)) throw refused();
        return real(path, ...how);
      });
      await expect(restore()).rejects.toThrow("some of your files could not go back");
      jest.restoreAllMocks();
      const folder = await theFolder();
      expect(await fs.readdir(at(folder))).toEqual([UNDO_FILE]);
      await write("Music/mine.txt", "made after the failure");

      await restart();

      const { Music, ...others } = await newer(folder);
      expect(await fs.readFile(join(Music, "mine.txt"), "utf8")).toBe("made after the failure");
      expect(others).toEqual({});
    });

    it("and nothing for a mark that stayed there alone", async () => {
      await start();
      await write(join(FOLDER, MARK_FILE), "");

      await restart();

      expect(await leftovers()).toEqual([]);
      expect((await machine.logs.tail({ q: "backup." })).entries).toEqual([]);
    });
  });

  describe("with a read-only folder at the top of the home", () => {
    const CLOSED: [string, number][] = [
      ["0555", 0o555],
      ["1500", 0o1500],
      ["0000", 0o000],
    ];
    const modeOf = async (...parts: string[]) => ((await fs.lstat(at(...parts))).mode & 0o7777).toString(8);
    /** The disk refuses the mode of what lies at Locked, `times` times. */
    const refuseMode = (times: number) => {
      const real = nodeFs.chmodSync;
      let left = times;
      jest.spyOn(nodeFs, "chmodSync").mockImplementation((path, mode) => {
        if (path === at("Locked") && left-- > 0) throw refused();
        real(path, mode);
      });
    };

    /** The backup has `Locked` at 0555. Its file is edited since, there is one more, and the folder is at `mode`. */
    const withLocked = async (mode: number) => {
      await write("Locked/sealed.txt", "sealed in the backup");
      await fs.chmod(at("Locked"), 0o555);
      const restore = await withBackup();
      await fs.chmod(at("Locked"), 0o755);
      await write("Locked/sealed.txt", "sealed again since");
      await write("Locked/new.txt", "since");
      await fs.chmod(at("Locked"), mode);
      return restore;
    };

    /** What a stop leaves right before the first move: `Locked` is at `now`, and the file has the mode it had. */
    const stoppedBeforeMoves = async (now: number, before: number, others: Entry[] = []): Promise<void> => {
      machine = await startMachine(place);
      machine.db.onApplicationShutdown();
      await write("Locked/sealed.txt", "the owner's");
      await fs.chmod(at("Locked"), now);
      await write(".imbatranim-restore-1/Locked/sealed.txt", "the backup's");
      const entries = [...others, { name: "Locked", existed: true, mode: before }];
      await write(join(".imbatranim-rollback-1", UNDO_FILE), planOf(entries, null));
    };

    it.each(CLOSED)("the backup's folder comes in, with its mode, for one at %s", async (_, mode) => {
      const restore = await withLocked(mode);

      const answer = await restore();

      expect(answer).not.toHaveProperty("keptIn");
      expect(await modeOf("Locked")).toBe("555");
      expect(await fs.readdir(at("Locked"))).toEqual(["new.txt", "sealed.txt"]);
      expect(await read("Locked/sealed.txt")).toBe("sealed in the backup");
      expect(await leftovers()).toEqual([]);
    });

    it("sends it to the Trash with its mode where the backup has a file", async () => {
      await write("Locked", "a file in the backup");
      const restore = await withBackup();
      await fs.rm(at("Locked"));
      await write("Locked/sealed.txt", "a folder since");
      await fs.chmod(at("Locked"), 0o555);

      const answer = await restore();

      expect(answer).not.toHaveProperty("keptIn");
      expect(await read("Locked")).toBe("a file in the backup");
      expect(await modeOf(".local/share/Trash/files/Locked")).toBe("555");
      expect(await read(".local/share/Trash/files/Locked/sealed.txt")).toBe("a folder since");
      expect(await leftovers()).toEqual([]);
    });

    it.each(CLOSED)("the restore's own undo gives %s back", async (_, mode) => {
      const restore = await withLocked(mode);
      failLate();

      await expect(restore()).rejects.toThrow("injected");

      expect(await modeOf("Locked")).toBe(mode.toString(8));
      await fs.chmod(at("Locked"), 0o700);
      expect(await read("Locked/sealed.txt")).toBe("sealed again since");
      expect(await leftovers()).toEqual([]);
    });

    it("the restore's own undo gives the mode back also when another folder can't go back", async () => {
      const restore = await withLocked(0o555);
      failLate();
      keepDocumentsAway();

      await expect(restore()).rejects.toThrow("some of your files could not go back");

      expect(await modeOf("Locked")).toBe("555");
      expect(await read("Locked/sealed.txt")).toBe("sealed again since");
    });

    it("the restore's own undo gives the mode back when the folder was opened and didn't move", async () => {
      const restore = await withLocked(0o555);
      const real = promises.rename;
      jest
        .spyOn(promises, "rename")
        .mockImplementation((from, to) => (from === at("Locked") ? Promise.reject(refused()) : real(from, to)));

      await expect(restore()).rejects.toThrow("EIO");

      expect(await modeOf("Locked")).toBe("555");
      expect(await leftovers()).toEqual([]);
    });

    it("the backup's folder doesn't get the mode when it stays in the place of the old one", async () => {
      const restore = await withLocked(0o500);
      failLate();
      const real = promises.rename;
      jest
        .spyOn(promises, "rename")
        .mockImplementation((from, to) => (from === at("Locked") ? stay(from, to) : real(from, to)));
      const stay = (from: string, to: Parameters<typeof real>[1]) =>
        String(to).includes(".imbatranim-restore-") ? Promise.reject(refused()) : real(from, to);

      await expect(restore()).rejects.toThrow("some of your files could not go back");

      const [folder] = await leftovers();
      expect(await read(folder, "Locked/sealed.txt")).toBe("sealed again since");
      expect(await read("Locked/sealed.txt")).toBe("sealed in the backup");
      expect(await modeOf("Locked")).toBe("700");
    });

    it("the restore undoes itself all the same when the disk refuses a mode, and gives the others", async () => {
      await write("Shut/shut.txt", "shut");
      await fs.chmod(at("Shut"), 0o555);
      const restore = await withLocked(0o555);
      failLate();
      const real = nodeFs.chmodSync;
      const refusedAt: string[] = [];
      jest.spyOn(nodeFs, "chmodSync").mockImplementation((path, mode) => {
        if (refusedAt.length === 0) {
          refusedAt.push(relative(homeOf(place), String(path)));
          throw refused();
        }
        real(path, mode);
      });

      await expect(restore()).rejects.toThrow("injected");

      const [open] = refusedAt;
      expect(await modeOf(open)).toBe("700");
      expect(await modeOf(open === "Shut" ? "Locked" : "Shut")).toBe("555");
      expect(await read("Locked/sealed.txt")).toBe("sealed again since");
      expect(await leftovers()).toEqual([]);
    });

    it("a start gives the mode back to a folder that was opened and never moved", async () => {
      await stoppedBeforeMoves(0o700, 0o555);

      machine = await startMachine(place);

      expect(machine.db.migrationFailure).toBeNull();
      expect(await modeOf("Locked")).toBe("555");
      expect(await read("Locked/sealed.txt")).toBe("the owner's");
      expect(machine.service.claimNotice()).toEqual(UNDONE);
    });

    it("a start gives a mode again that shuts out the owner, when a stop came after it", async () => {
      await stoppedBeforeMoves(0o000, 0o000);

      machine = await startMachine(place);

      expect(machine.db.migrationFailure).toBeNull();
      expect(await modeOf("Locked")).toBe("0");
      expect(await leftovers()).toEqual([]);
    });

    it("the desktop stays closed while the disk refuses the mode, and the next start gives it", async () => {
      await stoppedBeforeMoves(0o700, 0o555);
      refuseMode(1);

      machine = await startMachine(place);

      expect(machine.db.migrationFailure).toContain("putting the old files back failed: EIO");
      expect(machine.service.claimNotice()).toBeNull();
      expect(await leftovers()).toEqual([".imbatranim-restore-1", ".imbatranim-rollback-1"]);
      machine = await startMachine(place);
      expect(machine.db.migrationFailure).toBeNull();
      expect(await modeOf("Locked")).toBe("555");
      expect(machine.service.claimNotice()).toEqual(UNDONE);
      expect(await leftovers()).toEqual([]);
    });

    it.each([
      ["0755", 0o755],
      ["0700", 0o700],
    ])(
      "a start undoes the restore beside another user's folder at %s, which it can't open or close",
      async (_, mode) => {
        await write("Theirs/t.txt", "another user's");
        await fs.chmod(at("Theirs"), mode);
        await stoppedBeforeMoves(0o700, 0o555, [{ name: "Theirs", existed: true, mode }]);
        const { chmodSync, openSync } = nodeFs;
        jest.spyOn(nodeFs, "chmodSync").mockImplementation((path, to) => {
          if (path === at("Theirs")) throw Object.assign(new Error("EPERM: chmod"), { code: "EPERM" });
          chmodSync(path, to);
        });
        jest.spyOn(nodeFs, "openSync").mockImplementation((path, ...rest) => {
          if (path === at("Theirs") && (mode & 0o007) === 0)
            throw Object.assign(new Error("EACCES: open"), { code: "EACCES" });
          return openSync(path, ...rest);
        });

        machine = await startMachine(place);

        expect(machine.db.migrationFailure).toBeNull();
        expect([await modeOf("Theirs"), await modeOf("Locked")]).toEqual([mode.toString(8), "555"]);
        expect(machine.service.claimNotice()).toEqual(UNDONE);
        expect(await leftovers()).toEqual([]);
      },
    );

    it.each([
      ["gives it", 0o700],
      ["finds it given, as after a stop", 0o555],
    ])("the mode is on the disk before the undo file goes, when a start %s", async (_, now) => {
      await stoppedBeforeMoves(now, 0o555);
      const order: string[] = [];
      const { fsyncSync, rmSync } = nodeFs;
      jest.spyOn(nodeFs, "fsyncSync").mockImplementation((fd) => {
        fsyncSync(fd);
        const path = nodeFs.readlinkSync(`/proc/self/fd/${fd}`);
        if (path === at("Locked")) order.push(`sync at ${(nodeFs.fstatSync(fd).mode & 0o777).toString(8)}`);
      });
      jest.spyOn(nodeFs, "rmSync").mockImplementation((path, options) => {
        if (String(path).endsWith(UNDO_FILE)) order.push("the undo file goes");
        rmSync(path, options);
      });

      machine = await startMachine(place);

      expect(order).toEqual(["sync at 555", "the undo file goes"]);
    });

    it("changes nothing that a link in the folder's place leads to", async () => {
      const outside = join(place.root, "outside");
      await fs.mkdir(outside, { mode: 0o755 });
      await fs.chmod(outside, 0o555);
      await fs.symlink(outside, at("way-out"));
      const restore = await withBackup();
      failLate();
      await expect(restore()).rejects.toThrow("injected");
      jest.restoreAllMocks();
      machine.db.onApplicationShutdown();
      await fs.mkdir(at(".imbatranim-restore-1"));
      const entries = [{ name: "way-out", existed: true, mode: 0o700 }];
      await write(join(".imbatranim-rollback-1", UNDO_FILE), planOf(entries, null));

      machine = await startMachine(place);

      expect(machine.db.migrationFailure).toBeNull();
      expect(await fs.readlink(at("way-out"))).toBe(outside);
      expect(((await fs.stat(outside)).mode & 0o7777).toString(8)).toBe("555");
    });
  });

  describe("when the restore is done, and it has its other name", () => {
    const restored = async () => (await machine.logs.tail({ q: "backup.restored" })).entries.length;
    const keptInLog = async () => {
      const { entries } = await machine.logs.tail({ q: "backup.old-files-kept" });
      return entries.map((entry) => entry.msg);
    };

    /** A backup, and after it an edited letter, two new files, one of them where only the old home has a folder. */
    const withNewer = async (extra: Record<string, string> = {}) => {
      const restore = await withBackup(extra);
      await write("Documents/new.txt", "written since");
      await write("Documents/Trip/plan.txt", "a folder since");
      return restore;
    };

    /** The machine as a stop leaves it: a copy from the moment when `watch` says so while `restore` runs. */
    const stoppedWhen = async (watch: (stop: () => void) => void, restore: () => Promise<unknown>): Promise<void> => {
      const copy = `${place.root}-stopped`;
      watch(() => execFileSync("cp", ["-a", place.root, copy]));
      await restore();
      machine.db.onApplicationShutdown();
      jest.restoreAllMocks();
      jest.spyOn(console, "error").mockImplementation(() => undefined);
      execFileSync("chmod", ["-R", "u+rwX", place.root]);
      await fs.rm(place.root, { recursive: true });
      await fs.rename(copy, place.root);
    };

    /** A stop right after the last move. */
    const stoppedOnceDone = async (restore: () => Promise<unknown>): Promise<string> => {
      const { renameSync } = nodeFs;
      await stoppedWhen((stop) => {
        jest.spyOn(nodeFs, "renameSync").mockImplementation((from, to) => {
          renameSync(from, to);
          if (String(to).endsWith(DONE_FILE)) stop();
        });
      }, restore);
      const [, folder] = await leftovers();
      expect(await fs.readdir(at(folder))).toEqual(expect.arrayContaining([DONE_FILE, ".imbatranim", "Documents"]));
      return folder;
    };

    /** The disk refuses to delete the done file, `times` times. */
    const keepDoneFile = (times: number) => {
      const { rmSync } = nodeFs;
      let left = times;
      jest.spyOn(nodeFs, "rmSync").mockImplementation((path, options) => {
        if (String(path).endsWith(DONE_FILE) && left-- > 0) throw refused();
        rmSync(path, options);
      });
    };

    /** The disk refuses to move new.txt out of the old files. */
    const keepNewFileAway = () => {
      const { rename } = promises;
      jest
        .spyOn(promises, "rename")
        .mockImplementation((from, to) =>
          String(from).endsWith("Documents/new.txt") ? Promise.reject(refused()) : rename(from, to),
        );
    };

    const isDone = async () => {
      expect(machine.db.migrationFailure).toBeNull();
      expect(await read("Documents/letter.txt")).toBe("dear world");
      expect(await read("Documents/new.txt")).toBe("written since");
      expect(await read("Documents/Trip/plan.txt")).toBe("a folder since");
      expect(await read("Music/song.txt")).toBe("la la");
      expect(todos()).toEqual(["in the backup"]);
      expect(await restored()).toBe(1);
      expect(machine.service.claimNotice()).toBeNull();
      expect(await ofRestores()).toEqual([]);
      expect(await keptInLog()).toEqual([]);
    };

    it("nothing of it is left after a restore that nobody stopped, nor after a start that finished one", async () => {
      const restore = await withNewer();
      await stoppedOnceDone(async () => {
        await restore();
        await isDone();
      });

      machine = await startMachine(place);

      await isDone();
      const { entries } = await machine.logs.tail({ q: "backup.restored" });
      const { from, entries: count } = entries[0].meta as { from: string; entries: number };
      expect(from).toMatch(/^\d{4}-\d\d-\d\dT/);
      expect(count).toBe(3);
    });

    it("a newer app file is back before the data moves run, so the restored tables don't replace it", async () => {
      const todoFile = ".local/share/imbatranim/todo/unfiled.json";
      const restore = await withNewer({ ".local/share/imbatranim/README": "in the backup" });
      await write(todoFile, '{"todos":["newer"]}\n');
      await stoppedOnceDone(restore);

      machine = await startMachine(place, { withMoves: true });

      expect(await read(todoFile)).toBe('{"todos":["newer"]}\n');
      const tables = machine.db.db.prepare("SELECT name FROM sqlite_master WHERE name LIKE 'todos%'").pluck().all();
      expect(tables).toEqual([expect.stringMatching(/^todos_premove_/)]);
      expect(await leftovers()).toEqual([]);
    });

    it.each([
      ["and every old file is needed no more", false],
      ["and one of the old files could not go back", true],
    ])("no start moves what was made or deleted since, when it can't go %s", async (_, keepsOne) => {
      const restore = await withNewer();
      keepDoneFile(1);
      if (keepsOne) keepNewFileAway();

      const answer = await restore();

      jest.restoreAllMocks();
      const [folder] = await leftovers();
      expect(answer.keptIn).toBe(keepsOne ? folder : undefined);
      const beside = keepsOne ? [".imbatranim", "Documents"] : [];
      expect((await fs.readdir(at(folder))).sort()).toEqual([DONE_FILE, MARK_FILE, ...beside].sort());
      await fs.rm(at("Documents/letter.txt"));
      await fs.rm(at("Documents/Trip"), { recursive: true });
      await write("Music/song.txt", "another song");
      const theirs = async () => (await homeNow()).filter((line) => !/^\.imbatranim(-|\/db\.sqlite)/.test(line));
      const before = await theirs();

      await restart();

      expect(await theirs()).toEqual(before);
      expect(machine.service.claimNotice()).toBeNull();
      expect(await leftovers()).toEqual(keepsOne ? [folder] : []);
      if (keepsOne) expect((await fs.readdir(at(folder))).sort()).toEqual(beside);
      if (keepsOne) expect(await read(folder, "Documents/new.txt")).toBe("written since");
    });

    it("the mark stays with it as long as it can't go", async () => {
      const restore = await withNewer();
      keepDoneFile(2);
      keepNewFileAway();
      await restore();
      await fs.rm(at("Documents/letter.txt"));

      await restart();

      const [folder] = await leftovers();
      expect(await fs.readdir(at(folder))).toEqual(expect.arrayContaining([DONE_FILE, MARK_FILE]));
      await restart();
      expect((await fs.readdir(at(folder))).sort()).toEqual([".imbatranim", "Documents"]);
      expect(await fs.readdir(at("Documents"))).toEqual(["Trip"]);
    });

    it("a start that can't put one file back says so once, and leaves the folder", async () => {
      const folder = await stoppedOnceDone(await withNewer());
      keepNewFileAway();

      machine = await startMachine(place);

      const body = `Some newer files could not go back. They are in ${folder}, in your home folder.`;
      expect(machine.service.claimNotice()).toEqual({ title: "Restore complete", body });
      expect(machine.service.claimNotice()).toBeNull();
      expect(await read("Documents/Trip/plan.txt")).toBe("a folder since");
      expect(await read(folder, "Documents/new.txt")).toBe("written since");
      expect((await fs.readdir(at(folder))).sort()).toEqual([".imbatranim", "Documents"]);
      expect(await keptInLog()).toContain(
        `The restore is done, but some newer files could not go back. They are in ${folder}, in your home folder.`,
      );
      jest.restoreAllMocks();
      await restart();
      expect(machine.service.claimNotice()).toBeNull();
      expect(await leftovers()).toEqual([folder]);
      expect(await restored()).toBe(1);
    });

    const keptIn = (folder: string) => ({
      title: "Restore complete",
      body: `Some newer files could not go back. They are in ${folder}, in your home folder.`,
    });

    it("the word about that file waits until somebody asks, however often the machine starts", async () => {
      const folder = await stoppedOnceDone(await withNewer());
      keepNewFileAway();
      machine = await startMachine(place);
      jest.restoreAllMocks();

      await restart();
      await restart();

      expect(machine.service.claimNotice()).toEqual(keptIn(folder));
      expect(machine.service.claimNotice()).toBeNull();
      await restart();
      expect(machine.service.claimNotice()).toBeNull();
      expect((await fs.readdir(at(folder))).sort()).toEqual([".imbatranim", "Documents"]);
      expect(await fs.readdir(homeOf(place))).toEqual(expect.not.arrayContaining([KEPT_FILE]));
    });

    it("a restore that was stopped before its answer has that word waiting too", async () => {
      const restore = await withNewer();
      keepNewFileAway();
      const { rmSync } = nodeFs;
      await stoppedWhen((stop) => {
        jest.spyOn(nodeFs, "rmSync").mockImplementation((path, options) => {
          rmSync(path, options);
          if (String(path).endsWith(DONE_FILE)) stop();
        });
      }, restore);
      const [, folder] = await leftovers();
      expect((await fs.readdir(at(folder))).sort()).toEqual([".imbatranim", KEPT_FILE, "Documents"]);

      machine = await startMachine(place);

      expect(machine.service.claimNotice()).toEqual(keptIn(folder));
      expect(machine.service.claimNotice()).toBeNull();
    });

    it("the word goes unsaid when a later start puts the file back after all", async () => {
      const folder = await stoppedOnceDone(await withNewer());
      await write(join(folder, KEPT_FILE), "");

      machine = await startMachine(place);

      expect(machine.service.hasNotice()).toBe(false);
      await isDone();
    });

    it("the word comes from that start alone when the disk takes no new file", async () => {
      const folder = await stoppedOnceDone(await withNewer());
      keepNewFileAway();
      const { openSync } = nodeFs;
      jest.spyOn(nodeFs, "openSync").mockImplementation((path, ...how) => {
        if (String(path).endsWith(KEPT_FILE)) throw Object.assign(new Error("ENOSPC"), { code: "ENOSPC" });
        return openSync(path, ...how);
      });

      machine = await startMachine(place);

      expect(machine.service.claimNotice()).toEqual(keptIn(folder));
      expect((await fs.readdir(at(folder))).sort()).toEqual([".imbatranim", "Documents"]);
    });

    describe("and nobody has read yet that an earlier one was undone", () => {
      it("no desktop says any more that the files are as before", async () => {
        const restore = await withNewer();
        await write(NOTICE_FILE, "");
        await restart();
        expect(machine.service.hasNotice()).toBe(true);

        await restore();

        await isDone();
        await restart();
        await isDone();
      });

      it.each([
        ["finished it", false],
        ["finished it but for one file, whose folder is named", true],
      ])("nor after a start that %s", async (_, keepsOne) => {
        const folder = await stoppedOnceDone(await withNewer());
        await write(NOTICE_FILE, "");
        if (keepsOne) keepNewFileAway();

        machine = await startMachine(place);

        expect(await read("Documents/letter.txt")).toBe("dear world");
        expect(machine.service.claimNotice()).toEqual(keepsOne ? keptIn(folder) : null);
        expect(machine.service.claimNotice()).toBeNull();
        expect(await ofRestores()).toEqual(keepsOne ? [folder] : []);
      });

      it("nor when the done file can't be read", async () => {
        const folder = await stoppedOnceDone(await withNewer());
        await write(NOTICE_FILE, "");
        await write(join(folder, DONE_FILE), "{");

        machine = await startMachine(place);

        expect(await read("Documents/letter.txt")).toBe("dear world");
        expect(machine.service.claimNotice()).toBeNull();
      });

      it("but it is said of one that the same start undid", async () => {
        await stoppedOnceDone(await withNewer());
        await write(join(".imbatranim-rollback-1", UNDO_FILE), planOf([], null));

        machine = await startMachine(place);

        expect(await read("Documents/new.txt")).toBe("written since");
        expect(machine.service.claimNotice()).toEqual(UNDONE);
        expect(machine.service.claimNotice()).toBeNull();
      });

      it("and of that one also by the next start, when nobody asked before", async () => {
        await stoppedOnceDone(await withNewer());
        await write(join(".imbatranim-rollback-1", UNDO_FILE), planOf([], null));
        machine = await startMachine(place);

        await restart();

        expect(machine.service.claimNotice()).toEqual(UNDONE);
        expect(machine.service.claimNotice()).toBeNull();
      });

      it("and of later ones, when all that is left of the one that is done is a file that couldn't go", async () => {
        const restore = await withNewer();
        keepDoneFile(1);
        await restore();
        expect(await fs.readdir(at((await leftovers()).join()))).toEqual([DONE_FILE, MARK_FILE]);
        await write(NOTICE_FILE, "");
        await write(".imbatranim-rollback-2/Documents/letter.txt", "the only copy");
        await write(join(".imbatranim-rollback-2", KEPT_FAILED_FILE), "");

        await restart();

        expect(machine.service.claimNotice()).toEqual(UNDONE);
        expect(machine.service.claimNotice()?.title).toBe("Restore failed");
        expect(machine.service.claimNotice()).toBeNull();
        expect(await leftovers()).toEqual([".imbatranim-rollback-2"]);
      });
    });

    it.each<[string, (text: string) => string]>([
      ["is no JSON", () => "{"],
      ["leads out of the home", (text) => text.replace('"Documents"', '"../Documents"')],
      ["has a folder out of the home", (text) => text.replace('"folderModes":[]', '"folderModes":[["../x",365]]')],
      [
        "has a folder with a path from the root",
        (text) => text.replace('"folderModes":[]', '"folderModes":[["/x",365]]'),
      ],
      ["has a folder's mode that is none", (text) => text.replace('"folderModes":[]', '"folderModes":[["x",4096]]')],
      ["has a date that is no text", (text) => text.replace(/"createdAt":"[^"]*"/, '"createdAt":1')],
    ])("the desktop opens and nothing moves when it %s", async (_, damaged) => {
      const folder = await stoppedOnceDone(await withNewer());
      const text = await read(folder, DONE_FILE);
      expect(damaged(text)).not.toBe(text);
      await write(join(folder, DONE_FILE), damaged(text));
      const parked = await fs.readdir(at(folder, "Documents"));

      machine = await startMachine(place);

      const kept = `An earlier restore left files behind. They are in ${folder}, in your home folder.`;
      expect(machine.db.migrationFailure).toBeNull();
      expect(todos()).toEqual(["in the backup"]);
      expect(await fs.readdir(at("Documents"))).toEqual(["letter.txt"]);
      expect(await fs.readdir(at(folder, "Documents"))).toEqual(parked);
      expect(await keptInLog()).toEqual([kept]);
      await restart();
      expect(await fs.readdir(at("Documents"))).toEqual(["letter.txt"]);
      expect(await fs.readdir(at(folder, "Documents"))).toEqual(parked);
      expect(await keptInLog()).toEqual([kept, kept]);
    });

    it("a start that couldn't read it moves nothing, and neither does the next one, which can", async () => {
      const folder = await stoppedOnceDone(await withNewer());
      const { readFileSync } = nodeFs;
      jest.spyOn(nodeFs, "readFileSync").mockImplementation((path, how) => {
        if (String(path).endsWith(DONE_FILE)) throw refused();
        return readFileSync(path, how);
      });
      machine = await startMachine(place);
      jest.restoreAllMocks();
      expect(machine.db.migrationFailure).toBeNull();
      await fs.rm(at("Documents/letter.txt"));

      await restart();

      expect(await fs.readdir(at("Documents"))).toEqual([]);
      expect(await read(folder, "Documents/new.txt")).toBe("written since");
      expect((await fs.readdir(at(folder))).sort()).toEqual([".imbatranim", "Documents"]);
    });

    it("a start sends a read-only folder to the Trash with its mode where the backup has a file", async () => {
      const restore = await withNewer({ Locked: "a file in the backup" });
      await fs.rm(at("Locked"));
      await write("Locked/sealed.txt", "a folder since");
      await fs.chmod(at("Locked"), 0o555);
      await stoppedOnceDone(restore);

      machine = await startMachine(place);

      expect(await read("Locked")).toBe("a file in the backup");
      const binned = ".local/share/Trash/files/Locked";
      expect(await read(binned, "sealed.txt")).toBe("a folder since");
      expect(((await fs.lstat(at(binned))).mode & 0o7777).toString(8)).toBe("555");
      expect(await leftovers()).toEqual([]);
    });

    it("a start finishes the restore also when it lacks the two newer fields", async () => {
      const folder = await stoppedOnceDone(await withNewer());
      const { folderModes, createdAt, ...older } = JSON.parse(await read(folder, DONE_FILE)) as Record<string, unknown>;
      expect([folderModes, typeof createdAt]).toEqual([[], "string"]);
      await write(join(folder, DONE_FILE), JSON.stringify(older));

      machine = await startMachine(place);

      await isDone();
    });

    it("nothing moves while the desktop is closed, and a later start finishes the restore", async () => {
      const folder = await stoppedOnceDone(await withNewer());
      const open = jest.spyOn(DbService.prototype, "migrate").mockImplementationOnce(function (this: DbService) {
        this.migrationFailure = "injected: a migration failed";
      });
      machine = await startMachine(place);
      expect(open).toHaveBeenCalledTimes(1);
      expect(await fs.readdir(at("Documents"))).toEqual(["letter.txt"]);
      expect((await fs.readdir(at(folder))).sort()).toEqual([DONE_FILE, ".imbatranim", "Documents"].sort());

      await restart();

      expect(await read("Documents/new.txt")).toBe("written since");
      expect(await leftovers()).toEqual([]);
    });

    it("the restore undoes itself when its folder can't be written out, and the file has its first name again", async () => {
      const restore = await withNewer();
      const { fsyncSync, renameSync } = nodeFs;
      const names: string[] = [];
      jest.spyOn(nodeFs, "renameSync").mockImplementation((from, to) => {
        renameSync(from, to);
        if (/undo[^/]*json$/.test(String(to))) names.push(basename(String(to)));
      });
      jest.spyOn(nodeFs, "fsyncSync").mockImplementation((fd) => {
        if (names.length === 1 && names[0] === DONE_FILE) throw refused();
        fsyncSync(fd);
      });

      await expect(restore()).rejects.toThrow("EIO");

      expect(names).toEqual([DONE_FILE, UNDO_FILE]);
      expect(await read("Documents/letter.txt")).toBe("edited since");
      expect(await read("Documents/new.txt")).toBe("written since");
      expect(todos()).toEqual(["in the backup", "since the backup"]);
      expect(await leftovers()).toEqual([]);
    });
  });

  describe("when the restore fails and one of the old folders can't go back", () => {
    const failed = (folder: string) => ({
      title: "Restore failed",
      body: `The restore failed, and some of your files could not go back. They are in ${folder}, in your home folder.`,
    });

    /** Such a restore, whose request was cut or not. Returns the folder with the old files. */
    const failsWithDocumentsAway = async (isCut: boolean): Promise<string> => {
      await withBackup();
      const { id } = await machine.service.inspect(join(place.root, "backup.tar.gz"));
      failLate();
      keepDocumentsAway();
      await expect(machine.service.apply(id, undefined, () => isCut)).rejects.toThrow("could not go back");
      jest.restoreAllMocks();
      return (await leftovers()).join();
    };

    it("the word about it waits until somebody asks, however often the machine starts", async () => {
      const folder = await failsWithDocumentsAway(true);
      expect(await fs.readdir(at(folder))).toContain(KEPT_FAILED_FILE);

      await restart();
      await restart();

      expect(machine.service.claimNotice()).toEqual(failed(folder));
      expect(machine.service.claimNotice()).toBeNull();
      await restart();
      expect(machine.service.claimNotice()).toBeNull();
      expect(await fs.readdir(at(folder))).toEqual(["Documents"]);
    });

    it("no start says it once more when the page got the answer", async () => {
      const folder = await failsWithDocumentsAway(false);

      await restart();

      expect(machine.service.claimNotice()).toBeNull();
      expect(await fs.readdir(at(folder))).toEqual(["Documents"]);
    });

    it("a start that puts the folder back says that alone", async () => {
      await withBackup();
      const { id } = await machine.service.inspect(join(place.root, "backup.tar.gz"));
      failLate();
      keepDocumentsAway();
      keepUndoFile(1);
      await expect(machine.service.apply(id, undefined, () => true)).rejects.toThrow("could not go back");
      jest.restoreAllMocks();

      await restart();

      expect(await read("Documents/letter.txt")).toBe("edited since");
      expect(machine.service.claimNotice()).toEqual(UNDONE);
      expect(machine.service.claimNotice()).toBeNull();
    });

    it("and says no more when the folder stays for what was made since", async () => {
      await withBackup();
      const { id } = await machine.service.inspect(join(place.root, "backup.tar.gz"));
      failLate();
      keepDocumentsAway();
      keepUndoFile(1);
      await expect(machine.service.apply(id, undefined, () => true)).rejects.toThrow("could not go back");
      jest.restoreAllMocks();
      await write("Documents/mine.txt", "made since");

      await restart();

      expect(await read("Documents/letter.txt")).toBe("edited since");
      const [folder] = await leftovers();
      expect(await fs.readdir(at(folder))).toEqual([expect.stringMatching(/^newer-.*-Documents$/)]);
      expect(machine.service.claimNotice()).toEqual(UNDONE);
      expect(machine.service.claimNotice()).toBeNull();
    });

    it("the folder is forgotten when somebody emptied it", async () => {
      const folder = await failsWithDocumentsAway(true);
      await fs.rename(at(folder, "Documents"), at("Documents"));

      await restart();

      expect(machine.service.claimNotice()).toBeNull();
      expect(await leftovers()).toEqual([]);
    });

    it("the word about an earlier one that was undone is still said", async () => {
      await cutShort();
      machine = await startMachine(place);
      const tarball = join(place.root, "backup.tar.gz");
      await backUp(machine.service, tarball);
      const { id } = await machine.service.inspect(tarball);
      failLate();
      keepDocumentsAway();
      await expect(machine.service.apply(id, undefined, () => true)).rejects.toThrow("could not go back");
      const [folder] = await leftovers();

      expect(machine.service.claimNotice()).toEqual(UNDONE);
      expect(machine.service.hasNotice()).toBe(true);
      expect(machine.service.claimNotice()).toEqual(failed(folder));
      expect(machine.service.hasNotice()).toBe(false);
    });
  });

  it("was never written: a start removes the folder without a word", async () => {
    machine = await startMachine(place);
    await write(`.imbatranim-rollback-1/${UNDO_FILE}.part`, '{"stag');

    await restart();

    expect(await leftovers()).toEqual([]);
    const { entries } = await machine.logs.tail({ q: "backup." });
    expect(entries).toEqual([]);
  });

  it.each(["data/db.sqlite", "home/db.sqlite"])(
    "a database at %s, which no entry brings along, comes back when the restore fails late",
    async (db) => {
      place.db = db;
      await fs.mkdir(dirname(join(place.root, db)), { recursive: true });
      const restore = await withBackup();
      failLate();

      await expect(restore()).rejects.toThrow("injected");

      expect(todos()).toEqual(["in the backup", "since the backup"]);
      expect(await leftovers()).toEqual([]);
    },
  );

  it("has the rows written last when another program has the database open and the restore fails late", async () => {
    place.db = "data/db.sqlite";
    await fs.mkdir(join(place.root, "data"));
    const restore = await withBackup();
    await openElsewhere("INSERT INTO todos (text) VALUES ('by the other program')");
    addTodo("written last");
    const before = await homeNow();
    failLate();

    await expect(restore()).rejects.toThrow("injected");

    expect(todos()).toEqual(["in the backup", "since the backup", "by the other program", "written last"]);
    expect(await homeNow()).toEqual(before);
    await restart();
    expect(todos()).toHaveLength(4);
  });

  describe("with another program in the middle of a read, and the database in a folder that moves along", () => {
    const reading = async () => {
      const restore = await withBackup();
      await openElsewhere("BEGIN; SELECT * FROM todos");
      addTodo("written last");
      machine.db.db.pragma("busy_timeout = 0");
      return restore;
    };

    it("goes through", async () => {
      const restore = await reading();

      await restore();

      expect(todos()).toEqual(["in the backup"]);
    });

    it("has every row when it fails late", async () => {
      const restore = await reading();
      failLate();

      await expect(restore()).rejects.toThrow("injected");

      expect(todos()).toEqual(["in the backup", "since the backup", "written last"]);
      await restart();
      expect(todos()).toHaveLength(3);
    });
  });

  it("has every row, and the home is as before, when another program is in the middle of a read", async () => {
    place.db = "data/db.sqlite";
    await fs.mkdir(join(place.root, "data"));
    const restore = await withBackup();
    await openElsewhere("BEGIN; SELECT * FROM todos");
    addTodo("written last");
    machine.db.db.pragma("busy_timeout = 0");
    const before = await homeNow();

    await expect(restore()).rejects.toThrow("another program is using the database");

    expect(todos()).toEqual(["in the backup", "since the backup", "written last"]);
    expect(await homeNow()).toEqual(before);
    expect((await fs.readdir(join(place.root, "data"))).filter((name) => !name.includes("db.sqlite"))).toEqual([]);
    await restart();
    expect(todos()).toHaveLength(3);
  });

  it.each([
    ["data/db.sqlite", "data"],
    ["home/.imbatranim/db.sqlite", "home/.imbatranim"],
  ])("goes when the files, then their folders, are on the disk, with the database at %s", async (db, folder) => {
    place.db = db;
    await fs.mkdir(dirname(join(place.root, db)), { recursive: true });
    const restore = await withBackup();
    const order = await watchDisk();

    await restore();

    const lines = await order();
    expect(lines.slice(0, lines.indexOf(`rename to rollback/${DONE_FILE}`) + 2)).toEqual([
      "sync -f restore",
      `rename to rollback/${UNDO_FILE}`,
      "sync rollback",
      "sync home",
      "moves",
      `rename to ${db}`,
      `sync ${folder}`,
      "sync home",
      `rename to rollback/${DONE_FILE}`,
      "sync rollback",
    ]);
    expect(await read("Music/song.txt")).toBe("la la");
    expect(todos()).toEqual(["in the backup"]);
  });

  it("isn't written, and nothing moves, when the backup's files can't be written out", async () => {
    const restore = await withBackup();
    const before = await homeNow();
    const order = await watchDisk();
    await fs.writeFile(join(place.root, "bin/sync"), "#!/bin/sh\necho 'sync: I/O error' >&2; exit 1\n");

    await expect(restore()).rejects.toThrow("I/O error");

    await expect(order()).rejects.toThrow("ENOENT");
    expect(await homeNow()).toEqual(before);
    expect(todos()).toEqual(["in the backup", "since the backup"]);
  });

  it.each(["No space left on device", "Quota exceeded", "Disk quota exceeded"])(
    "isn't written, and the answer is the sentence about the disk, when `sync` says: %s",
    async (reason) => {
      const restore = await withBackup();
      const before = await homeNow();
      await syncIs(`echo "sync: error syncing '$2': ${reason}" >&2; exit 1`);

      await expect(restore()).rejects.toThrow("The disk filled up while restoring.");

      expect(await homeNow()).toEqual(before);
      expect(todos()).toEqual(["in the backup", "since the backup"]);
    },
  );

  it("goes when the end of the backup's sessions is written out, and no other write waits for the disk", async () => {
    const restore = await withBackup();
    const levels: unknown[] = [];
    jest.spyOn(LocalIdentityService.prototype, "revokeAll").mockImplementationOnce(() => {
      levels.push(syncLevel(machine.db.db));
    });

    await restore();

    expect([...levels, syncLevel(machine.db.db)]).toEqual([2, 1]);
  });

  it("leaves the database's sync level as it was when the backup's sessions can't be ended", async () => {
    const restore = await withBackup();
    const levels: unknown[] = [];
    jest.spyOn(LocalIdentityService.prototype, "revokeAll").mockImplementationOnce(() => {
      const restored = machine.db.db;
      jest.spyOn(restored, "close").mockImplementationOnce(() => {
        levels.push(syncLevel(restored));
        return restored.close();
      });
      levels.push(syncLevel(restored));
      throw new Error("injected: the sign-ins could not be ended");
    });

    await expect(restore()).rejects.toThrow("injected");

    expect(levels).toEqual([2, 1]);
    expect(todos()).toEqual(["in the backup", "since the backup"]);
  });

  /**
   * A backup with a session and an app that names no build an install wrote. The list gets the sync level and the
   * sessions left at the moment the restore drops that app, which `failing` ends with an error.
   */
  const withForeignApp = async (seen: unknown[][], failing = false) => {
    const restore = await withBackup({}, () =>
      machine.db.db.exec(`INSERT INTO local_session VALUES ('of the backup', 1, 1, 1);
        INSERT INTO marketplace_apps (id, ref, build_id, root, entry, installed_at)
        VALUES ('clock', 'main', 'no build', 'dist', 'index.html', 1)`),
    );
    const real = machine.db.replaceWith.bind(machine.db) as (from: string, keepAt?: string) => void;
    jest.spyOn(machine.db, "replaceWith").mockImplementationOnce((from, keepAt) => {
      real(from, keepAt);
      const restored = machine.db.db;
      restored.function("saw", (level, sessions) => {
        seen.push([level, sessions]);
        if (failing) throw new Error("injected: the app could not be dropped");
        return null;
      });
      restored.exec(`CREATE TEMP TRIGGER watch BEFORE DELETE ON marketplace_apps BEGIN
        SELECT saw(synchronous, (SELECT count(*) FROM local_session)) FROM pragma_synchronous; END`);
      jest.spyOn(restored, "close").mockImplementationOnce(() => {
        seen.push([syncLevel(restored)]);
        return restored.close();
      });
    });
    return restore;
  };
  const apps = () => machine.db.db.prepare("SELECT id FROM marketplace_apps").all();

  it("goes when the apps with no usable build are off the disk too, after the sessions", async () => {
    const seen: unknown[][] = [];
    const restore = await withForeignApp(seen);

    await restore();

    expect([...seen, syncLevel(machine.db.db)]).toEqual([[2, 0], 1]);
    expect(apps()).toEqual([]);
    expect(todos()).toEqual(["in the backup"]);
  });

  it("leaves the database's sync level as it was when such an app can't be dropped", async () => {
    const seen: unknown[][] = [];
    const restore = await withForeignApp(seen, true);

    await expect(restore()).rejects.toThrow("injected");

    expect(seen).toEqual([[2, 0], [1]]);
    expect(apps()).toEqual([{ id: "clock" }]);
    expect(todos()).toEqual(["in the backup", "since the backup"]);
  });

  it("brings the old database back when the new one's folder can't be written out", async () => {
    place.db = "data/db.sqlite";
    await fs.mkdir(join(place.root, "data"));
    const restore = await withBackup();
    const real = nodeFs.fsyncSync;
    let refusals = 0;
    jest.spyOn(nodeFs, "fsyncSync").mockImplementation((fd) => {
      if (nodeFs.readlinkSync(`/proc/self/fd/${fd}`) === join(place.root, "data") && refusals++ === 0) throw refused();
      real(fd);
    });

    await expect(restore()).rejects.toThrow("EIO");

    expect(refusals).toBeGreaterThan(0);
    expect(todos()).toEqual(["in the backup", "since the backup"]);
    expect(await read("Documents/letter.txt")).toBe("edited since");
    expect(await leftovers()).toEqual([]);
  });

  it("a file of the backup at the place of a database right in the home doesn't part it from its log", async () => {
    const elsewhere = "home/db.sqlite";
    const restore = await withBackup({ "db.sqlite": "a file of that name in the backup" });
    machine.db.onApplicationShutdown();
    await fs.rm(at("db.sqlite"));
    await fs.rename(join(place.root, place.db), join(place.root, elsewhere));
    place.db = elsewhere;
    machine = await startMachine(place);
    addTodo("still in the log");
    failLate();

    await expect(restore()).rejects.toThrow("injected");

    expect(todos()).toEqual(["in the backup", "since the backup", "still in the log"]);
  });
});
