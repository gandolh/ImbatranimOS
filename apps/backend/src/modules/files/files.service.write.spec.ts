import * as os from "os";
import { basename, join } from "path";
import { ConflictException, ServiceUnavailableException } from "@nestjs/common";

jest.mock("fs/promises", () => {
  const actual = jest.requireActual<typeof import("fs/promises")>("fs/promises");
  return {
    ...actual,
    writeFile: jest.fn(actual.writeFile),
    link: jest.fn(actual.link),
  };
});

import * as fs from "fs/promises";
import type { FileAccess } from "./file-access";
import { FilesService } from "./files.service";
import { STAGED_NAME } from "../app-data/app-data.paths";

const actual = jest.requireActual<typeof import("fs/promises")>("fs/promises");
const writeFile = fs.writeFile as unknown as jest.Mock;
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
