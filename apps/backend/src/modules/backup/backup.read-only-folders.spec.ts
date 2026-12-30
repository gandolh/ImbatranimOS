import { ConsoleLogger, Logger } from "@nestjs/common";
import { execFile } from "child_process";
import { createHash } from "crypto";
import { existsSync, promises } from "fs";
import * as fs from "fs/promises";
import { tmpdir } from "os";
import { dirname, join } from "path";
import { promisify } from "util";
import Database from "better-sqlite3";
import { backUp, homeOf, type Place, startMachine } from "../../../test/fixtures/stopped-restore";
import { type PackedEntry, tarball } from "../archive/testing";
import { BACKUP_METADATA } from "./backup.service";

const execFileAsync = promisify(execFile);

/** busybox's `tar` gives a folder its mode when it makes it, GNU's at the end. */
const BUSYBOX = "/bin/busybox";
const PROGRAMS = ["the first tar in PATH", ...(existsSync(BUSYBOX) ? ["busybox tar"] : [])];
const TRASH = ".local/share/Trash/files";

describe.each(PROGRAMS)("a restore of a home with read-only folders, with %s", (program) => {
  let place: Place;
  let machine: Awaited<ReturnType<typeof startMachine>>;
  let backup: string;
  let logged: string[];
  let umaskBefore: number;
  const prevRoot = process.env.FILES_ROOT;
  const prevPath = process.env.PATH;
  const at = (...parts: string[]) => join(homeOf(place), ...parts);
  const outside = (...parts: string[]) => join(place.root, "outside", ...parts);

  const write = async (rel: string, text: string, mode = 0o644): Promise<void> => {
    await fs.mkdir(dirname(at(rel)), { recursive: true });
    await fs.writeFile(at(rel), text, { mode });
  };
  const close = (rel: string, mode = 0o555) => fs.chmod(at(rel), mode);
  const reopen = (rel: string) => fs.chmod(at(rel), 0o755);

  beforeEach(async () => {
    umaskBefore = process.umask(0o022);
    place = { root: await fs.mkdtemp(join(tmpdir(), "imb-read-only-")), db: "home/.imbatranim/db.sqlite" };
    backup = join(place.root, "backup.tar.gz");
    if (program === "busybox tar") {
      await fs.mkdir(join(place.root, "bin"));
      await fs.symlink(BUSYBOX, join(place.root, "bin", "tar"));
      process.env.PATH = `${join(place.root, "bin")}:${prevPath}`;
    }
    await fs.mkdir(at(".imbatranim"), { recursive: true });
    await write("Documents/letter.txt", "dear world");
    // Deleted at the same time as the read-only folders beside them.
    for (const name of ["1", "2", "3"]) await write(`Songs/old/live/${name}.txt`, name);
    await write("Mod/cache/f.txt", "a module", 0o444);
    await write("Mod/cache/deep/g.txt", "another", 0o444);
    await fs.mkdir(at("Mod/cache/empty"));
    for (const rel of ["Mod/cache/deep", "Mod/cache/empty", "Mod/cache"]) await close(rel);
    machine = await startMachine(place);
    logged = [];
    const keep = (message: unknown) => logged.push(String(message));
    Logger.overrideLogger({ log: () => undefined, warn: keep, error: keep });
  });

  afterEach(async () => {
    jest.restoreAllMocks();
    Logger.overrideLogger(new ConsoleLogger());
    process.umask(umaskBefore);
    machine.db.onApplicationShutdown();
    if (prevRoot === undefined) delete process.env.FILES_ROOT;
    else process.env.FILES_ROOT = prevRoot;
    process.env.PATH = prevPath;
    await execFileAsync("chmod", ["-R", "u+rwX", place.root]);
    await fs.rm(place.root, { recursive: true, force: true });
  });

  /** Everything below `dir` but the database, the logs and the Trash: name, mode, size and checksum. No link is followed. */
  const listOf = async (dir: string): Promise<string[]> => {
    const all = await fs.readdir(dir, { recursive: true, withFileTypes: true });
    const lines = all.map(async (entry) => {
      const abs = join(entry.parentPath, entry.name);
      const { mode, size } = await fs.lstat(abs);
      const name = `${abs.slice(dir.length + 1)} ${(mode & 0o7777).toString(8)}`;
      if (!entry.isFile()) return name;
      return `${name} ${size} ${createHash("sha256")
        .update(await fs.readFile(abs))
        .digest("hex")}`;
    });
    return (await Promise.all(lines)).filter((line) => !/^\.(imbatranim\/|local)/.test(line)).sort();
  };
  const homeNow = () => listOf(homeOf(place));
  const modeOf = async (abs: string) => ((await fs.lstat(abs)).mode & 0o7777).toString(8);
  const leftovers = async () =>
    (await fs.readdir(homeOf(place))).filter((n) => /^\.imbatranim-(restore|rollback)-/.test(n));
  const restore = async () => machine.service.apply((await machine.service.inspect(backup)).id);
  /** The disk refuses to move what `path` ends with out of the old tree. */
  const refuseToMove = (path: string): void => {
    const { rename } = promises;
    jest
      .spyOn(promises, "rename")
      .mockImplementation((from, to) =>
        String(from).includes(".imbatranim-rollback-") && String(from).endsWith(path)
          ? Promise.reject(Object.assign(new Error("EIO: i/o error, rename"), { code: "EIO" }))
          : rename(from, to),
      );
  };

  it("gives back the home of the backup, its modes too, and leaves nothing beside it", async () => {
    await fs.mkdir(at("Private/shut"), { recursive: true });
    await write("Private/shut/h.txt", "mine", 0o600);
    await close("Private/shut", 0o500);
    await close("Private", 0o700);
    await backUp(machine.service, backup);
    const before = await homeNow();
    await write("Documents/letter.txt", "edited since");

    const answer = await restore();

    expect(await homeNow()).toEqual(before);
    expect(before).toEqual(expect.arrayContaining(["Mod/cache 555", "Mod/cache/empty 555", "Private/shut 500"]));
    expect(answer).not.toHaveProperty("keptIn");
    expect(await leftovers()).toEqual([]);
    expect(logged).toEqual([]);
  });

  it("gives every file and folder the mode that it had, whatever the umask takes off", async () => {
    // A folder comes after what is in it.
    const modes = {
      "Shared/open.txt": "664",
      "Shared/private.txt": "600",
      "Shared/for-the-group.txt": "640",
      "Shared/run.sh": "755",
      "Shared/ș\\t [1]\n.txt": "664",
      "Shared/Private/p.txt": "664",
      "Shared/Closed/c.txt": "464",
      "Shared/Private": "700",
      "Shared/Closed": "575",
      Shared: "775",
    };
    const names = Object.keys(modes);
    for (const rel of names.filter((name) => /\.\w+$/.test(name))) await write(rel, rel);
    for (const [rel, mode] of Object.entries(modes)) await fs.chmod(at(rel), Number.parseInt(mode, 8));
    await backUp(machine.service, backup);
    const before = await homeNow();
    for (const rel of names) await fs.chmod(at(rel), 0o711);

    await restore();

    expect(Object.fromEntries(await Promise.all(names.map(async (rel) => [rel, await modeOf(at(rel))])))).toEqual(
      modes,
    );
    expect(await homeNow()).toEqual(before);
    expect(logged).toEqual([]);
  });

  it("keeps what was put into a read-only folder since, with its mode", async () => {
    await backUp(machine.service, backup);
    await reopen("Mod/cache");
    await write("Mod/cache/new.txt", "written since", 0o440);
    await write("Mod/cache/newer/n.txt", "in a new folder", 0o444);
    await close("Mod/cache/newer", 0o500);
    await fs.symlink("/nowhere", at("Mod/cache/link"));
    await close("Mod/cache");
    await write("Documents/closed/c.txt", "in a new folder beside the letter");
    await close("Documents/closed", 0o511);
    const before = await homeNow();

    const answer = await restore();

    expect(await homeNow()).toEqual(before);
    expect(before).toEqual(expect.arrayContaining(["Mod/cache/newer 500", "Documents/closed 511"]));
    expect(answer).not.toHaveProperty("keptIn");
    expect(await leftovers()).toEqual([]);
  });

  it("sends a read-only folder to the Trash where the backup has a file, with its mode", async () => {
    await write("Documents/plan", "a file in the backup");
    await reopen("Mod/cache");
    await write("Mod/cache/notes", "another file in the backup");
    await fs.mkdir(at("Mod/cache/list"));
    await close("Mod/cache");
    await backUp(machine.service, backup);
    const before = await homeNow();
    await reopen("Mod/cache");
    for (const rel of ["Documents/plan", "Mod/cache/notes"]) {
      await fs.rm(at(rel));
      await write(`${rel}/step.txt`, "a folder since", 0o444);
      await close(rel);
    }
    await fs.rmdir(at("Mod/cache/list"));
    await write("Mod/cache/list", "a file since", 0o400);
    await close("Mod/cache");

    const answer = await restore();

    expect(await homeNow()).toEqual(before);
    expect(answer).not.toHaveProperty("keptIn");
    expect(await leftovers()).toEqual([]);
    const words = (text: string) => `${text.length} ${createHash("sha256").update(text).digest("hex")}`;
    expect(await listOf(at(TRASH))).toEqual([
      `list 400 ${words("a file since")}`,
      "notes 555",
      `notes/step.txt 444 ${words("a folder since")}`,
      "plan 555",
      `plan/step.txt 444 ${words("a folder since")}`,
    ]);
  });

  it("keeps the old files whole, modes and all, when one of them can't go back", async () => {
    await backUp(machine.service, backup);
    await reopen("Mod/cache");
    for (const name of ["a", "b", "c"]) await write(`Mod/cache/new-${name}/n.txt`, `since, ${name}`);
    for (const rel of ["Mod/cache/new-a", "Mod/cache/new-b", "Mod/cache/new-c", "Mod/cache"]) await close(rel);
    refuseToMove("new-b");

    const answer = await restore();

    const [folder] = await leftovers();
    expect(answer).toMatchObject({ keptIn: folder });
    expect(await fs.readdir(at("Mod/cache"))).toEqual(["deep", "empty", "f.txt", "new-a", "new-c"]);
    expect(await fs.readFile(at(folder, "Mod/cache/new-b/n.txt"), "utf8")).toBe("since, b");
    const closed = [at("Mod/cache"), at("Mod/cache/new-a"), at(folder, "Mod/cache"), at(folder, "Mod/cache/new-b")];
    expect(await Promise.all(closed.map(modeOf))).toEqual(["555", "555", "555", "555"]);
  });

  it("is done, and says so in the log, when a folder can't get its mode", async () => {
    await backUp(machine.service, backup);
    const before = await homeNow();
    const { open } = promises;
    jest
      .spyOn(promises, "open")
      .mockImplementation((path, ...how) =>
        path === at("Mod/cache/deep") ? Promise.reject(new Error("EIO: i/o error, open")) : open(path, ...how),
      );

    const answer = await restore();

    expect(answer).not.toHaveProperty("keptIn");
    expect(await homeNow()).toEqual(
      before.map((line) => (line === "Mod/cache/deep 555" ? "Mod/cache/deep 700" : line)),
    );
    expect(logged).toEqual([expect.stringMatching(/Mod\/cache\/deep.*EIO/)]);
    expect(await leftovers()).toEqual([]);
  });

  it("changes nothing that a link in the old files leads to", async () => {
    await fs.mkdir(outside("closed", "in"), { recursive: true });
    await fs.writeFile(outside("closed", "o.txt"), "elsewhere");
    for (const dir of [outside("closed", "in"), outside("closed")]) await fs.chmod(dir, 0o555);
    await reopen("Mod/cache");
    await fs.symlink(outside("closed"), at("Mod/cache/way-out"));
    await close("Mod/cache");
    await backUp(machine.service, backup);

    await restore();

    expect(await leftovers()).toEqual([]);
    expect(await modeOf(outside("closed"))).toBe("555");
    expect(await modeOf(outside("closed", "in"))).toBe("555");
    expect(await fs.readFile(outside("closed", "o.txt"), "utf8")).toBe("elsewhere");
  });

  it("leaves the home as it was, modes and all, when it fails and is undone", async () => {
    await backUp(machine.service, backup);
    await write("Documents/letter.txt", "edited since");
    const before = await homeNow();
    jest.spyOn(machine.db, "replaceWith").mockImplementationOnce(() => {
      throw new Error("injected: the snapshot would not open");
    });

    await expect(restore()).rejects.toThrow("injected");

    expect(await homeNow()).toEqual(before);
    expect(await leftovers()).toEqual([]);
  });

  it("clears an unpacked copy with a read-only folder away at the next start", async () => {
    await write(".imbatranim-restore-1/Mod/cache/f.txt", "the backup's copy");
    await close(".imbatranim-restore-1/Mod/cache");
    machine.db.onApplicationShutdown();

    machine = await startMachine(place);

    expect(await leftovers()).toEqual([]);
  });

  const folder = (name: string, mode: number): PackedEntry => ({ name, type: "folder", mode });
  const file = (name: string, content: Buffer): PackedEntry => ({ name, type: "file", content });
  /** Write a backup with these entries by hand. */
  const packByHand = async (entries: PackedEntry[]): Promise<void> => {
    const made = new Database(join(place.root, "made.sqlite"));
    made.exec("CREATE TABLE t(a)");
    made.close();
    const manifest = { product: "ImbatranimOS", manifestVersion: 1, createdAt: "2026-12-26T00:00:00.000Z" };
    const metadata = [
      file(BACKUP_METADATA.manifest, Buffer.from(JSON.stringify(manifest))),
      file(BACKUP_METADATA.database, await fs.readFile(join(place.root, "made.sqlite"))),
    ];
    await fs.writeFile(backup, tarball([...metadata, ...entries]));
  };

  it("gives a folder above a read-only one a new folder's mode when the backup doesn't name it", async () => {
    await packByHand([folder("Unnamed/in/ro/", 0o575), file("Unnamed/in/ro/r.txt", Buffer.from("r"))]);

    await restore();

    const made = ["Unnamed", "Unnamed/in", "Unnamed/in/ro"].map((rel) => modeOf(at(rel)));
    expect(await Promise.all(made)).toEqual(["755", "755", "575"]);
  });

  it("gives a file that the backup holds twice the mode of the later one", async () => {
    const twice = { ...file("twice.txt", Buffer.from("the first")), mode: 0o664 };
    await packByHand([twice, { ...twice, content: Buffer.from("the second"), mode: 0o640 }]);

    await restore();

    expect(await modeOf(at("twice.txt"))).toBe("640");
    expect(await fs.readFile(at("twice.txt"), "utf8")).toBe("the second");
  });

  it("gives the inner folder its mode before the outer one, which may keep its owner out", async () => {
    await packByHand([folder("Shut/", 0o000), folder("Shut/in/", 0o555), file("Shut/in/i.txt", Buffer.from("in"))]);

    await restore();

    expect(await modeOf(at("Shut"))).toBe("0");
    await close("Shut", 0o700);
    expect(await modeOf(at("Shut/in"))).toBe("555");
    expect(await fs.readFile(at("Shut/in/i.txt"), "utf8")).toBe("in");
  });
});
