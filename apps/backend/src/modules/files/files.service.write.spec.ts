import * as os from "os";
import { basename, dirname, join, relative } from "path";
import { ConflictException, ServiceUnavailableException } from "@nestjs/common";

jest.mock("fs/promises", () => {
  const actual = jest.requireActual<typeof import("fs/promises")>("fs/promises");
  return {
    ...actual,
    writeFile: jest.fn(actual.writeFile),
    copyFile: jest.fn(actual.copyFile),
    link: jest.fn(actual.link),
  };
});

import * as fs from "fs/promises";
import type { FileAccess } from "./file-access";
import { FilesService, versionOf } from "./files.service";
import { STAGED_NAME } from "../app-data/app-data.paths";

const actual = jest.requireActual<typeof import("fs/promises")>("fs/promises");
const writeFile = fs.writeFile as unknown as jest.Mock;
const copyFile = fs.copyFile as unknown as jest.Mock;
const link = fs.link as unknown as jest.Mock;

describe("FilesService.writeFile when the disk fills mid-save", () => {
  let service: FilesService;
  let jail: string;
  const prevEnv = process.env.FILES_ROOT;

  beforeEach(async () => {
    jail = await actual.mkdtemp(join(os.tmpdir(), "imb-write-"));
    process.env.FILES_ROOT = jail;
    service = new FilesService();
  });

  afterEach(async () => {
    writeFile.mockReset();
    writeFile.mockImplementation(actual.writeFile);
    process.env.FILES_ROOT = prevEnv;
    await actual.rm(jail, { recursive: true, force: true });
  });

  it("keeps the original bytes and leaves no staging file", async () => {
    await actual.writeFile(join(jail, "notes.txt"), "the only copy", "utf-8");
    writeFile.mockImplementationOnce(async (path: string, data: string) => {
      await actual.writeFile(path, data.slice(0, 4), "utf-8");
      throw Object.assign(new Error("ENOSPC: no space left on device"), {
        code: "ENOSPC",
      });
    });

    await expect(service.writeFile("home", "notes.txt", "a much longer replacement")).rejects.toBeInstanceOf(
      ServiceUnavailableException,
    );

    expect(await actual.readFile(join(jail, "notes.txt"), "utf-8")).toBe("the only copy");
    expect(await actual.readdir(jail)).toEqual(["notes.txt"]);
  });
});

describe("the name a save waits under", () => {
  let jail: string;
  const prevEnv = process.env.FILES_ROOT;

  beforeEach(async () => {
    jail = await actual.mkdtemp(join(os.tmpdir(), "imb-staged-"));
    process.env.FILES_ROOT = jail;
    writeFile.mockClear();
  });

  afterEach(async () => {
    process.env.FILES_ROOT = prevEnv;
    await actual.rm(jail, { recursive: true, force: true });
  });

  it.each([
    ["notes.txt", ".notes.txt."],
    ["n".repeat(204), `.${"n".repeat(40)}.`],
    ["é".repeat(125) + ".text", `.${"é".repeat(40)}.`], // 255 bytes, the most a name may have
    ["a" + "🎉".repeat(63), `.a${"🎉".repeat(39)}.`], // 253 bytes; cut by code units it would end in half an emoji
    ["two\nlines.txt", ".two\nlines.txt."],
    ["100%.txt", ".100%.txt."],
  ])("is short, whole and known as one for %j", async (name, start) => {
    const service = new FilesService();
    await service.writeFile("home", name, "first");
    await service.writeFile("home", name, "second");
    expect(await actual.readdir(jail)).toEqual([name]);
    expect(await actual.readFile(join(jail, name), "utf-8")).toBe("second");

    const staged = basename((writeFile.mock.calls as [string][])[0][0]);
    expect(staged.startsWith(`${start}imbatranim-`)).toBe(true);
    expect(Buffer.from(staged).toString("utf-8")).toBe(staged);
    expect(staged).toMatch(STAGED_NAME);
  });
});

describe("FilesService placing a file an app may only add", () => {
  let jail: string;
  const prevEnv = process.env.FILES_ROOT;
  const app = {
    appId: "notepad",
    instanceId: "w1",
    windowId: "w1",
    groups: ["notepad"],
  };
  const adds = {
    how: (_who: unknown, op: string) => (op === "create" || op === "read" ? "grant" : null),
    addOnly: (_who: unknown, key: string) => (key.endsWith("/assets") ? "folder" : "file"),
    made: () => undefined,
  } as unknown as FileAccess;

  beforeEach(async () => {
    jail = await actual.mkdtemp(join(os.tmpdir(), "imb-add-"));
    process.env.FILES_ROOT = jail;
  });

  afterEach(async () => {
    writeFile.mockReset();
    writeFile.mockImplementation(actual.writeFile);
    link.mockReset();
    link.mockImplementation(actual.link);
    process.env.FILES_ROOT = prevEnv;
    await actual.rm(jail, { recursive: true, force: true });
  });

  it("never replaces a file that appeared after the check: a 409, the other bytes kept", async () => {
    const service = new FilesService(adds);
    const target = join(jail, "assets/shot.png");
    writeFile.mockImplementationOnce(async (path: string, data: string) => {
      await actual.writeFile(target, "theirs", "utf-8");
      await actual.writeFile(path, data, "utf-8");
    });

    await expect(service.writeFile("home", "assets/shot.png", "mine", undefined, app)).rejects.toBeInstanceOf(
      ConflictException,
    );

    expect(await actual.readFile(target, "utf-8")).toBe("theirs");
    expect(await actual.readdir(join(jail, "assets"))).toEqual(["shot.png"]);
  });

  it("places it when the name is free", async () => {
    const service = new FilesService(adds);
    await service.writeFile("home", "assets/shot.png", "mine", undefined, app);
    expect(await actual.readFile(join(jail, "assets/shot.png"), "utf-8")).toBe("mine");
    expect(await actual.readdir(join(jail, "assets"))).toEqual(["shot.png"]);
  });

  it("places it by an exclusive copy where the file system has no hard links", async () => {
    const service = new FilesService(adds);
    link.mockRejectedValueOnce(
      Object.assign(new Error("EPERM: operation not permitted"), {
        code: "EPERM",
      }),
    );
    await service.writeFile("home", "assets/shot.png", "mine", undefined, app);
    expect(await actual.readFile(join(jail, "assets/shot.png"), "utf-8")).toBe("mine");
    expect(await actual.readdir(join(jail, "assets"))).toEqual(["shot.png"]);

    link.mockRejectedValueOnce(
      Object.assign(new Error("EPERM: operation not permitted"), {
        code: "EPERM",
      }),
    );
    writeFile.mockImplementationOnce(async (path: string, data: string) => {
      await actual.writeFile(join(jail, "assets/late.png"), "theirs", "utf-8");
      await actual.writeFile(path, data, "utf-8");
    });
    await expect(service.writeFile("home", "assets/late.png", "mine", undefined, app)).rejects.toBeInstanceOf(
      ConflictException,
    );
    expect(await actual.readFile(join(jail, "assets/late.png"), "utf-8")).toBe("theirs");
  });

  it("takes the file back out when its folder was swapped for a link meanwhile", async () => {
    const service = new FilesService(adds);
    await actual.mkdir(join(jail, "assets"));
    await actual.mkdir(join(jail, "elsewhere"));
    link.mockImplementationOnce(async (from: string, to: string) => {
      await actual.rename(join(jail, "assets"), join(jail, "moved"));
      await actual.symlink(join(jail, "elsewhere"), join(jail, "assets"));
      await actual.link(from.replace(join(jail, "assets"), join(jail, "moved")), to);
    });
    await expect(service.writeFile("home", "assets/shot.png", "mine", undefined, app)).rejects.toThrow(
      "The folder changed while writing",
    );
    expect(await actual.readdir(join(jail, "elsewhere"))).toEqual([]);
  });
});

describe.each(["save", "upload"])("%s through a link", (way) => {
  let base: string;
  let service: FilesService;
  const prevEnv = process.env.FILES_ROOT;

  beforeEach(async () => {
    base = await actual.mkdtemp(join(os.tmpdir(), "imb-links-"));
    process.env.FILES_ROOT = join(base, "home");
    service = new FilesService();
    await actual.mkdir(join(base, "home/real"), { recursive: true });
    await actual.mkdir(join(base, "outside"));
    await actual.writeFile(join(base, "home/real/a.txt"), "old");
    await actual.writeFile(join(base, "outside/theirs.txt"), "theirs");
    writeFile.mockClear();
    copyFile.mockClear();
  });

  afterEach(async () => {
    writeFile.mockReset().mockImplementation(actual.writeFile);
    copyFile.mockReset().mockImplementation(actual.copyFile);
    process.env.FILES_ROOT = prevEnv;
    await actual.rm(base, { recursive: true, force: true });
  });

  const BEFORE = { "home/real/a.txt": "old", "outside/theirs.txt": "theirs" };

  /** Every file and link under `base`: a file's text, or where a link points. */
  async function tree(dir = base): Promise<Record<string, string>> {
    const out: Record<string, string> = {};
    for (const d of await actual.readdir(dir, { withFileTypes: true })) {
      const path = join(dir, d.name);
      if (d.isDirectory()) Object.assign(out, await tree(path));
      else out[relative(base, path)] = d.isSymbolicLink() ? `-> ${await actual.readlink(path)}` : await text(path);
    }
    return out;
  }

  const text = (path: string) => actual.readFile(path, "utf-8");

  async function makeLinks(links: Record<string, string>): Promise<Record<string, string>> {
    for (const [at, target] of Object.entries(links)) await actual.symlink(target, join(base, at));
    return Object.fromEntries(Object.entries(links).map(([at, target]) => [at, `-> ${target}`]));
  }

  async function put(path: string, content: string, expected?: string) {
    if (way === "save") return service.writeFile("home", path, content, expected);
    const sent = join(base, "sent");
    await actual.writeFile(sent, content);
    return service.uploadFile("home", path, sent, expected);
  }

  /** The next staged file is written by `stage`, which gets its path. */
  function whenStaging(stage: (staged: string) => Promise<void>): void {
    if (way === "save") writeFile.mockImplementationOnce((staged: string) => stage(staged));
    else copyFile.mockImplementationOnce((_from: string, staged: string) => stage(staged));
  }

  it.each<[string, Record<string, string>, string, Record<string, string>]>([
    ["a link to a file", { "home/a.txt": "real/a.txt" }, "a.txt", { "home/real/a.txt": "new" }],
    ["a link to a link", { "home/a.txt": "b.txt", "home/b.txt": "real/a.txt" }, "a.txt", { "home/real/a.txt": "new" }],
    ["a file in a linked folder", { "home/l": "real" }, "l/a.txt", { "home/real/a.txt": "new" }],
    ["a new folder in a linked one", { "home/l": "real" }, "l/sub/b.txt", { "home/real/sub/b.txt": "new" }],
    ["a link whose target is gone", { "home/a.txt": "real/gone.txt" }, "a.txt", { "home/a.txt": "new" }],
    [
      "a link to a link whose target is gone",
      { "home/a.txt": "b.txt", "home/b.txt": "real/gone.txt" },
      "a.txt",
      { "home/a.txt": "new" },
    ],
    ["a link out whose target is gone", { "home/a.txt": "../outside/gone.txt" }, "a.txt", { "home/a.txt": "new" }],
  ])("%s", async (_what, links, path, changed) => {
    const linked = await makeLinks(links);
    expect(await put(path, "new")).toMatchObject({ path, size: 3 });
    expect(await tree()).toEqual({ ...BEFORE, ...linked, ...changed });
  });

  it.each<[string, Record<string, string>, string, string]>([
    ["a link to a folder", { "home/a.txt": "real" }, "a.txt", "Path is a directory"],
    ["a link out", { "home/a.txt": "../outside/theirs.txt" }, "a.txt", "Path traversal detected"],
    [
      "a link to a link out",
      { "home/a.txt": "b.txt", "home/b.txt": "../outside/theirs.txt" },
      "a.txt",
      "Path traversal detected",
    ],
    ["a new file in a folder linked out", { "home/l": "../outside" }, "l/new.txt", "Path traversal detected"],
  ])("%s is refused and nothing changes", async (_what, links, path, message) => {
    const linked = await makeLinks(links);
    await expect(put(path, "new")).rejects.toThrow(message);
    expect(await tree()).toEqual({ ...BEFORE, ...linked });
  });

  it("answers for the link, and its version lets the next one through; the file keeps its permissions", async () => {
    const real = join(base, "home/real/a.txt");
    const linked = await makeLinks({ "home/a.txt": "real/a.txt" });
    await actual.chmod(real, 0o640);
    const first = await put("a.txt", "first");
    expect(first).toMatchObject({ name: "a.txt", path: "a.txt", isSymlink: true });
    expect(first.version).toBe(versionOf(await actual.stat(real)));
    await put("a.txt", "the second", first.version);
    expect(await tree()).toEqual({ ...BEFORE, ...linked, "home/real/a.txt": "the second" });
    expect((await actual.stat(real)).mode & 0o777).toBe(0o640);

    await expect(put("a.txt", "too late", first.version)).rejects.toBeInstanceOf(ConflictException);
    expect(await text(real)).toBe("the second");
  });

  it("waits beside the file, and leaves nothing in either folder when the disk fills", async () => {
    const linked = await makeLinks({ "home/a.txt": "real/a.txt" });
    let waitedIn = "";
    whenStaging(async (staged) => {
      waitedIn = dirname(staged);
      await actual.writeFile(staged, "ne");
      throw Object.assign(new Error("ENOSPC: no space left on device"), { code: "ENOSPC" });
    });
    await expect(put("a.txt", "new")).rejects.toBeInstanceOf(ServiceUnavailableException);
    expect(waitedIn).toBe(join(base, "home/real"));
    expect(await tree()).toEqual({ ...BEFORE, ...linked });
  });

  it("writes nothing outside when the file's folder is swapped for a link out meanwhile", async () => {
    const linked = await makeLinks({ "home/a.txt": "real/a.txt" });
    whenStaging(async (staged) => {
      await actual.rename(join(base, "home/real"), join(base, "home/moved"));
      await actual.symlink("../outside", join(base, "home/real"));
      await actual.writeFile(staged, "new");
    });
    await expect(put("a.txt", "new")).rejects.toThrow("The folder changed while writing");
    expect(await tree()).toEqual({
      ...linked,
      "home/moved/a.txt": "old",
      "home/real": "-> ../outside",
      "outside/theirs.txt": "theirs",
    });
  });
});
