import { execFileSync } from "child_process";
import * as fs from "fs/promises";
import { tmpdir } from "os";
import { basename, join, relative } from "path";
import type { DbService } from "../../db/db.service";
import { FilesService } from "../files/files.service";
import { ArchiveService } from "./archive.service";
import { filesBelow, zipFile } from "./testing";

const WORK_NAMES = [".imbatranim-rollback-1", ".imbatranim-restore-1", ".imbatranim-undo-notice", ".archive-tmp-1"];
const UNDO = ".imbatranim-rollback-1/.imbatranim-undo.json";
const TARS = ["found.tar", "found.tar.gz", "found.tar.bz2", "found.tar.xz"];
const LETTERS: Record<string, string> = { gz: "z", bz2: "j", xz: "J" };

describe("Files — unpacking what has a name that a restore works with", () => {
  let home: string;
  let work: string;
  let service: ArchiveService;
  const prevRoot = process.env.FILES_ROOT;
  const at = (...parts: string[]) => join(home, ...parts);

  beforeEach(async () => {
    home = await fs.mkdtemp(join(tmpdir(), "imb-work-names-home-"));
    work = await fs.mkdtemp(join(tmpdir(), "imb-work-names-"));
    process.env.FILES_ROOT = home;
    service = new ArchiveService(new FilesService());
    await fs.mkdir(at("Documents"));
    await fs.symlink(".", at("the home"));
    await fs.symlink(home, at("Documents", "up"));
  });

  afterEach(async () => {
    if (prevRoot === undefined) delete process.env.FILES_ROOT;
    else process.env.FILES_ROOT = prevRoot;
    for (const dir of [home, work]) await fs.rm(dir, { recursive: true, force: true });
  });

  /** An archive at `path` in the home, packed by `tar` or as a zip by its ending, with a file at each of `names`. */
  const pack = async (path: string, names: string[]): Promise<void> => {
    if (path.endsWith(".zip")) {
      await fs.writeFile(
        at(path),
        zipFile(
          3,
          names.map((name) => [name, "text"]),
        ),
      );
      return;
    }
    for (const name of names) {
      await fs.mkdir(join(work, name, ".."), { recursive: true });
      await fs.writeFile(join(work, name), "text");
    }
    execFileSync("tar", [`-c${LETTERS[path.split(".").pop() ?? ""] ?? ""}f`, at(path), "-C", work, ...names]);
  };
  /** One compressed file at `path` in the home, without a tar in it. */
  const compress = async (path: string, program: string): Promise<void> => {
    const plain = join(work, basename(path).replace(/\.\w+$/, ""));
    await fs.writeFile(plain, "text");
    execFileSync(program, [plain]);
    await fs.rename(join(work, basename(path)), at(path));
  };

  const refusalOf = (entry: string) =>
    `400: Refusing archive entry with a name that only a restore may use in the home folder: ${entry}`;
  /** What the unpacking answers. Nothing in the home is another after it. */
  const answerTo = async (unpack: () => Promise<unknown>): Promise<string> => {
    const before = await filesBelow(home);
    const answer = await unpack().then(
      () => "it was unpacked",
      (err: { status?: number; message?: string }) => `${err.status}: ${err.message}`,
    );
    expect(await filesBelow(home)).toEqual(before);
    return answer;
  };

  it.each([...TARS, "found.zip"])("refuses %s at the top of the home, and names the entry", async (path) => {
    await pack(path, ["photos/cat.txt", UNDO]);

    expect(await answerTo(() => service.extract("home", path, ""))).toBe(refusalOf(UNDO));
  });

  it.each(WORK_NAMES)("refuses %s there, as a folder and as a file", async (name) => {
    await pack("folder.zip", [`${name}/a.txt`]);
    await pack("file.zip", ["photos/cat.txt", name]);

    expect(await answerTo(() => service.extract("home", "folder.zip", ""))).toBe(refusalOf(`${name}/a.txt`));
    expect(await answerTo(() => service.extract("home", "file.zip", ""))).toBe(refusalOf(name));
  });

  describe.each(["found.tar.gz", "found.zip"])("%s", (path) => {
    it.each(["/", ".", "Documents/..", "the home", "Documents/up"])(
      "is refused when the home is named as %s",
      async (dest) => {
        await pack(path, [`././/${UNDO}`]);

        expect(await answerTo(() => service.extract("home", path, dest))).toBe(refusalOf(UNDO));
      },
    );

    it.each([
      [".imbatranim-rollback-1", ".imbatranim-rollback-1"],
      ["the home/.imbatranim-rollback-1", ".imbatranim-rollback-1"],
      [".imbatranim-restore-1/deep", ".imbatranim-restore-1/deep"],
    ])("is refused into %s, whatever is in it", async (dest, place) => {
      await pack(path, ["cat.txt"]);

      expect(await answerTo(() => service.extract("home", path, dest))).toBe(refusalOf(place));
    });

    it("is refused when its folder would get such a name from the archive's own", async () => {
      const named = path.replace("found", ".imbatranim-rollback-1");
      await pack(named, [".imbatranim-undo.json"]);

      expect(await answerTo(() => service.extract("home", named))).toBe(refusalOf(".imbatranim-rollback-1"));
    });

    it("is refused as a job too", async () => {
      await pack(path, [UNDO]);

      const { id } = service.startExtractJob("home", path, "");
      while (service.getJob(id).state === "running") await new Promise((resolve) => setTimeout(resolve, 5));

      expect(service.getJob(id).state).toBe("failed");
      expect(service.getJob(id).error).toContain(".imbatranim-rollback-1");
      expect(await fs.readdir(home)).not.toContain(".imbatranim-rollback-1");
    });

    it("is refused when that entry alone is chosen, and unpacks the others", async () => {
      await pack(path, ["photos/cat.txt", UNDO]);

      expect(await answerTo(() => service.extract("home", path, "", [UNDO]))).toBe(refusalOf(UNDO));
      await service.extract("home", path, "", ["photos/cat.txt"]);

      expect((await fs.readdir(home)).sort()).toEqual(["Documents", path, "photos", "the home"].sort());
    });

    it.each([
      ["its own new folder", undefined, "found"],
      ["a folder of the person's", "Documents", "Documents"],
    ])("is unpacked into %s, where the names mean nothing", async (_, dest, folder) => {
      await pack(path, [UNDO]);

      await service.extract("home", path, dest);

      expect(await fs.readFile(at(folder, UNDO), "utf8")).toBe("text");
    });
  });

  it.each([
    ["gz", "gzip"],
    ["bz2", "bzip2"],
    ["xz", "xz"],
  ])("refuses a lone .%s file of such a name, beside itself and through a link", async (ending, program) => {
    await compress(`.imbatranim-undo-notice.${ending}`, program);
    await compress(`Documents/.imbatranim-undo-notice.${ending}`, program);
    await compress(`cat.txt.${ending}`, program);

    const notice = `.imbatranim-undo-notice.${ending}`;
    const refusal = refusalOf(".imbatranim-undo-notice");
    expect(await answerTo(() => service.extract("home", notice))).toBe(refusal);
    expect(await answerTo(() => service.extract("home", `Documents/${notice}`, "the home"))).toBe(refusal);
    expect(await answerTo(() => service.extract("home", `cat.txt.${ending}`, ".imbatranim-rollback-1"))).toBe(
      refusalOf(".imbatranim-rollback-1/cat.txt"),
    );
    await service.extract("home", `Documents/.imbatranim-undo-notice.${ending}`);
    expect(await fs.readFile(at("Documents/.imbatranim-undo-notice"), "utf8")).toBe("text");
  });

  const DATABASE = ".imbatranim/db.sqlite";
  const systems = (entry: string) => `400: Refusing archive entry in a place that only the system may use: ${entry}`;

  describe("what only the system may keep in the home", () => {
    beforeEach(async () => {
      await fs.mkdir(at(".imbatranim"));
      await fs.writeFile(at(DATABASE), "the machine's own");
    });

    it.each([...TARS, "found.zip"])("refuses its database from %s, and names the entry", async (path) => {
      await pack(path, ["photos/cat.txt", DATABASE]);

      expect(await answerTo(() => service.extract("home", path, ""))).toBe(systems(DATABASE));
      expect(await fs.readFile(at(DATABASE), "utf8")).toBe("the machine's own");
    });

    it.each([`${DATABASE}-wal`, ".imbatranim/apps/todo@1/server.mjs", ".imbatranim/new/a.txt", ".imbatranim"])(
      "refuses %s too",
      async (entry) => {
        await pack("found.zip", ["photos/cat.txt", entry]);

        expect(await answerTo(() => service.extract("home", "found.zip", ""))).toBe(systems(entry));
      },
    );

    describe.each(["found.tar.gz", "found.zip"])("%s", (path) => {
      it.each(["/", ".", "Documents/..", "the home", "Documents/up"])(
        "is refused when the home is named as %s",
        async (dest) => {
          await pack(path, [`././/${DATABASE}`]);

          expect(await answerTo(() => service.extract("home", path, dest))).toBe(systems(DATABASE));
        },
      );

      it.each([
        [".imbatranim", ".imbatranim"],
        ["the home/.imbatranim/", ".imbatranim"],
        ["Documents/up/.imbatranim/new/deep", ".imbatranim/new/deep"],
      ])("is refused into %s, whatever is in it", async (dest, place) => {
        await pack(path, ["cat.txt"]);

        expect(await answerTo(() => service.extract("home", path, dest))).toBe(systems(place));
      });

      it("is refused beside itself when it lies in that folder", async () => {
        await pack(path, ["cat.txt"]);
        await fs.rename(at(path), at(".imbatranim", path));

        expect(await answerTo(() => service.extract("home", `.imbatranim/${path}`))).toBe(systems(".imbatranim/found"));
      });

      it("is refused as a job too", async () => {
        await pack(path, [DATABASE]);

        const { id } = service.startExtractJob("home", path, "");
        while (service.getJob(id).state === "running") await new Promise((resolve) => setTimeout(resolve, 5));

        expect(service.getJob(id).state).toBe("failed");
        expect(service.getJob(id).error).toContain(DATABASE);
        expect(await fs.readFile(at(DATABASE), "utf8")).toBe("the machine's own");
      });

      it("is refused when that entry alone is chosen, and unpacks the others", async () => {
        await pack(path, ["photos/cat.txt", DATABASE]);

        expect(await answerTo(() => service.extract("home", path, "", [DATABASE]))).toBe(systems(DATABASE));
        await service.extract("home", path, "", ["photos/cat.txt"]);

        expect(await fs.readFile(at("photos/cat.txt"), "utf8")).toBe("text");
        expect(await fs.readFile(at(DATABASE), "utf8")).toBe("the machine's own");
      });

      it.each([
        ["its own new folder", undefined, "found", DATABASE],
        ["a folder of the person's", "Documents", "Documents", DATABASE],
        ["the top, where another folder has such a name", "", "", `photos/${DATABASE}`],
        ["the top, where a name only begins like it", "", "", ".imbatranim-photos/cat.txt"],
      ])("is unpacked into %s", async (_, dest, folder, entry) => {
        await pack(path, [entry]);

        await service.extract("home", path, dest);

        expect(await fs.readFile(at(folder, entry), "utf8")).toBe("text");
        expect(await fs.readFile(at(DATABASE), "utf8")).toBe("the machine's own");
      });
    });

    it.each([
      ["gz", "gzip"],
      ["bz2", "bzip2"],
      ["xz", "xz"],
    ])("refuses a lone .%s file there, beside itself and from elsewhere", async (ending, program) => {
      const log = `db.sqlite-wal.${ending}`;
      await compress(`.imbatranim/${log}`, program);
      await compress(`Documents/${log}`, program);

      const refused = systems(`${DATABASE}-wal`);
      expect(await answerTo(() => service.extract("home", `.imbatranim/${log}`))).toBe(refused);
      expect(await answerTo(() => service.extract("home", `Documents/${log}`, "the home/.imbatranim"))).toBe(refused);
      await service.extract("home", `Documents/${log}`);
      expect(await fs.readFile(at("Documents/db.sqlite-wal"), "utf8")).toBe("text");
    });
  });

  describe("a database that lies elsewhere", () => {
    const databaseAt = (path: string) =>
      new ArchiveService(new FilesService(), { path: () => path } as unknown as DbService);
    const unpackTop = async (archives: ArchiveService, entry: string) => {
      await fs.rm(work, { recursive: true, force: true });
      await pack("found.tar.gz", [entry]);
      await pack("found.zip", [entry]);
      return [
        await answerTo(() => archives.extract("home", "found.tar.gz", "")),
        await answerTo(() => archives.extract("home", "found.zip", "")),
      ];
    };

    it.each(["data/box/", ""])(
      "is refused in the folder '%s', with what the server keeps beside it",
      async (folder) => {
        await fs.mkdir(at(folder), { recursive: true });
        const archives = databaseAt(relative(process.cwd(), at(folder, "machine.db")));

        for (const name of [
          "machine.db",
          "machine.db-wal",
          "machine.db-shm",
          "machine.db-journal",
          "apps/todo@1/server.mjs",
          "drafts/1.json",
          "browser-profile.key",
        ]) {
          const refused = systems(`${folder}${name}`);
          expect(await unpackTop(archives, `${folder}${name}`)).toEqual([refused, refused]);
        }
      },
    );

    it("leaves the rest of that folder to the person", async () => {
      await fs.mkdir(at("data/box"), { recursive: true });
      await pack("found.zip", ["data/box/cat.txt"]);

      await databaseAt(at("data/box/machine.db")).extract("home", "found.zip", "");

      expect(await fs.readFile(at("data/box/cat.txt"), "utf8")).toBe("text");
    });

    it("is refused where it really lies, and in the place of a link that leads there", async () => {
      await fs.mkdir(at("var/state/box"), { recursive: true });
      await fs.symlink("var/state", at("middle"));
      await fs.symlink("middle", at("data"));
      const archives = databaseAt(at("data/box/machine.db"));

      for (const entry of ["var/state/box/machine.db", "middle/a.txt", "data/a.txt"]) {
        expect(await unpackTop(archives, entry)).toEqual([systems(entry), systems(entry)]);
      }
    });

    it("is refused where the system's folder leads", async () => {
      await fs.mkdir(at("var/system"), { recursive: true });
      await fs.symlink(at("var/system"), at(".imbatranim"));

      for (const entry of [DATABASE, "var/system/db.sqlite"]) {
        expect(await unpackTop(service, entry)).toEqual([systems(entry), systems(entry)]);
      }
    });
  });
});
