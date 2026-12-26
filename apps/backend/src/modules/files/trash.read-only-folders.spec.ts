import { execFileSync } from "child_process";
import { createHash } from "crypto";
import { promises } from "fs";
import * as fs from "fs/promises";
import { tmpdir } from "os";
import { dirname, join } from "path";
import { ConsoleLogger, Logger } from "@nestjs/common";
import { FilesService } from "./files.service";
import { TRASH_DIR, TrashService } from "./trash.service";

const refused = (code: string, what: string) => Object.assign(new Error(`${code}: ${what}`), { code });

/** Linux moves no folder that its owner can't write into, and deletes nothing in it. */
describe("read-only folders and the Trash", () => {
  let root: string;
  let trash: TrashService;
  let logged: string[];
  const prevRoot = process.env.FILES_ROOT;
  const at = (...parts: string[]) => join(root, "home", ...parts);
  const inTrash = (...parts: string[]) => at(TRASH_DIR, "files", ...parts);
  const write = async (rel: string, text: string): Promise<void> => {
    await fs.mkdir(dirname(at(rel)), { recursive: true });
    await fs.writeFile(at(rel), text);
  };
  const modeOf = async (abs: string) => ((await fs.lstat(abs)).mode & 0o7777).toString(8);
  const listed = async () => (await trash.list()).map((entry) => entry.id).sort();
  const records = async () => (await fs.readdir(at(TRASH_DIR, "info"))).sort();

  beforeEach(async () => {
    root = await fs.mkdtemp(join(tmpdir(), "imb-trash-closed-"));
    process.env.FILES_ROOT = at();
    await write("Documents/a.txt", "hello");
    trash = new TrashService(new FilesService());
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

  /** Name, mode, size and checksum of everything at `abs`. A folder that can't be read is opened for the look. */
  const listOf = async (abs: string, name = ""): Promise<string[]> => {
    const { mode, size } = await fs.lstat(abs);
    const line = `${name} ${(mode & 0o7777).toString(8)}`;
    const entries = await openForALook(abs, mode, () => fs.readdir(abs));
    if (entries === null) {
      return [
        `${line} ${size} ${createHash("sha256")
          .update(await fs.readFile(abs))
          .digest("hex")}`,
      ];
    }
    const below = await openForALook(abs, mode, async () => {
      const lists: string[][] = [];
      for (const entry of entries.sort()) lists.push(await listOf(join(abs, entry), `${name}/${entry}`));
      return lists.flat();
    });
    return [line, ...(below ?? [])];
  };
  const openForALook = async <T>(abs: string, mode: number, look: () => Promise<T>): Promise<T | null> => {
    if (!(await fs.lstat(abs)).isDirectory()) return null;
    await fs.chmod(abs, 0o700);
    try {
      return await look();
    } finally {
      await fs.chmod(abs, mode & 0o7777);
    }
  };

  const SHAPES: [string, () => Promise<void>][] = [
    ["a folder at 0555", () => fs.chmod(at("Sealed"), 0o555)],
    ["a folder at 0000", () => fs.chmod(at("Sealed"), 0o000)],
    ["a read-only folder in a writable one", () => fs.chmod(at("Sealed/mod/lib"), 0o555)],
  ];

  describe.each(SHAPES)("%s", (_, close) => {
    beforeEach(async () => {
      await write("Sealed/s.txt", "sealed");
      await write("Sealed/mod/lib/l.txt", "a module");
      await close();
    });

    it("goes to the Trash and comes back as it was", async () => {
      const before = await listOf(at("Sealed"));

      const { id } = await trash.trash("Sealed");
      expect(await listOf(inTrash(id))).toEqual(before);
      expect(await trash.restore(id)).toEqual({ path: "Sealed" });

      expect(await listOf(at("Sealed"))).toEqual(before);
      expect(await listed()).toEqual([]);
      expect(await records()).toEqual([]);
      expect(logged).toEqual([]);
    });

    it("is deleted for good, with its record", async () => {
      const { id } = await trash.trash("Sealed");

      await trash.remove(id);

      expect(await fs.readdir(inTrash())).toEqual([]);
      expect(await records()).toEqual([]);
    });

    it("goes when the Trash is emptied, and so does what comes after it", async () => {
      for (const name of ["a", "z"]) await write(`${name}/x.txt`, "x");
      for (const name of ["a", "Sealed", "z"]) await trash.trash(name);

      expect(await trash.empty()).toEqual({ removed: 3 });

      expect(await fs.readdir(inTrash())).toEqual([]);
      expect(await records()).toEqual([]);
    });
  });

  describe("a link to a read-only folder outside", () => {
    const outside = (...parts: string[]) => join(root, "outside", ...parts);
    let id: string;

    beforeEach(async () => {
      await fs.mkdir(outside("shut"), { recursive: true });
      await fs.writeFile(outside("shut", "kept.txt"), "elsewhere");
      for (const dir of [outside("shut"), outside()]) await fs.chmod(dir, 0o555);
      await fs.symlink(outside(), at("way-out"));
      ({ id } = await trash.trash("way-out"));
    });

    it.each([
      ["deleted", () => trash.remove(id)],
      ["emptied with the Trash", () => trash.empty()],
      ["restored", () => trash.restore(id)],
    ])("is %s as a link", async (how, act) => {
      await act();

      expect(await fs.readdir(inTrash())).toEqual([]);
      if (how === "restored") expect(await fs.readlink(at("way-out"))).toBe(outside());
      expect([await modeOf(outside()), await modeOf(outside("shut"))]).toEqual(["555", "555"]);
      expect(await fs.readFile(outside("shut", "kept.txt"), "utf8")).toBe("elsewhere");
    });
  });

  it("empties the rest when some can't be deleted, keeps those listed, and fails with the first error", async () => {
    for (const name of ["a", "b", "c", "d", "e"]) {
      await write(`${name}/x.txt`, "x");
      await trash.trash(name);
    }
    const order = await fs.readdir(inTrash());
    const [first, second] = [order[1], order[3]];
    const { rm } = promises;
    jest.spyOn(promises, "rm").mockImplementation((path, options) => {
      const id = [first, second].find((name) => path === inTrash(name));
      return id === undefined ? rm(path, options) : Promise.reject(refused("EIO", `rm ${id}`));
    });

    await expect(trash.empty()).rejects.toThrow(`EIO: rm ${first}`);

    expect(await listed()).toEqual([first, second].sort());
    expect(await records()).toEqual([first, second].sort().map((id) => `${id}.trashinfo`));
    expect(await fs.readFile(inTrash(first, "x.txt"), "utf8")).toBe("x");
  });

  describe.each([
    ["is deleted for good", (id: string) => trash.remove(id)],
    ["is emptied with the Trash", () => trash.empty()],
  ])("an item that %s and can't go whole", (_, act) => {
    let id: string;
    let before: string[];
    /** Each folder in the one before it, so that whatever opens the last one has passed the others. */
    const chain = async (): Promise<void> => {
      await write("item/shared/closed/theirs/t.txt", "another user's");
      await fs.chmod(at("item/shared/closed/theirs"), 0o555);
      await fs.chmod(at("item/shared/closed"), 0o555);
      await fs.chmod(at("item/shared"), 0o2775);
      await fs.chmod(at("item"), 0o755);
    };
    const comesBack = async (list: string[]): Promise<void> => {
      jest.restoreAllMocks();
      expect(await listed()).toEqual([id]);
      expect(await listOf(inTrash(id))).toEqual(list);
      await trash.restore(id);
      expect(await listOf(at("item"))).toEqual(list);
    };

    it("stays listed and comes back with every mode, when a folder in it is another user's", async () => {
      await chain();
      before = await listOf(at("item"));
      ({ id } = await trash.trash("item"));
      const { chmod } = promises;
      jest.spyOn(promises, "chmod").mockImplementation((path, mode) => {
        return String(path).endsWith("/theirs") ? Promise.reject(refused("EPERM", "chmod")) : chmod(path, mode);
      });

      await expect(act(id)).rejects.toThrow("EPERM: chmod");

      await comesBack(before);
    });

    it("comes back with what is left and its modes, when the second try ends half way", async () => {
      await chain();
      await write("item/shut/s.txt", "goes in the second try");
      await fs.chmod(at("item/shut"), 0o500);
      before = await listOf(at("item"));
      ({ id } = await trash.trash("item"));
      const { rm } = promises;
      let tries = 0;
      jest.spyOn(promises, "rm").mockImplementation(async () => {
        if (++tries === 2) await rm(inTrash(id, "shut"), { recursive: true });
        throw refused("EACCES", `rm ${tries}`);
      });

      await expect(act(id)).rejects.toThrow("EACCES: rm 2");

      await comesBack(before.filter((line) => !line.startsWith("/shut")));
    });

    it("is refused with the delete's own error when a mode can't be given back either", async () => {
      await chain();
      ({ id } = await trash.trash("item"));
      const { open } = promises;
      jest.spyOn(promises, "rm").mockRejectedValue(refused("EACCES", "rm"));
      jest.spyOn(promises, "open").mockImplementation((path, ...rest) => {
        return String(path).endsWith("/theirs") ? Promise.reject(refused("EIO", "open")) : open(path, ...rest);
      });

      await expect(act(id)).rejects.toThrow("EACCES: rm");

      expect(await modeOf(inTrash(id, "shared/closed"))).toBe("555");
    });
  });

  describe("when the move fails also for the open folder", () => {
    const REFUSED = "EACCES: rename";
    const refuseMoves = () => jest.spyOn(promises, "rename").mockRejectedValue(refused("EACCES", "rename"));

    it("a restore leaves it in the Trash with its mode, and nothing at its old place", async () => {
      await write("deep/down/Sealed/s.txt", "sealed");
      await fs.chmod(at("deep/down/Sealed"), 0o555);
      const { id } = await trash.trash("deep/down/Sealed");
      await fs.rm(at("deep"), { recursive: true });
      refuseMoves();

      await expect(trash.restore(id)).rejects.toThrow(REFUSED);

      expect(await modeOf(inTrash(id))).toBe("555");
      expect(await listed()).toEqual([id]);
      expect(await fs.readdir(at())).not.toContain("deep");
    });

    it("a delete leaves it where it is with its mode, and no record", async () => {
      await write("Sealed/s.txt", "sealed");
      await fs.chmod(at("Sealed"), 0o555);
      refuseMoves();

      await expect(trash.trash("Sealed")).rejects.toThrow(REFUSED);

      expect(await modeOf(at("Sealed"))).toBe("555");
      expect(await records()).toEqual([]);
    });
  });

  it("is restored, and says so in the log, when it can't get its mode back", async () => {
    await write("Sealed/s.txt", "sealed");
    await fs.chmod(at("Sealed"), 0o555);
    const { id } = await trash.trash("Sealed");
    jest.spyOn(promises, "open").mockRejectedValue(refused("EIO", "open"));

    expect(await trash.restore(id)).toEqual({ path: "Sealed" });

    expect(await modeOf(at("Sealed"))).toBe("700");
    expect(await listed()).toEqual([]);
    expect(await records()).toEqual([]);
    expect(logged).toEqual([expect.stringMatching(/Sealed.*EIO/)]);
  });
});
