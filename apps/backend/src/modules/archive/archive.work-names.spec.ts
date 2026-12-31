import { execFileSync } from "child_process";
import * as fs from "fs/promises";
import { tmpdir } from "os";
import { basename, join } from "path";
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
});
