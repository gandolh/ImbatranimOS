import { execFileSync } from "child_process";
import { promises } from "fs";
import * as fs from "fs/promises";
import { tmpdir } from "os";
import { dirname, join } from "path";
import { ConsoleLogger, Logger } from "@nestjs/common";
import { FilesService } from "./files.service";

const failure = (code: string) => Object.assign(new Error(`${code}: refused`), { code });

/** `fs.rm` stops at a folder that its owner can't write into. A delete for good and the end of a half copy don't. */
describe("read-only folders in Files", () => {
  let root: string;
  let files: FilesService;
  let logged: string[];
  const prevRoot = process.env.FILES_ROOT;
  const at = (...parts: string[]) => join(root, "home", ...parts);
  const write = async (rel: string, text: string): Promise<void> => {
    await fs.mkdir(dirname(at(rel)), { recursive: true });
    await fs.writeFile(at(rel), text);
  };
  const modeOf = async (abs: string) => ((await fs.lstat(abs)).mode & 0o7777).toString(8);
  const inHome = async () => (await fs.readdir(at())).sort();

  beforeEach(async () => {
    root = await fs.mkdtemp(join(tmpdir(), "imb-files-closed-"));
    process.env.FILES_ROOT = at();
    await write("Documents/a.txt", "hello");
    await write("Sealed/s.txt", "sealed");
    await write("Sealed/mod/lib/l.txt", "a module");
    files = new FilesService();
    logged = [];
    const keep = (message: unknown) => logged.push(String(message));
    Logger.overrideLogger({ log: () => undefined, warn: keep, error: keep });
  });

  afterEach(async () => {
    jest.restoreAllMocks();
    Logger.overrideLogger(new ConsoleLogger());
    if (prevRoot === undefined) delete process.env.FILES_ROOT;
    else process.env.FILES_ROOT = prevRoot;
    execFileSync("chmod", ["-R", "u+rwX", root]);
    await fs.rm(root, { recursive: true, force: true });
  });

  it.each([
    ["a folder at 0555", "Sealed", 0o555],
    ["a folder at 0000", "Sealed", 0o000],
    ["a read-only folder in a writable one", "Sealed/mod/lib", 0o555],
  ])("deletes %s for good, with what is in it", async (_, folder, mode) => {
    await fs.chmod(at(folder), mode);

    await files.delete("home", "Sealed");

    expect(await inHome()).toEqual(["Documents"]);
  });

  it("deletes a link to a read-only folder outside as a link", async () => {
    const outside = join(root, "outside");
    await fs.mkdir(outside);
    await fs.writeFile(join(outside, "kept.txt"), "elsewhere");
    await fs.chmod(outside, 0o555);
    await fs.symlink(outside, at("way-out"));
    await fs.symlink(outside, at("Sealed/way-out"));
    await fs.chmod(at("Sealed"), 0o555);

    await files.delete("home", "way-out");
    await files.delete("home", "Sealed");

    expect(await inHome()).toEqual(["Documents"]);
    expect(await modeOf(outside)).toBe("555");
    expect(await fs.readFile(join(outside, "kept.txt"), "utf8")).toBe("elsewhere");
  });

  it("leaves the modes of what stays when the delete is refused, as by a folder of another user", async () => {
    await fs.chmod(at("Sealed/mod/lib"), 0o1555);
    await fs.chmod(at("Sealed/mod"), 0o500);
    jest.spyOn(promises, "rm").mockRejectedValue(failure("EACCES"));

    await expect(files.delete("home", "Sealed")).rejects.toMatchObject({ code: "EACCES" });

    expect(await modeOf(at("Sealed"))).toBe("755");
    expect(await modeOf(at("Sealed/mod"))).toBe("500");
    expect(await modeOf(at("Sealed/mod/lib"))).toBe("1555");
    expect(await fs.readFile(at("Sealed/mod/lib/l.txt"), "utf8")).toBe("a module");
  });

  describe("a copy that fails half way", () => {
    beforeEach(async () => {
      await fs.chmod(at("Sealed/mod/lib"), 0o555);
      const { cp } = promises;
      jest.spyOn(promises, "cp").mockImplementationOnce(async (from, to, options) => {
        await cp(from, to, options);
        throw failure("ENOSPC");
      });
    });
    const copy = () => files.copyNumbered("home", "Sealed", "Copies/Sealed");

    it("leaves no half copy and says why it failed, also with a read-only folder in it", async () => {
      await expect(copy()).rejects.toThrow("The disk is full. Free some space and try again.");

      expect(await fs.readdir(at("Copies"))).toEqual([]);
      expect(await modeOf(at("Sealed/mod/lib"))).toBe("555");
      expect(logged).toEqual([]);
    });

    it("says why it failed also when the half copy can't be deleted, which goes to the server's log", async () => {
      jest.spyOn(promises, "rm").mockRejectedValue(failure("EACCES"));

      await expect(copy()).rejects.toThrow("The disk is full. Free some space and try again.");

      expect(await fs.readdir(at("Copies"))).toEqual(["Sealed"]);
      expect(await modeOf(at("Copies/Sealed/mod/lib"))).toBe("555");
      expect(logged).toEqual([expect.stringMatching(/Copies\/Sealed.*EACCES/)]);
    });
  });
});
