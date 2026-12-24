import { execFile } from "child_process";
import { promisify } from "util";
import * as fs from "fs/promises";
import * as os from "os";
import { join } from "path";
import type { ConfigService } from "@nestjs/config";
import Database from "better-sqlite3";
import { FilesService } from "../files/files.service";
import { TrashService } from "../files/trash.service";
import { ArchiveService } from "../archive/archive.service";
import { DbService } from "../../db/db.service";
import type { DataMovesService } from "../app-data/data-moves.service";
import { LogService } from "../logs/log.service";
import { makeLocalIdentity } from "../identity/testing";
import { entryPath as normaliseMember } from "../archive/tar-listing";
import { BACKUP_METADATA, BackupService, topLevelOf, validateManifest } from "./backup.service";
import { BackupController } from "./backup.controller";

const execFileAsync = promisify(execFile);
const tar = async (args: string[]): Promise<void> => {
  await execFileAsync("tar", args);
};

describe("BackupService", () => {
  let home: string;
  let outside: string;
  let files: FilesService;
  let archive: ArchiveService;
  let db: DbService;
  let service: BackupService;
  const prevRoot = process.env.FILES_ROOT;

  const makeDb = (dbPath: string): DbService => {
    const config = {
      get: (key: string) => (key === "DB_PATH" ? dbPath : 24),
    } as unknown as ConfigService<never, true>;
    const instance = new DbService(config);
    instance.onModuleInit();
    return instance;
  };

  beforeEach(async () => {
    home = await fs.mkdtemp(join(os.tmpdir(), "imb-b80-home-"));
    outside = await fs.mkdtemp(join(os.tmpdir(), "imb-b80-out-"));
    process.env.FILES_ROOT = home;
    await fs.mkdir(join(home, ".imbatranim"), { recursive: true });
    await fs.mkdir(join(home, "Documents"), { recursive: true });
    await fs.writeFile(join(home, "Documents", "letter.txt"), "dear world");
    await fs.writeFile(join(home, "top-level.txt"), "hello");

    files = new FilesService();
    archive = new ArchiveService(files);
    db = makeDb(join(home, ".imbatranim", "db.sqlite"));
    const logs = new LogService();
    await logs.onModuleInit();
    service = new BackupService(
      files,
      archive,
      db,
      logs,
      makeLocalIdentity(db),
      {
        run: () => Promise.resolve(),
      } as unknown as DataMovesService,
      new TrashService(files),
    );
  });

  afterEach(async () => {
    process.env.FILES_ROOT = prevRoot;
    try {
      db.db.close();
    } catch {
      /* already closed by a restore */
    }
    await fs.rm(home, { recursive: true, force: true });
    await fs.rm(outside, { recursive: true, force: true });
  });

  const takeBackup = async (name = "backup.tar.gz"): Promise<string> => {
    const dest = join(outside, name);
    const stream = await service.openBackupStream();
    const chunks: Buffer[] = [];
    stream.stream.on("data", (c: Buffer) => chunks.push(c));
    await stream.done;
    await stream.dispose();
    await fs.writeFile(dest, Buffer.concat(chunks));
    return dest;
  };

  const members = async (tarball: string): Promise<string[]> => {
    const { stdout } = await execFileAsync("tar", ["-tzf", tarball], {
      maxBuffer: 32 * 1024 * 1024,
    });
    return stdout
      .split("\n")
      .filter((l) => l.length > 0)
      .map(normaliseMember);
  };

  const exists = async (p: string): Promise<boolean> => {
    try {
      await fs.lstat(p);
      return true;
    } catch {
      return false;
    }
  };

  describe("member-name normalisation", () => {
    it("strips the ./ prefix both tars write", () => {
      expect(normaliseMember("./notes/a.txt")).toBe("notes/a.txt");
      expect(normaliseMember("notes/a.txt")).toBe("notes/a.txt");
    });

    it("leaves a name that merely starts with a dot alone", () => {
      expect(normaliseMember("./.imbatranim/db.sqlite")).toBe(".imbatranim/db.sqlite");
      expect(normaliseMember(".hidden")).toBe(".hidden");
    });

    it("reads the top-level segment, ignoring the archive root itself", () => {
      expect(topLevelOf("./Documents/a/b.txt")).toBe("Documents");
      expect(topLevelOf("./top.txt")).toBe("top.txt");
      expect(topLevelOf("./")).toBe("");
      expect(topLevelOf(".")).toBe("");
      expect(topLevelOf("./Documents/")).toBe("Documents");
    });
  });

  describe("manifest validation", () => {
    const good = {
      product: "ImbatranimOS",
      manifestVersion: 1,
      createdAt: "2026-08-06T10:00:00.000Z",
      imageVersion: "1.0.0",
      home: "/home/imbatranim",
      database: BACKUP_METADATA.database,
      excluded: ["./.local/share/Trash"],
    };

    it("accepts one of ours", () => {
      expect(validateManifest(good).createdAt).toBe("2026-08-06T10:00:00.000Z");
    });

    it("refuses a manifest naming a different product", () => {
      expect(() => validateManifest({ ...good, product: "SomethingElse" })).toThrow(/not an ImbatranimOS backup/);
    });

    it("refuses a manifest version this build does not understand", () => {
      expect(() => validateManifest({ ...good, manifestVersion: 2 })).toThrow(/newer version/);
    });

    it("refuses a manifest with no usable date", () => {
      expect(() => validateManifest({ ...good, createdAt: "whenever" })).toThrow(/creation date/);
      expect(() => validateManifest({ ...good, createdAt: "" })).toThrow();
    });

    it("refuses a non-object", () => {
      expect(() => validateManifest(null)).toThrow();
      expect(() => validateManifest("a string")).toThrow();
    });

    it("defaults the optional fields rather than trusting them blindly", () => {
      const m = validateManifest({
        product: "ImbatranimOS",
        manifestVersion: 1,
        createdAt: "2026-08-06T10:00:00.000Z",
      });
      expect(m.imageVersion).toBe("unknown");
      expect(m.database).toBe(BACKUP_METADATA.database);
      expect(m.excluded).toEqual([]);
    });
  });

  describe("taking a backup", () => {
    it("streams an archive carrying the user files", async () => {
      const list = await members(await takeBackup());
      expect(list).toContain("Documents/letter.txt");
      expect(list).toContain("top-level.txt");
    });

    it("carries a manifest and a database snapshot", async () => {
      const list = await members(await takeBackup());
      expect(list).toContain(BACKUP_METADATA.manifest);
      expect(list).toContain(BACKUP_METADATA.database);
    });

    it("EXCLUDES the live database, whose hot copy would be torn", async () => {
      const list = await members(await takeBackup());
      expect(list).not.toContain(".imbatranim/db.sqlite");
      expect(list).not.toContain(".imbatranim/db.sqlite-wal");
      expect(list).not.toContain(".imbatranim/db.sqlite-shm");
    });

    it("excludes the Trash", async () => {
      await fs.mkdir(join(home, ".local", "share", "Trash", "files"), {
        recursive: true,
      });
      await fs.writeFile(join(home, ".local", "share", "Trash", "files", "gone.txt"), "deleted");
      const list = await members(await takeBackup());
      expect(list.some((m) => m.includes("Trash"))).toBe(false);
    });

    it("skips apps’ caches, but carries their settings, data and state and other caches", async () => {
      const put = async (rel: string) => {
        await fs.mkdir(join(home, rel, ".."), { recursive: true });
        await fs.writeFile(join(home, rel), rel);
      };
      await put(".cache/imbatranim/hollow/thumbs.json");
      await put(".config/imbatranim/hollow/settings.json");
      await put(".local/share/imbatranim/hollow/save.json");
      await put(".local/state/imbatranim/hollow/recent.json");
      await put(".cache/fontconfig/cache.txt");
      await put("Documents/.cache/imbatranim/mine.txt");
      const list = await members(await takeBackup());
      expect(list.some((m) => m.startsWith(".cache/imbatranim"))).toBe(false);
      expect(list).toEqual(
        expect.arrayContaining([
          ".config/imbatranim/hollow/settings.json",
          ".local/share/imbatranim/hollow/save.json",
          ".local/state/imbatranim/hollow/recent.json",
          ".cache/fontconfig/cache.txt",
          "Documents/.cache/imbatranim/mine.txt",
        ]),
      );
      expect((await service.info()).excluded).toContain("./.cache/imbatranim");
    });

    it("the exclusions are ANCHORED — a user’s own .imbatranim/db.sqlite survives", async () => {
      await fs.mkdir(join(home, "Documents", ".imbatranim"), {
        recursive: true,
      });
      await fs.writeFile(join(home, "Documents", ".imbatranim", "db.sqlite"), "MINE, not the OS");
      const list = await members(await takeBackup());
      expect(list).toContain("Documents/.imbatranim/db.sqlite");
      expect(list).not.toContain(".imbatranim/db.sqlite");
    });

    it("leaves nothing behind in the home directory", async () => {
      await takeBackup();
      expect(await exists(join(home, ".imbatranim", "backup-staging"))).toBe(false);
    });

    it("the snapshot is a real SQLite database holding the live rows", async () => {
      db.db.prepare("INSERT INTO todos (text) VALUES ('walk the dog')").run();
      const tarball = await takeBackup();
      const dir = await fs.mkdtemp(join(outside, "snap-"));
      await tar(["-xzf", tarball, "-C", dir, "--", `./${BACKUP_METADATA.database}`]);
      const snapshot = new Database(join(dir, BACKUP_METADATA.database), {
        readonly: true,
      });
      const row = snapshot.prepare("SELECT text FROM todos").get() as {
        text: string;
      };
      expect(row.text).toBe("walk the dog");
      snapshot.close();
    });

    it("refuses a second concurrent backup rather than sharing a staging path", async () => {
      const first = await service.openBackupStream();
      await expect(service.openBackupStream()).rejects.toThrow(/already running/);
      first.stream.resume();
      await first.done;
      await first.dispose();
      const second = await service.openBackupStream();
      second.stream.resume();
      await second.done;
      await second.dispose();
    });

    it("reports what it will and will not include", async () => {
      const info = await service.info();
      expect(info.homeBytes).toBeGreaterThan(0);
      expect(info.suggestedFilename).toMatch(/^imbatranim-home-\d{4}-\d{2}-\d{2}\.tar\.gz$/);
      expect(info.excluded.some((e) => e.includes("Trash"))).toBe(true);
      expect(info.excluded).toContain("./.imbatranim/db.sqlite");
    });
  });

  describe("refusing what is not a backup", () => {
    it("refuses an unrelated tarball", async () => {
      const src = join(outside, "src");
      await fs.mkdir(src, { recursive: true });
      await fs.writeFile(join(src, "readme.txt"), "just some files");
      const bogus = join(outside, "not-a-backup.tar.gz");
      await tar(["-czf", bogus, "-C", src, "."]);
      await expect(service.inspect(bogus)).rejects.toThrow(/no backup manifest/);
    });

    it("refuses a file that is not an archive at all", async () => {
      const junk = join(outside, "junk.tar.gz");
      await fs.writeFile(junk, "this is plain text pretending to be gzip");
      await expect(service.inspect(junk)).rejects.toThrow(/could not be read/);
    });

    it("refuses an archive whose manifest names a different product", async () => {
      const src = join(outside, "fake");
      await fs.mkdir(join(src, ".imbatranim", "backup-staging"), {
        recursive: true,
      });
      await fs.writeFile(
        join(src, ".imbatranim", "backup-staging", "manifest.json"),
        JSON.stringify({ product: "NotUs", manifestVersion: 1 }),
      );
      const fake = join(outside, "fake.tar.gz");
      await tar(["-czf", fake, "-C", src, "."]);
      await expect(service.inspect(fake)).rejects.toThrow(/not an ImbatranimOS/);
    });

    it("DELETES the rejected upload rather than leaving it in /tmp", async () => {
      const junk = join(outside, "junk2.tar.gz");
      await fs.writeFile(junk, "nope");
      await expect(service.inspect(junk)).rejects.toThrow();
      expect(await exists(junk)).toBe(false);
    });

    it("refuses to apply an id it never issued", async () => {
      await expect(service.apply("00000000-0000-4000-8000-000000000000")).rejects.toThrow(/expired/);
    });

    it("refuses to apply the same id twice", async () => {
      const tarball = await takeBackup();
      const upload = join(outside, "upload.tar.gz");
      await fs.copyFile(tarball, upload);
      const preview = await service.inspect(upload);
      await service.apply(preview.id);
      await expect(service.apply(preview.id)).rejects.toThrow(/expired/);
    });
  });

  describe("refusing a hostile archive", () => {
    const craft = async (
      name: string,
      build: (dir: string) => Promise<void>,
      tarArgs: string[] = ["."],
    ): Promise<string> => {
      const src = join(outside, `craft-${name}`);
      const staging = join(src, ".imbatranim", "backup-staging");
      await fs.mkdir(staging, { recursive: true });
      await fs.writeFile(
        join(staging, "manifest.json"),
        JSON.stringify({
          product: "ImbatranimOS",
          manifestVersion: 1,
          createdAt: new Date().toISOString(),
          imageVersion: "crafted",
          home: "/home/imbatranim",
          database: BACKUP_METADATA.database,
          excluded: [],
        }),
      );
      const snap = new Database(join(staging, "db.sqlite"));
      snap.exec("CREATE TABLE t(a)");
      snap.close();
      await build(src);
      const out = join(outside, `${name}.tar.gz`);
      await tar(["-czf", out, "-C", src, ...tarArgs]);
      return out;
    };

    it("refuses a ../ traversal entry, and nothing escapes", async () => {
      const src = join(outside, "craft-traversal");
      await craft("traversal-base", async () => {});
      await fs.writeFile(join(outside, "ESCAPED.txt"), "escaped");
      await fs.mkdir(src, { recursive: true });
      await fs.cp(join(outside, "craft-traversal-base"), src, {
        recursive: true,
      });
      const evil = join(outside, "traversal.tar.gz");
      await execFileAsync("tar", ["-czPf", evil, ".", "../ESCAPED.txt"], {
        cwd: src,
      });
      const declared = await members(evil);
      expect(declared).toContain("../ESCAPED.txt");

      await expect(service.inspect(evil)).rejects.toThrow(/escapes|Refusing/i);
      expect(await exists(join(home, "..", "ESCAPED.txt"))).toBe(false);
      expect(await exists(join(home, "ESCAPED.txt"))).toBe(false);
    });

    it("brings a symlink pointing at /etc back as a link, and never follows it", async () => {
      const elsewhere = join(outside, "elsewhere");
      await fs.mkdir(elsewhere);
      await fs.writeFile(join(elsewhere, "untouched.txt"), "x".repeat(1000));
      const evil = await craft("symlink", async (dir) => {
        await fs.symlink("/etc", join(dir, "etc-link"));
        await fs.symlink(elsewhere, join(dir, "Documents"));
      });
      const preview = await service.inspect(evil);
      await service.apply(preview.id);

      expect(await fs.readlink(join(home, "etc-link"))).toBe("/etc");
      expect(await fs.readlink(join(home, "Documents"))).toBe(elsewhere);
      expect(await fs.readdir(elsewhere)).toEqual(["untouched.txt"]);
      expect(await fs.readFile(join(elsewhere, "untouched.txt"), "utf8")).toBe("x".repeat(1000));
      expect(await fs.readFile(join(home, "top-level.txt"), "utf8")).toBe("hello");
    });

    it("refuses an archive with an absolute member name", async () => {
      const src = join(outside, "craft-abs");
      const staging = join(src, ".imbatranim", "backup-staging");
      await fs.mkdir(staging, { recursive: true });
      await fs.writeFile(
        join(staging, "manifest.json"),
        JSON.stringify({
          product: "ImbatranimOS",
          manifestVersion: 1,
          createdAt: new Date().toISOString(),
        }),
      );
      const out = join(outside, "absolute.tar.gz");
      await tar(["-czPf", out, "-C", src, ".", "/etc/hostname"]);
      const preview = await service.inspect(out).catch((e: Error) => e);
      if (preview instanceof Error) {
        expect(preview.message).toBeTruthy();
      } else {
        await expect(service.apply(preview.id)).rejects.toThrow();
      }
    });
  });

  describe("a real round trip", () => {
    it("reports what would be replaced, before replacing anything", async () => {
      const tarball = await takeBackup();
      const upload = join(outside, "u1.tar.gz");
      await fs.copyFile(tarball, upload);
      const preview = await service.inspect(upload);

      expect(preview.manifest.product).toBe("ImbatranimOS");
      expect(preview.entries.map((e) => e.name)).toEqual(
        expect.arrayContaining(["Documents", "top-level.txt", ".imbatranim"]),
      );
      expect(preview.entries.find((e) => e.name === "Documents")?.replacesExisting).toBe(true);
      expect(preview.totalBytes).toBeGreaterThan(0);
      expect(preview.fits).toBe(true);
      expect(await fs.readFile(join(home, "Documents", "letter.txt"), "utf8")).toBe("dear world");
    });

    it("brings back a deleted file, byte for byte", async () => {
      await fs.writeFile(join(home, "Documents", "precious.txt"), "do not lose");
      const tarball = await takeBackup();
      const upload = join(outside, "u2.tar.gz");
      await fs.copyFile(tarball, upload);

      await fs.rm(join(home, "Documents", "precious.txt"));
      expect(await exists(join(home, "Documents", "precious.txt"))).toBe(false);

      const preview = await service.inspect(upload);
      const result = await service.apply(preview.id);

      expect(result.restored).toEqual(expect.arrayContaining(["Documents"]));
      expect(await fs.readFile(join(home, "Documents", "precious.txt"), "utf8")).toBe("do not lose");
    });

    it("restores the database rows, through a reopened connection", async () => {
      db.db.prepare("INSERT INTO todos (text) VALUES ('from the backup')").run();
      const tarball = await takeBackup();
      const upload = join(outside, "u3.tar.gz");
      await fs.copyFile(tarball, upload);

      db.db.prepare("DELETE FROM todos").run();
      db.db.prepare("INSERT INTO todos (text) VALUES ('after the backup')").run();

      const preview = await service.inspect(upload);
      await service.apply(preview.id);

      const rows = db.db.prepare("SELECT text FROM todos").all() as {
        text: string;
      }[];
      expect(rows.map((r) => r.text)).toEqual(["from the backup"]);
    });

    it("restores no table from before the local sign-in that held a user or a session", async () => {
      const tarball = await takeBackup();
      const upload = join(outside, "u4.tar.gz");
      await fs.copyFile(tarball, upload);
      const preview = await service.inspect(upload);
      const result = await service.apply(preview.id);

      expect(result).toBeDefined();
      const tables = db.db.prepare("SELECT name FROM sqlite_master WHERE type = 'table'").all() as { name: string }[];
      expect(tables.map((t) => t.name)).not.toContain("sessions");
      expect(tables.map((t) => t.name)).not.toContain("users");
    });

    it("ends every local session, and the restored password is the one that works", async () => {
      const local = makeLocalIdentity(db);
      await local.setUp({
        username: "Ana",
        password: "the password at backup time",
      });
      const before = await local.signIn("the password at backup time", "127.0.0.1");
      const tarball = await takeBackup();
      const upload = join(outside, "u152.tar.gz");
      await fs.copyFile(tarball, upload);

      await local.changePassword(
        "the password at backup time",
        "a password chosen later",
        `imb_session=${before.token}`,
        "127.0.0.1",
      );
      const preview = await service.inspect(upload);
      await service.apply(preview.id);

      await expect(local.authenticate(`imb_session=${before.token}`)).rejects.toThrow();
      await expect(local.signIn("a password chosen later", "127.0.0.2")).rejects.toThrow();
      await expect(local.signIn("the password at backup time", "127.0.0.3")).resolves.toBeDefined();
    });

    it("answers the restore with what was restored, and no signedOut", async () => {
      const tarball = await takeBackup();
      const upload = join(outside, "u149.tar.gz");
      await fs.copyFile(tarball, upload);
      const preview = await service.inspect(upload);

      const res = await new BackupController(service).apply({
        id: preview.id,
        confirm: "RESTORE",
      });

      expect(Object.keys(res).sort()).toEqual(["createdAt", "restored", "totalBytes"]);
    });

    it("leaves a file created AFTER the backup alone, and says which names it touched", async () => {
      const tarball = await takeBackup();
      const upload = join(outside, "u5.tar.gz");
      await fs.copyFile(tarball, upload);

      await fs.writeFile(join(home, "brand-new.txt"), "made later");
      const preview = await service.inspect(upload);
      const result = await service.apply(preview.id);

      expect(await exists(join(home, "brand-new.txt"))).toBe(true);
      expect(result.restored).not.toContain("brand-new.txt");
    });

    it("installs the snapshot as the live database and clears the staging dir", async () => {
      const tarball = await takeBackup();
      const upload = join(outside, "u6.tar.gz");
      await fs.copyFile(tarball, upload);
      const preview = await service.inspect(upload);
      await service.apply(preview.id);

      expect(await exists(join(home, ".imbatranim", "db.sqlite"))).toBe(true);
      expect(await exists(join(home, ".imbatranim", "backup-staging"))).toBe(false);
    });

    it("leaves no scratch directories behind", async () => {
      const tarball = await takeBackup();
      const upload = join(outside, "u7.tar.gz");
      await fs.copyFile(tarball, upload);
      const preview = await service.inspect(upload);
      await service.apply(preview.id);

      const left = await fs.readdir(home);
      expect(left.filter((n) => n.startsWith(".imbatranim-"))).toEqual([]);
      expect(await exists(upload)).toBe(false);
    });

    it("a backup of a restored home is itself restorable", async () => {
      const first = await takeBackup("first.tar.gz");
      const upload = join(outside, "u8.tar.gz");
      await fs.copyFile(first, upload);
      await service.apply((await service.inspect(upload)).id);

      const second = await takeBackup("second.tar.gz");
      const list = await members(second);
      expect(list).toContain(BACKUP_METADATA.manifest);
      expect(list).toContain("Documents/letter.txt");
      expect(list).not.toContain(".imbatranim/db.sqlite");
    });
  });

  describe("when the disk is too small", () => {
    it("refuses rather than half-restoring, using the declared sizes", async () => {
      const tarball = await takeBackup();
      const upload = join(outside, "u9.tar.gz");
      await fs.copyFile(tarball, upload);
      const preview = await service.inspect(upload);

      const free = jest
        .spyOn(service as unknown as { freeBytes: () => Promise<number> }, "freeBytes")
        .mockResolvedValue(1024);
      await expect(service.apply(preview.id)).rejects.toThrow(/only \d+ are free/);
      free.mockRestore();

      expect(await fs.readFile(join(home, "Documents", "letter.txt"), "utf8")).toBe("dear world");
    });

    it("reports fits:false in the preview so the UI can say so first", async () => {
      const tarball = await takeBackup();
      const upload = join(outside, "u10.tar.gz");
      await fs.copyFile(tarball, upload);
      const free = jest
        .spyOn(service as unknown as { freeBytes: () => Promise<number> }, "freeBytes")
        .mockResolvedValue(1024);
      const preview = await service.inspect(upload);
      free.mockRestore();
      expect(preview.fits).toBe(false);
    });
  });
});
