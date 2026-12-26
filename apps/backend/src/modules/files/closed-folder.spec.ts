import { execFileSync } from "child_process";
import * as fs from "fs/promises";
import { tmpdir } from "os";
import { dirname, join } from "path";
import { giveMode, openFolder, removeUnpacked } from "./closed-folder";

describe("folders that their owner can't write into", () => {
  let root: string;
  const at = (...parts: string[]) => join(root, ...parts);
  const write = async (rel: string, text = "x"): Promise<void> => {
    await fs.mkdir(dirname(at(rel)), { recursive: true });
    await fs.writeFile(at(rel), text);
  };
  const modeOf = async (rel: string) => ((await fs.lstat(at(rel))).mode & 0o7777).toString(8);

  beforeEach(async () => {
    root = await fs.mkdtemp(join(tmpdir(), "imb-closed-"));
    await write("outside/shut/kept.txt", "elsewhere");
    await fs.chmod(at("outside/shut"), 0o555);
    await fs.chmod(at("outside"), 0o555);
  });

  afterEach(async () => {
    execFileSync("chmod", ["-R", "u+rwX", root]);
    await fs.rm(root, { recursive: true, force: true });
  });

  const outsideIsAsItWas = async () => {
    expect([await modeOf("outside"), await modeOf("outside/shut")]).toEqual(["555", "555"]);
    expect(await fs.readFile(at("outside/shut/kept.txt"), "utf8")).toBe("elsewhere");
  };

  it("are deleted with everything in them, and a link among it goes as a link", async () => {
    for (const rel of ["tree/a/1.txt", "tree/a/b/2.txt", "tree/none/3.txt", "tree/open/4.txt"]) await write(rel);
    await fs.symlink(at("outside"), at("tree/a/way-out"));
    for (const [rel, mode] of [
      ["tree/a/b", 0o500],
      ["tree/a", 0o555],
      ["tree/none", 0o000],
      ["tree", 0o555],
    ] as const) {
      await fs.chmod(at(rel), mode);
    }

    await removeUnpacked(at("tree"));

    expect(await fs.readdir(root)).toEqual(["outside"]);
    await outsideIsAsItWas();
  });

  it("aren't opened behind a link that can't be deleted", async () => {
    await fs.mkdir(at("shut"));
    await fs.symlink(at("outside"), at("shut/way-out"));
    await fs.chmod(at("shut"), 0o555);

    await expect(removeUnpacked(at("shut/way-out"))).rejects.toMatchObject({ code: "EACCES" });

    await outsideIsAsItWas();
  });

  it("open to their owner alone, and get back all four digits of their mode", async () => {
    await fs.mkdir(at("shut"));
    await fs.chmod(at("shut"), 0o1055);

    const mode = await openFolder(at("shut"));

    expect(await modeOf("shut")).toBe("700");
    await giveMode(at("shut"), mode ?? 0);
    expect(await modeOf("shut")).toBe("1055");
  });

  it("stay as they are behind a link", async () => {
    await fs.symlink(at("outside"), at("way-out"));

    expect(await openFolder(at("way-out"))).toBeNull();
    await giveMode(at("way-out"), 0o700);

    await outsideIsAsItWas();
  });
});
