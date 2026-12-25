import * as fs from "fs/promises";
import { existsSync } from "fs";
import * as os from "os";
import { basename, join } from "path";
import type { ConfigService } from "@nestjs/config";
import Database from "better-sqlite3";
import { FilesService } from "../files/files.service";
import { TrashService } from "../files/trash.service";
import { ArchiveService } from "../archive/archive.service";
import { type PackedEntry, tarball } from "../archive/testing";
import { DbService } from "../../db/db.service";
import { LogService } from "../logs/log.service";
import { makeLocalIdentity } from "../identity/testing";
import type { DataMovesService } from "../app-data/data-moves.service";
import { BACKUP_METADATA, BackupService } from "./backup.service";

/** GNU tar and busybox's make links at different moments, and the image has busybox's. */
const BUSYBOX = "/bin/busybox";
const PROGRAMS = ["the first tar in PATH", ...(existsSync(BUSYBOX) ? ["busybox tar"] : [])];

describe.each(PROGRAMS)("BackupService — links and second names, with %s", (program) => {
  let home: string;
  let outside: string;
  let db: DbService;
  let trash: TrashService;
  let service: BackupService;
  const prevRoot = process.env.FILES_ROOT;
  const prevPath = process.env.PATH;
  const at = (...parts: string[]) => join(home, ...parts);

  beforeEach(async () => {
    home = await fs.mkdtemp(join(os.tmpdir(), "imb-links-home-"));
    outside = await fs.mkdtemp(join(os.tmpdir(), "imb-links-out-"));
    process.env.FILES_ROOT = home;
    if (program === "busybox tar") {
      await fs.mkdir(join(outside, "bin"));
      await fs.symlink(BUSYBOX, join(outside, "bin", "tar"));
      process.env.PATH = `${join(outside, "bin")}:${prevPath}`;
    }
    await fs.mkdir(at(".imbatranim"));
    await write("Documents/letter.txt", "dear world");

    const config = {
      get: (key: string) => (key === "DB_PATH" ? at(".imbatranim", "db.sqlite") : 24),
    } as unknown as ConfigService<never, true>;
    db = new DbService(config);
    db.onModuleInit();
    const files = new FilesService();
    const logs = new LogService();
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
    process.env.FILES_ROOT = prevRoot;
    process.env.PATH = prevPath;
    if (db.db.open) db.db.close();
    await fs.rm(home, { recursive: true, force: true });
    await fs.rm(outside, { recursive: true, force: true });
  });

  const write = async (rel: string, content: string): Promise<void> => {
    await fs.mkdir(join(at(rel), ".."), { recursive: true });
    await fs.writeFile(at(rel), content);
  };
  const read = (rel: string) => fs.readFile(at(rel), "utf8");
  const scratch = async () => (await fs.readdir(home)).filter((n) => /^\.imbatranim-(restore|rollback)-/.test(n));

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
  const restore = async (path: string) => service.apply((await service.inspect(path)).id);

  /** Back the home up, change its letter, and restore: the letter says the restore was real. */
  const backUpAndRestore = async (): Promise<void> => {
    const path = await takeBackup();
    await write("Documents/letter.txt", "edited since");
    await restore(path);
    expect(await read("Documents/letter.txt")).toBe("dear world");
    expect(await scratch()).toEqual([]);
  };

  describe("a backup of an ordinary home restores", () => {
    // The limit is ours, not tar's, and the files are slow to write: one program is enough.
    if (program === PROGRAMS.at(-1)) {
      it("with 10,001 small files in one folder", async () => {
        await fs.mkdir(at("node_modules"));
        for (let from = 0; from < 10_001; from += 500) {
          const numbers = Array.from({ length: Math.min(500, 10_001 - from) }, (_, i) => from + i);
          await Promise.all(numbers.map((n) => fs.writeFile(at("node_modules", `${n}.js`), `${n}`)));
        }

        await backUpAndRestore();

        expect(await fs.readdir(at("node_modules"))).toHaveLength(10_001);
        expect(await read("node_modules/10000.js")).toBe("10000");
      }, 180_000);
    }

    it.each([
      ["a target that is missing", ".mozilla/lock", () => "127.0.1.1:+99"],
      ["a target in the system", "venv/bin/sh", () => "/bin/sh"],
      ["an absolute target in the same home", "Desktop/letter", () => at("Documents/letter.txt")],
    ])("with a link to %s", async (_, rel, target) => {
      await fs.mkdir(join(at(rel), ".."), { recursive: true });
      await fs.symlink(target(), at(rel));

      await backUpAndRestore();

      expect(await fs.readlink(at(rel))).toBe(target());
    });

    it("with one file, and one link, that have two names each", async () => {
      await write("project/object", "stored once");
      await fs.mkdir(at("clone"));
      await fs.link(at("project/object"), at("clone/object"));
      await fs.symlink("gone", at("clone/link"));
      await fs.link(at("clone/link"), at("clone/same link"));

      await backUpAndRestore();

      await fs.writeFile(at("clone/object"), "written by one name");
      expect(await read("project/object")).toBe("written by one name");
      expect((await fs.lstat(at("project/object"))).nlink).toBe(2);
      expect(await fs.readlink(at("clone/same link"))).toBe("gone");
      expect((await fs.lstat(at("clone/link"))).nlink).toBe(2);
    });

    it.each([
      ["a relative", () => "my [local] files"],
      ["an absolute", () => at("my [local] files")],
    ])("with .local as %s link to another folder, whose Trash stays out of the backup", async (_, target) => {
      await write("my [local] files/share/editor/state.json", "{}");
      await fs.symlink(target(), at(".local"));
      await write("before.txt", "thrown away before the backup");
      await write("after.txt", "thrown away after it");
      await trash.trash("before.txt");
      const path = await takeBackup();
      await trash.empty();
      await trash.trash("after.txt");
      await write("my [local] files/share/editor/state.json", "changed since");
      await write("Documents/letter.txt", "edited since");

      await restore(path);

      expect(await read("Documents/letter.txt")).toBe("dear world");
      expect(await fs.readlink(at(".local"))).toBe(target());
      expect(await read(".local/share/editor/state.json")).toBe("{}");
      expect((await trash.list()).map((e) => e.originalPath)).toEqual(["after.txt"]);
      expect(await scratch()).toEqual([]);
    });

    it("with a link in the Trash's place, and what it leads to", async () => {
      await fs.mkdir(at(".local/share"), { recursive: true });
      await fs.symlink("../../Documents", at(".local/share/Trash"));

      await backUpAndRestore();

      expect(await fs.readlink(at(".local/share/Trash"))).toBe("../../Documents");
    });

    it("with what an earlier restore and an unpacking left in the home, which stays out of the backup", async () => {
      const left = [
        ".imbatranim-rollback-5f0c/a.txt",
        ".imbatranim-restore-5f0c/a.txt",
        ".imbatranim-undo.json",
        ".archive-tmp-5f0c/a.txt",
      ];
      for (const rel of left) await write(rel, "left behind");
      const path = await takeBackup();
      for (const rel of left) await write(rel, "changed since");
      await write("Documents/letter.txt", "edited since");

      await restore(path);

      expect(await read("Documents/letter.txt")).toBe("dear world");
      expect(await Promise.all(left.map(read))).toEqual(left.map(() => "changed since"));
    });

    it("into a home where one of its folders is a file today", async () => {
      const path = await takeBackup();
      await fs.rm(at("Documents"), { recursive: true });
      await write("Documents", "a file since");

      await restore(path);

      expect(await read("Documents/letter.txt")).toBe("dear world");
      expect((await trash.list()).map((e) => e.originalPath)).toEqual(["Documents"]);
    });
  });

  it("shows a file with two names under both, and a name with an arrow in it whole", async () => {
    await write("first", "stored once");
    await fs.link(at("first"), at("second"));
    await write("a -> b", "");
    await fs.symlink("gone", at("lock"));

    const preview = await service.inspect(await takeBackup());

    expect(preview.entries.map((e) => e.name).sort()).toEqual(
      [".imbatranim", "Documents", "a -> b", "first", "lock", "second"].sort(),
    );
    expect(preview.entries.every((e) => e.replacesExisting)).toBe(true);
  });

  it("puts nothing through a link that takes a folder's place", async () => {
    await fs.mkdir(join(outside, "elsewhere"));
    await fs.symlink(join(outside, "elsewhere"), at("shared"));
    const path = await takeBackup();
    await fs.rm(at("shared"));
    await write("shared/new.txt", "written since");

    await restore(path);

    expect(await fs.readlink(at("shared"))).toBe(join(outside, "elsewhere"));
    expect(await fs.readdir(join(outside, "elsewhere"))).toEqual([]);
    expect((await trash.list()).map((e) => e.originalPath)).toEqual(["shared"]);
  });

  it.each([
    ["the Trash's list", ".local/share/Trash/info"],
    ["the Trash's files", ".local/share/Trash/files"],
    ["the Trash", ".local/share/Trash"],
  ])("moves nothing through a link the home has in the place of %s", async (_, place) => {
    const elsewhere = at("elsewhere");
    await fs.mkdir(elsewhere);
    await write("shared", "a file in the backup");
    const path = await takeBackup();
    await fs.rm(at("shared"));
    await write("shared/new.txt", "written since");
    await fs.mkdir(join(at(place), ".."), { recursive: true });
    await fs.symlink(elsewhere, at(place));

    const { keptIn = "nowhere" } = await restore(path);

    expect(await fs.readdir(elsewhere)).toEqual([]);
    expect(await read(join(keptIn, "shared", "new.txt"))).toBe("written since");
  });

  it("runs one restore or backup at a time", async () => {
    const path = await takeBackup();
    const first = await service.inspect(path);
    const second = await service.inspect(path);
    const backup = await service.openBackupStream();
    backup.done.catch(() => undefined);
    await expect(service.apply(first.id)).rejects.toThrow("A backup is already running");
    await backup.dispose();

    const running = service.apply(first.id);
    await expect(service.apply(second.id)).rejects.toThrow("A restore is already running");
    await expect(service.openBackupStream()).rejects.toThrow("A restore is already running");
    await running;

    await expect(service.apply("gone")).rejects.toThrow(/expired/);
    await expect(takeBackup()).resolves.toBeDefined();
  });

  it("asks for the room the disk takes, not only for the bytes", async () => {
    const small = await service.inspect(await takeBackup());
    await fs.mkdir(at("many"));
    for (let n = 0; n < 50; n++) await fs.writeFile(at("many", `${n}`), "");

    const many = await service.inspect(await takeBackup());

    expect(many.neededBytes - many.totalBytes).toBe(small.neededBytes - small.totalBytes + 51 * 4096);
  });

  describe("an archive no backup makes", () => {
    const STAGING = ".imbatranim/backup-staging";
    const folder = (name: string): PackedEntry => ({ name, type: "folder" });
    const link = (name: string, target: string): PackedEntry => ({ name, type: "link", target });
    const secret = () => join(outside, "secret.txt");
    let manifest: PackedEntry;
    let snapshot: PackedEntry;

    beforeEach(async () => {
      await fs.writeFile(secret(), "not yours");
      const content = JSON.stringify({
        product: "ImbatranimOS",
        manifestVersion: 1,
        createdAt: "2026-12-22T10:00:00.000Z",
        database: BACKUP_METADATA.database,
      });
      manifest = { name: `./${BACKUP_METADATA.manifest}`, type: "file", content: Buffer.from(content) };
      const made = new Database(join(outside, "made.sqlite"));
      made.exec("CREATE TABLE t(a)");
      made.close();
      snapshot = {
        name: `./${BACKUP_METADATA.database}`,
        type: "file",
        content: await fs.readFile(join(outside, "made.sqlite")),
      };
    });

    const save = async (entries: PackedEntry[]): Promise<string> => {
      const path = join(outside, "made.tar.gz");
      await fs.writeFile(path, tarball(entries));
      return path;
    };
    const own = () => [folder("./"), folder("./.imbatranim/"), folder(`./${STAGING}/`), manifest, snapshot];

    /** `tar` and the checks after it, without the preview that would refuse first. */
    const stage = (path: string, limits: { maxEntries?: number } = {}) =>
      new ArchiveService(new FilesService()).stageTarExtraction({
        root: "home",
        destVirtual: "",
        tmpVirtual: ".imbatranim-restore-test",
        archiveAbs: path,
        flavour: "targz",
        keepLinks: true,
        ...limits,
      });

    const nothingHappened = async (): Promise<void> => {
      expect(await fs.readFile(secret(), "utf8")).toBe("not yours");
      expect((await fs.lstat(secret())).nlink).toBe(1);
      const ours = ["bin", "made.tar.gz", "made.sqlite", "secret.txt"];
      expect((await fs.readdir(outside)).filter((n) => !ours.includes(n))).toEqual([]);
      expect((await fs.readdir(home)).sort()).toEqual([".imbatranim", "Documents"]);
      expect(await read("Documents/letter.txt")).toBe("dear world");
      expect(db.db.prepare("SELECT count(*) AS n FROM todos").get()).toEqual({ n: 0 });
    };

    it("is a home that restores, without the odd part", async () => {
      await expect(restore(await save(own()))).resolves.toBeDefined();
    });

    it("can't write a file through a link it brings", async () => {
      const entries = [...own(), link("./way", outside), { ...manifest, name: "./way/pwned" }];

      await expect(stage(await save(entries))).rejects.toThrow();
      await nothingHappened();
      await expect(service.inspect(await save(entries))).rejects.toThrow(/inside a link: way\/pwned/);
      await nothingHappened();
    });

    it("can't make a link through a link it brings, nor through two", async () => {
      await expect(stage(await save([...own(), link("./way", outside), link("./way/in", "/etc")]))).rejects.toThrow();
      await nothingHappened();
      await expect(
        stage(
          await save([...own(), link("./step", "way"), link("./way", outside), { ...manifest, name: "./step/pwned" }]),
        ),
      ).rejects.toThrow();
      await nothingHappened();
    });

    it("can't put a link in the database's or the manifest's place", async () => {
      const archives = [
        [folder("./.imbatranim/"), folder(`./${STAGING}/`), manifest, link(snapshot.name, secret())],
        [folder("./.imbatranim/"), folder(`./${STAGING}/`), link(manifest.name, secret()), snapshot],
        [link("./.imbatranim", outside), manifest, snapshot],
      ];

      for (const entries of archives) {
        await expect(service.inspect(await save(entries))).rejects.toThrow(/link/);
        const { id } = await service.inspect(await save(own()));
        await save(entries);
        await expect(service.apply(id)).rejects.toThrow(/link/);
      }
      await nothingHappened();
    });

    it("can't hide a link by spelling its name another way", async () => {
      const entries = [
        ...own(),
        folder("./one/"),
        folder("./two/"),
        folder("./two/in/"),
        link(".//way", "one"),
        link("way//in", outside),
        link(".//way", "two"),
        link("way/in/pwned", "/etc/hostname"),
        link(".//way", "one"),
      ];

      await expect(stage(await save(entries))).rejects.toThrow(/inside a link: way\/in/);
      await nothingHappened();
    });

    /** What the preview says, and what the restore says when the file is another one by then. */
    const answers = async (entries: PackedEntry[]): Promise<string[]> => {
      const said = (work: Promise<unknown>) => work.then(() => "accepted", String);
      const preview = await said(service.inspect(await save(entries)));
      const { id } = await service.inspect(await save(own()));
      await save(entries);
      const answer = await said(service.apply(id));
      await nothingHappened();
      return [preview, answer];
    };
    const twice = (why: RegExp) => [expect.stringMatching(why), expect.stringMatching(why)] as unknown[];

    it.each(["-wal", "-shm", "-journal"])(
      "can't bring anything at a database's %s",
      async (suffix) => {
        for (const place of [BACKUP_METADATA.database, ".imbatranim/db.sqlite"]) {
          for (const type of ["pipe", "file", "link", "folder"] as const) {
            const entry = { name: `./${place}${suffix}`, type, target: type === "link" ? "gone" : "" };
            expect(await answers([...own(), entry])).toEqual(twice(/every backup leaves out/));
          }
        }
      },
      20_000,
    );

    it.each([
      ["the Trash", ".local/share/Trash"],
      ["the Browser's key", ".imbatranim/browser-profile.key"],
      ["the installed apps' builds", ".imbatranim/apps"],
      ["the apps' caches", ".cache/imbatranim"],
      ["a restore's old files", ".imbatranim-rollback-x"],
      ["a restore's own copy", ".imbatranim-restore-x"],
      ["a restore's undo file", ".imbatranim-undo.json"],
      ["a restore's old database", ".imbatranim-undo-database"],
      ["an unpacking's own copy", ".archive-tmp-x"],
    ])("can't bring anything to %s", async (_, place) => {
      const parents =
        {
          ".local": [folder("./.local/"), folder("./.local/share/")],
          ".cache": [folder("./.cache/")],
        }[place.split("/")[0]] ?? [];
      for (const name of [`./${place}`, `./${place}/office@0123456789ab-01234567/server.js`]) {
        expect(await answers([...own(), ...parents, { ...manifest, name }])).toEqual(twice(/every backup leaves out/));
      }
      expect(await answers([...own(), ...parents, link(`./${place}`, outside)])).toEqual(
        twice(/every backup leaves out/),
      );
    });

    describe("can't bring entries to the Trash by way of a link", () => {
      const trashIn = (dir: string): PackedEntry[] => [
        folder(`./${dir}/Trash/`),
        folder(`./${dir}/Trash/files/`),
        folder(`./${dir}/Trash/info/`),
        { name: `./${dir}/Trash/files/letter`, type: "file", content: Buffer.from("brought") },
        {
          name: `./${dir}/Trash/info/letter.trashinfo`,
          type: "file",
          content: Buffer.from("[Trash Info]\nPath=Documents\nDeletionDate=2026-12-24T10:00:00\n"),
        },
      ];
      const local = [folder("./.local/")];
      const stuff = [folder("./stuff/")];

      const REFUSED = {
        answer: expect.stringMatching(/it has .local\/share\/Trash, which every backup leaves out/) as unknown,
        home: "as it was",
        trash: [],
      };

      const outcomeOf = async (entries: PackedEntry[]) => {
        const before = (await fs.readdir(home)).sort();
        const answer = await restore(await save([...own(), ...entries])).then(() => "accepted", String);
        const after = (await fs.readdir(home)).sort();
        return {
          answer,
          home: after.join("/") === before.join("/") ? "as it was" : after,
          trash: await trash.list(),
        };
      };

      it("that the backup holds", async () => {
        expect(await outcomeOf([...local, link("./.local/share", "../stuff"), ...stuff, ...trashIn("stuff")])).toEqual(
          REFUSED,
        );
        expect(await outcomeOf([...local, link("./.local/share", at("stuff")), ...stuff, ...trashIn("stuff")])).toEqual(
          REFUSED,
        );
        expect(
          await outcomeOf([link("./.local", "stuff/"), ...stuff, folder("./stuff/share/"), ...trashIn("stuff/share")]),
        ).toEqual(REFUSED);
        expect(
          await outcomeOf([
            ...local,
            link("./.local/share", "./../step"),
            link("./step", `${home}/../${basename(home)}/stuff`),
            ...stuff,
            ...trashIn("stuff"),
          ]),
        ).toEqual(REFUSED);
      });

      it("that the home has", async () => {
        await fs.mkdir(at("stuff"));
        await fs.mkdir(at(".local"));
        await fs.symlink("../stuff", at(".local/share"));

        expect(await outcomeOf([...stuff, ...trashIn("stuff")])).toEqual(REFUSED);
        expect(await outcomeOf([...local, ...stuff, ...trashIn("stuff")])).toEqual(REFUSED);
      });
    });

    it.each(["logs", "logs/system.log", "configs", "set-aside-downloads.json", "db.sqlite"])(
      "can't bring a link, a second name or a pipe as the system's own %s",
      async (name) => {
        const path = `./.imbatranim/${name}`;
        const letter = { ...manifest, name: "./letter" };
        const parents = name.includes("/") ? [folder("./.imbatranim/logs/")] : [];

        expect(await answers([...own(), ...parents, link(path, outside)])).toEqual(twice(/is a link or is damaged/));
        expect(await answers([...own(), ...parents, { name: path, type: "pipe" }])).toEqual(
          twice(/is a link or is damaged/),
        );
        const second = (first: string, other: string): PackedEntry => ({
          name: other,
          type: "second name",
          target: first,
        });
        expect(await answers([...own(), letter, ...parents, second("./letter", path)])).toEqual(
          twice(/is a link or is damaged/),
        );
        expect(await answers([...own(), ...parents, { ...letter, name: path }, second(path, "./letter")])).toEqual(
          twice(/is a link or is damaged/),
        );
      },
    );

    it("can't bring a folder in the live database's place", async () => {
      expect(await answers([...own(), folder("./.imbatranim/db.sqlite/")])).toEqual(twice(/is a link or is damaged/));
    });

    it("can't bring a link into the database's folder, or in its place, when that is somewhere else", async () => {
      const elsewhere = new DbService({
        get: (key: string) => (key === "DB_PATH" ? at("data", "box", "db.sqlite") : 24),
      } as unknown as ConfigService<never, true>);
      await fs.mkdir(at("data", "box"), { recursive: true });
      elsewhere.onModuleInit();
      const files = new FilesService();
      const other = new BackupService(
        files,
        new ArchiveService(files),
        elsewhere,
        new LogService(),
        makeLocalIdentity(db),
        {
          run: () => Promise.resolve(),
        } as unknown as DataMovesService,
        trash,
      );
      try {
        const box = [folder("./data/"), folder("./data/box/")];
        for (const entries of [
          [link("./data", outside)],
          [folder("./data/"), link("./data/box", outside)],
          [...box, link("./data/box/notes", outside)],
        ]) {
          await expect(other.inspect(await save([...own(), ...entries]))).rejects.toThrow(/is a link or is damaged/);
          const { id } = await other.inspect(await save(own()));
          await save([...own(), ...entries]);
          await expect(other.apply(id)).rejects.toThrow(/is a link or is damaged/);
        }
        await expect(other.inspect(await save([...own(), ...box, folder("./data/box/apps/")]))).rejects.toThrow(
          /every backup leaves out/,
        );
        await expect(other.inspect(await save([...own(), link("./shared", outside)]))).resolves.toBeDefined();
      } finally {
        elsewhere.db.close();
      }
    });

    it("keeps the rows of installed apps that name a build, and no others", async () => {
      const file = join(outside, "made.sqlite");
      const made = new Database(file);
      made.exec(
        "CREATE TABLE marketplace_apps (id TEXT PRIMARY KEY, ref TEXT NOT NULL, build_id TEXT NOT NULL, root TEXT NOT NULL, entry TEXT NOT NULL, installed_at INTEGER NOT NULL)",
      );
      const add = made.prepare("INSERT INTO marketplace_apps VALUES (?, 'r', ?, ?, ?, 1)");
      add.run("office", "0123456789ab-01234567", "", "dist/index.js");
      add.run("paint", "0123456789ab-01234567", "apps/paint", "dist");
      add.run("other-build", "../../Documents", "", "dist/index.js");
      add.run("other-root", "0123456789ab-01234567", "../../..", "dist/index.js");
      add.run("other-entry", "0123456789ab-01234567", "", "../../../x/index.js");
      made.close();
      snapshot = { ...snapshot, content: await fs.readFile(file) };

      await restore(await save(own()));

      const ids = db.db.prepare("SELECT id FROM marketplace_apps ORDER BY id").pluck().all();
      expect(ids).toEqual(["office", "paint"]);
    });

    it("can't show less than it holds", async () => {
      const big = { type: "file" as const, content: Buffer.alloc(300_000) };
      const ownBytes = (manifest.content?.length ?? 0) + (snapshot.content?.length ?? 0);

      const odd = await service.inspect(
        await save([...own(), { ...big, name: "./big", owner: "a 0 2026-01-01 00:00:00 ./big" }]),
      );
      expect(odd.totalBytes).toBe(ownBytes + 300_000);
      expect(odd.entries.map((e) => e.name)).toEqual([".imbatranim", "big"]);

      const spelled = await service.inspect(await save([...own(), { ...big, name: ".//Documents/letter.txt" }]));
      expect(spelled.entries).toContainEqual({ name: "Documents", directory: true, replacesExisting: true });
      for (const owner of ["a\nb", "a 0 2026-01-01 00:00:00 ./f\nb", "a 0 2026-01-01 00:00:00 ./f -> "]) {
        await expect(service.inspect(await save([...own(), { ...big, name: "./f", owner }]))).rejects.toThrow(
          /could not be read/,
        );
      }
      const forged = { ...big, name: "./f", owner: "a 0 2026-01-01 00:00:00 ./f -> ", time: 2n ** 62n };
      await expect(service.inspect(await save([...own(), forged]))).rejects.toThrow(/could not be read/);
      await nothingHappened();
    });

    it("can't bring a manifest that fills the disk before anything is asked", async () => {
      const text = `${manifest.content?.toString() ?? ""}${" ".repeat(1024 * 1024)}`;
      const entries = own().map((e) => (e === manifest ? { ...manifest, content: Buffer.from(text) } : e));

      await expect(service.inspect(await save(entries))).rejects.toThrow(/manifest is too large/);
    });

    it("can't bring a second name for a file outside it", async () => {
      const direct: PackedEntry = { name: "./mine", type: "second name", target: secret() };
      const throughALink: PackedEntry = { ...direct, target: "way/secret.txt" };

      await expect(stage(await save([...own(), direct]))).rejects.toThrow();
      await nothingHappened();
      await expect(service.inspect(await save([...own(), direct]))).rejects.toThrow(/second name for a file/);
      await expect(restore(await save([...own(), link("./way", outside), throughALink]))).rejects.toThrow();
      await nothingHappened();
    });

    it("can't climb out with a name, also when the preview didn't refuse it", async () => {
      const path = await save([...own(), { ...manifest, name: "../climbed.txt" }]);
      if (program === "busybox tar") {
        // busybox takes the `../` off itself, so the file lands inside.
        const { stagingAbs } = await stage(path);
        expect(await fs.readdir(stagingAbs)).toContain("climbed.txt");
        await fs.rm(stagingAbs, { recursive: true });
      } else {
        await expect(stage(path)).rejects.toThrow(/escapes the destination/);
      }
      await nothingHappened();
    });

    it("brings a backslash back as a letter of the name, which climbs nowhere", async () => {
      const { stagingAbs } = await stage(await save([...own(), { ...manifest, name: "./a/..\\..\\climbed.txt" }]));

      expect(await fs.readdir(join(stagingAbs, "a"))).toEqual(["..\\..\\climbed.txt"]);
      await fs.rm(stagingAbs, { recursive: true });
      await nothingHappened();
    });

    it.each(["../made.sqlite", "a\\b.sqlite", ".imbatranim/db.sqlite"])(
      "can't name another database in its manifest: %s",
      async (name) => {
        const content = JSON.parse(manifest.content?.toString() ?? "") as Record<string, unknown>;
        const named = { ...manifest, content: Buffer.from(JSON.stringify({ ...content, database: name })) };
        const entries = [
          ...own().map((e) => (e === manifest ? named : e)),
          folder("./a/"),
          { ...snapshot, name: "./a/b.sqlite" },
          link("./a\\b.sqlite", join(outside, "made.sqlite")),
        ];

        await expect(service.inspect(await save(entries))).rejects.toThrow(/names another database/);
        await nothingHappened();
      },
    );

    it("counts a link as nothing, and a file with two names once", async () => {
      await fs.writeFile(secret(), "x".repeat(5000));
      const path = await save([
        ...own(),
        link("./big", secret()),
        { name: "./one", type: "file", content: Buffer.alloc(1000) },
        { name: "./two", type: "second name", target: "./one" },
      ]);

      const { totalBytes } = await stage(path);

      expect(totalBytes).toBe((manifest.content?.length ?? 0) + (snapshot.content?.length ?? 0) + 1000);
    });

    it("can't hold more entries than a restore allows", async () => {
      await expect(stage(await save(own()), { maxEntries: 4 })).rejects.toThrow(/too many entries \(max 4\)/);
    });
  });
});
