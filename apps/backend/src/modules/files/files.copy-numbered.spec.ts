import * as os from "os";
import { dirname, join, relative } from "path";
import { ForbiddenException, ServiceUnavailableException } from "@nestjs/common";

jest.mock("fs/promises", () => {
  const actual = jest.requireActual<typeof import("fs/promises")>("fs/promises");
  return { ...actual, copyFile: jest.fn(actual.copyFile), cp: jest.fn(actual.cp) };
});

import * as fs from "fs/promises";
import type { AppIdentity } from "../app-identity/app-identity.types";
import type { FileAccess } from "./file-access";
import { FilesService } from "./files.service";

const actual = jest.requireActual<typeof import("fs/promises")>("fs/promises");
const copyFile = fs.copyFile as unknown as jest.Mock;
const cp = fs.cp as unknown as jest.Mock;
const full = () => Object.assign(new Error("ENOSPC: no space left on device"), { code: "ENOSPC" });

describe("a copy with a number", () => {
  let home: string;
  const prev = process.env.FILES_ROOT;

  beforeEach(async () => {
    home = await actual.mkdtemp(join(os.tmpdir(), "imb-numbered-"));
    process.env.FILES_ROOT = home;
    await put("docs/notes.txt", "notes");
  });

  afterEach(async () => {
    copyFile.mockReset().mockImplementation(actual.copyFile);
    cp.mockReset().mockImplementation(actual.cp);
    process.env.FILES_ROOT = prev;
    await actual.rm(home, { recursive: true, force: true });
  });

  async function put(path: string, content: string): Promise<void> {
    await actual.mkdir(dirname(join(home, path)), { recursive: true });
    await actual.writeFile(join(home, path), content);
  }

  /** All there is in the home: a file's text, where a link points, and null for a folder. */
  async function tree(dir = home): Promise<Record<string, string | null>> {
    const out: Record<string, string | null> = {};
    for (const d of await actual.readdir(dir, { withFileTypes: true })) {
      const path = join(dir, d.name);
      const name = relative(home, path);
      if (d.isDirectory()) {
        out[name] = null;
        Object.assign(out, await tree(path));
      } else out[name] = d.isSymbolicLink() ? `-> ${await actual.readlink(path)}` : await actual.readFile(path, "utf8");
    }
    return out;
  }

  const files = new FilesService();
  const again = (path: string) => files.copyNumbered("home", path, path);

  it.each([
    ["notes.txt", "notes (2).txt", "notes (3).txt"],
    ["notes (2).txt", "notes (2) (2).txt", "notes (2) (3).txt"],
    [".bashrc", ".bashrc (2)", ".bashrc (3)"],
    ["README", "README (2)", "README (3)"],
    ["a.tar.gz", "a.tar (2).gz", "a.tar (3).gz"],
  ])("%s is copied beside itself as %s, then %s", async (name, second, third) => {
    await put(`docs/${name}`, "mine");
    const before = await tree();
    expect(await again(`docs/${name}`)).toMatchObject({ name: second, path: `docs/${second}`, size: 4 });
    expect(await again(`docs/${name}`)).toMatchObject({ name: third, path: `docs/${third}` });
    expect(await tree()).toEqual({ ...before, [`docs/${second}`]: "mine", [`docs/${third}`]: "mine" });
  });

  it("a folder is copied whole, with its number at the end and its permissions", async () => {
    await put("docs/v1.2/in/deep.txt", "deep");
    await put("docs/v1.2/.hidden", "hidden");
    await actual.mkdir(join(home, "docs/v1.2/empty"));
    await actual.chmod(join(home, "docs/v1.2"), 0o750);
    expect(await again("docs/v1.2")).toMatchObject({ name: "v1.2 (2)", type: "directory" });
    expect(await tree(join(home, "docs/v1.2 (2)"))).toEqual({
      "docs/v1.2 (2)/in": null,
      "docs/v1.2 (2)/in/deep.txt": "deep",
      "docs/v1.2 (2)/.hidden": "hidden",
      "docs/v1.2 (2)/empty": null,
    });
    expect((await actual.stat(join(home, "docs/v1.2 (2)"))).mode & 0o777).toBe(0o750);
  });

  it("a link to a file is copied as the file, and a link to a folder as a link", async () => {
    await actual.symlink("docs/notes.txt", join(home, "l.txt"));
    await actual.symlink("docs", join(home, "l"));
    await again("l.txt");
    await again("l");
    expect(await tree()).toMatchObject({ "l (2).txt": "notes", "l (2)": `-> ${join(home, "docs")}` });
  });

  it("in a linked folder the copy lies beside the file", async () => {
    await actual.symlink("docs", join(home, "l"));
    expect(await again("l/notes.txt")).toMatchObject({ path: "l/notes (2).txt" });
    expect(await tree()).toMatchObject({ "docs/notes (2).txt": "notes" });
  });

  it("a free name is taken as it is, and one that a link to nothing has is not free", async () => {
    await actual.symlink("gone", join(home, "taken.txt"));
    expect(await files.copyNumbered("home", "docs/notes.txt", "free.txt")).toMatchObject({ path: "free.txt" });
    expect(await files.copyNumbered("home", "docs/notes.txt", "taken.txt")).toMatchObject({ path: "taken (2).txt" });
    expect(await tree()).toMatchObject({ "free.txt": "notes", "taken.txt": "-> gone", "taken (2).txt": "notes" });
  });

  it("twenty at the same moment get twenty names, each with all of it", async () => {
    await put("docs/set/in/deep.txt", "deep");
    const names = (await Promise.all(Array.from({ length: 20 }, () => again("docs/notes.txt")))).map((e) => e.name);
    const folders = (await Promise.all(Array.from({ length: 20 }, () => again("docs/set")))).map((e) => e.name);
    const numbers = Array.from({ length: 20 }, (_, i) => i + 2);
    expect(names.sort()).toEqual(numbers.map((n) => `notes (${n}).txt`).sort());
    expect(folders.sort()).toEqual(numbers.map((n) => `set (${n})`).sort());
    const now = await tree();
    for (const n of numbers) {
      expect(now[`docs/notes (${n}).txt`]).toBe("notes");
      expect(now[`docs/set (${n})/in/deep.txt`]).toBe("deep");
    }
    expect(Object.keys(now)).toHaveLength(2 + 3 + 20 + 20 * 3);
  });

  it("leaves nothing when the disk is full, not half of a folder either", async () => {
    await put("docs/set/a.txt", "a");
    await put("docs/set/b.txt", "b");
    const before = await tree();
    copyFile.mockRejectedValueOnce(full());
    await expect(again("docs/notes.txt")).rejects.toBeInstanceOf(ServiceUnavailableException);
    cp.mockImplementationOnce(async (_from: string, to: string) => {
      await actual.writeFile(join(to, "a.txt"), "a");
      throw full();
    });
    await expect(again("docs/set")).rejects.toBeInstanceOf(ServiceUnavailableException);
    expect(await tree()).toEqual(before);
  });

  it.each([
    ["docs", "docs/docs", "Cannot copy a folder into itself"],
    ["docs", "docs/new/docs", "Cannot copy a folder into itself"],
    ["gone.txt", "gone.txt", "Source not found"],
    ["docs/notes.txt", "docs/notes.txt/x", "Not a folder"],
    ["", "", "Destination already exists"],
  ])("%j is not copied to %j", async (from, to, message) => {
    const before = await tree();
    await expect(files.copyNumbered("home", from, to)).rejects.toThrow(message);
    expect(await tree()).toEqual(before);
  });

  it("an app that may make only one name gets no numbered copy beside it, and can't tell what is there", async () => {
    const mine = join(home, "docs/notes.txt");
    const access = {
      assert: (_who: unknown, _op: string, key: string, shown: { path: string }) => {
        if (key !== mine) throw new ForbiddenException(`not ${shown.path}`);
        return "grant";
      },
      addOnly: () => null,
      made: () => undefined,
    } as unknown as FileAccess;
    const app: AppIdentity = { appId: "notepad", instanceId: "w1", windowId: "w1", groups: ["notepad"] };
    const checked = new FilesService(access);
    const ask = () => checked.copyNumbered("home", "docs/notes.txt", "docs/notes.txt", app);
    await expect(ask()).rejects.toThrow("not docs/notes (2).txt");
    await put("docs/notes (2).txt", "theirs");
    const before = await tree();
    await expect(ask()).rejects.toThrow("not docs/notes (2).txt");
    expect(await tree()).toEqual(before);
  });
});
