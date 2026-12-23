import * as os from "os";
import { basename, dirname, join, relative } from "path";
import { ServiceUnavailableException } from "@nestjs/common";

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
import type { AppIdentity } from "../app-identity/app-identity.types";
import type { FileAccess } from "./file-access";
import { FilesController } from "./files.controller";
import { FilesService } from "./files.service";
import { TRASH_DIR, TrashService } from "./trash.service";

const actual = jest.requireActual<typeof import("fs/promises")>("fs/promises");
const writeFile = fs.writeFile as unknown as jest.Mock;
const copyFile = fs.copyFile as unknown as jest.Mock;
const link = fs.link as unknown as jest.Mock;

const failing = (code: string) => Object.assign(new Error(`${code}: made up`), { code });
const IN_TRASH = `home/${TRASH_DIR}/files`;
const RECORDS = `home/${TRASH_DIR}/info`;

describe("an upload with replaced=trash", () => {
  let base: string;
  let trash: TrashService;
  let controller: FilesController;
  const prev = { files: process.env.FILES_ROOT, notes: process.env.NOTES_DIR };

  beforeEach(async () => {
    base = await actual.mkdtemp(join(os.tmpdir(), "imb-replaced-"));
    process.env.FILES_ROOT = join(base, "home");
    process.env.NOTES_DIR = join(base, "notes");
    const mayAll = { assert: () => "grant", how: () => "grant", addOnly: () => null, made: () => undefined };
    const files = new FilesService(mayAll as unknown as FileAccess);
    trash = new TrashService(files);
    controller = new FilesController(files, trash);
    await put("home/real/a.txt", "old");
    await put("outside/theirs.txt", "theirs");
  });

  afterEach(async () => {
    writeFile.mockReset().mockImplementation(actual.writeFile);
    copyFile.mockReset().mockImplementation(actual.copyFile);
    link.mockReset().mockImplementation(actual.link);
    process.env.FILES_ROOT = prev.files;
    process.env.NOTES_DIR = prev.notes;
    await actual.rm(base, { recursive: true, force: true });
  });

  const BEFORE = { "home/real/a.txt": "old", "outside/theirs.txt": "theirs" };

  async function put(path: string, content: string): Promise<void> {
    await actual.mkdir(dirname(join(base, path)), { recursive: true });
    await actual.writeFile(join(base, path), content);
  }

  /** Every file and link under `base`: a file's text, where a link points, or "record" for one of the Trash. */
  async function tree(dir = base): Promise<Record<string, string>> {
    const out: Record<string, string> = {};
    for (const d of await actual.readdir(dir, { withFileTypes: true })) {
      const path = join(dir, d.name);
      const name = relative(base, path);
      if (d.isDirectory()) Object.assign(out, await tree(path));
      else if (d.isSymbolicLink()) out[name] = `-> ${await actual.readlink(path)}`;
      else out[name] = name.startsWith(RECORDS) ? "record" : await actual.readFile(path, "utf-8");
    }
    return out;
  }

  const trashed = (id: string, content: string) => ({
    [`${IN_TRASH}/${id}`]: content,
    [`${RECORDS}/${id}.trashinfo`]: "record",
  });

  let sent = 0;
  async function upload(
    path: string,
    content = "new",
    { root = "home", replaced = "trash", who = null as AppIdentity | null } = {},
  ) {
    const waiting = join(base, `sent-${++sent}`);
    await actual.writeFile(waiting, content);
    return controller.upload(who, { path: waiting, originalname: basename(path) }, root, path, "", replaced);
  }

  it.each<[string, Record<string, string>, string, Record<string, string>]>([
    ["nothing", {}, "real/b.txt", { "home/real/b.txt": "new" }],
    ["a file", {}, "real/a.txt", { "home/real/a.txt": "new", ...trashed("a.txt", "old") }],
    [
      "a file in a linked folder",
      { "home/l": "real" },
      "l/a.txt",
      { "home/real/a.txt": "new", ...trashed("a.txt", "old") },
    ],
    [
      "a link to a file",
      { "home/a.txt": "real/a.txt" },
      "a.txt",
      { "home/a.txt": "new", ...trashed("a.txt", "-> real/a.txt") },
    ],
    ["a link to a folder", { "home/a.txt": "real" }, "a.txt", { "home/a.txt": "new", ...trashed("a.txt", "-> real") }],
    ["a link to nothing", { "home/a.txt": "gone" }, "a.txt", { "home/a.txt": "new", ...trashed("a.txt", "-> gone") }],
    [
      "a link out",
      { "home/a.txt": "../outside/theirs.txt" },
      "a.txt",
      { "home/a.txt": "new", ...trashed("a.txt", "-> ../outside/theirs.txt") },
    ],
  ])("over %s", async (_what, links, path, changed) => {
    const linked: Record<string, string> = {};
    for (const [at, target] of Object.entries(links)) {
      await actual.symlink(target, join(base, at));
      linked[at] = `-> ${target}`;
    }
    expect(await upload(path)).toMatchObject({ path, size: 3, type: "file", isSymlink: false });
    expect(await tree()).toEqual({ ...BEFORE, ...linked, ...changed });
  });

  it("without the field the same link stays, the file behind it is written, and the Trash is as before", async () => {
    await actual.symlink("real/a.txt", join(base, "home/a.txt"));
    await upload("a.txt", "saved", { replaced: "" });
    expect(await tree()).toEqual({ ...BEFORE, "home/a.txt": "-> real/a.txt", "home/real/a.txt": "saved" });
  });

  it("the new file has the old one's permissions, and the file behind a link gives its own", async () => {
    const mode = async (path: string) => (await actual.lstat(join(base, path))).mode & 0o777;
    await actual.chmod(join(base, "home/real/a.txt"), 0o640);
    await actual.symlink("real/a.txt", join(base, "home/a.txt"));
    await actual.symlink("real", join(base, "home/folder"));
    await upload("a.txt");
    expect(await mode("home/a.txt")).toBe(0o640);
    await upload("real/a.txt");
    expect(await mode("home/real/a.txt")).toBe(0o640);
    expect(await mode(`${IN_TRASH}/a-1.txt`)).toBe(0o640);
    await upload("new.txt");
    await upload("folder");
    expect(await mode("home/folder")).toBe(await mode("home/new.txt"));
  });

  it("Restore brings the old one back beside the new one", async () => {
    await upload("real/a.txt");
    expect(await trash.list()).toMatchObject([{ id: "a.txt", originalPath: "real/a.txt" }]);
    expect(await trash.restore("a.txt")).toEqual({ path: "real/a (2).txt" });
    expect(await tree()).toEqual({ ...BEFORE, "home/real/a.txt": "new", "home/real/a (2).txt": "old" });
  });

  it.each([
    ["real", "Path is a directory"],
    ["empty", "Path is a directory"],
    [".", "Path is a directory"],
    [`${TRASH_DIR}/files/t.txt`, "Cannot trash the Trash"],
  ])("%s is not replaced, and nothing moves", async (path, message) => {
    await actual.mkdir(join(base, "home/empty"));
    await put(`${IN_TRASH}/t.txt`, "trashed");
    const before = await tree();
    await expect(upload(path)).rejects.toThrow(message);
    expect(await tree()).toEqual(before);
    expect((await actual.stat(join(base, "home/empty"))).isDirectory()).toBe(true);
  });

  describe("when a step fails, the old file is where it was, the Trash is empty and no other file is left", () => {
    it("the disk is full while the new file is written", async () => {
      copyFile.mockImplementationOnce(async (_from: string, staged: string) => {
        expect(dirname(staged)).toBe(join(base, "home/real"));
        await actual.writeFile(staged, "ne");
        throw failing("ENOSPC");
      });
      await expect(upload("real/a.txt")).rejects.toBeInstanceOf(ServiceUnavailableException);
      expect(await tree()).toEqual(BEFORE);
    });

    it("the disk is full when the Trash writes its record", async () => {
      writeFile.mockRejectedValueOnce(failing("ENOSPC"));
      await expect(upload("real/a.txt")).rejects.toBeInstanceOf(ServiceUnavailableException);
      expect(await tree()).toEqual(BEFORE);
    });

    it("the Trash is a link", async () => {
      await actual.mkdir(join(base, "home/elsewhere"));
      await actual.mkdir(dirname(join(base, "home", TRASH_DIR)), { recursive: true });
      await actual.symlink("../../elsewhere", join(base, "home", TRASH_DIR));
      await expect(upload("real/a.txt")).rejects.toThrow("The Trash can't be used");
      expect(await tree()).toEqual({ ...BEFORE, [`home/${TRASH_DIR}`]: "-> ../../elsewhere" });
      await upload("real/b.txt");
      expect(await tree()).toMatchObject({ "home/real/b.txt": "new" });
    });

    it.each([
      ["a file", "real/a.txt", BEFORE],
      ["a link", "a.txt", { ...BEFORE, "home/a.txt": "-> real/a.txt" }],
    ])("the new one can't take the name of %s", async (_what, path, after) => {
      if (path === "a.txt") await actual.symlink("real/a.txt", join(base, "home/a.txt"));
      let meanwhile: Record<string, string> = {};
      link.mockImplementationOnce(async () => {
        meanwhile = await tree();
        throw failing("EIO");
      });
      await expect(upload(path)).rejects.toThrow("EIO");
      expect(meanwhile).toHaveProperty([`${IN_TRASH}/a.txt`]);
      expect(meanwhile).not.toHaveProperty([`home/${path}`]);
      expect(await tree()).toEqual(after);
    });
  });

  it("says that the old file is in the Trash when it can't come back from there either", async () => {
    link.mockRejectedValue(failing("EIO"));
    await expect(upload("real/a.txt")).rejects.toThrow("The upload failed, and the old file is in the Trash");
    expect(await tree()).toEqual({ "outside/theirs.txt": "theirs", ...trashed("a.txt", "old") });
  });

  it("takes the name without a hard link where the file system has none", async () => {
    link.mockRejectedValueOnce(failing("EPERM"));
    await upload("real/a.txt");
    expect(await tree()).toEqual({ ...BEFORE, "home/real/a.txt": "new", ...trashed("a.txt", "old") });
  });

  it("never writes over a file that took the name in between: that one goes to the Trash as well", async () => {
    link.mockImplementationOnce(async (staged: string, at: string) => {
      await actual.writeFile(at, "another");
      await actual.link(staged, at);
    });
    await upload("real/a.txt");
    expect(await tree()).toEqual({
      ...BEFORE,
      "home/real/a.txt": "new",
      ...trashed("a.txt", "old"),
      ...trashed("a-1.txt", "another"),
    });
  });

  it("a folder that took the name in between stays, and the upload fails", async () => {
    link.mockImplementationOnce(async (staged: string, at: string) => {
      await actual.mkdir(at);
      await actual.link(staged, at);
    });
    await expect(upload("real/a.txt")).rejects.toThrow("Path is a directory");
    expect((await actual.stat(join(base, "home/real/a.txt"))).isDirectory()).toBe(true);
    expect(await tree()).toEqual({ "home/real/a (2).txt": "old", "outside/theirs.txt": "theirs" });
  });

  it("twenty uploads of one name at the same moment lose no bytes", async () => {
    const contents = Array.from({ length: 20 }, (_, i) => `new ${i}`);
    await Promise.all(contents.map((content) => upload("real/a.txt", content)));
    const { "outside/theirs.txt": _theirs, ...rest } = await tree();
    const texts = Object.values(rest).filter((text) => text !== "record");
    expect(texts.sort()).toEqual(["old", ...contents].sort());
    expect(Object.keys(rest).filter((name) => !name.startsWith(`home/${TRASH_DIR}`))).toEqual(["home/real/a.txt"]);
  });

  it("writes and moves nothing when the folder is swapped for a link out meanwhile", async () => {
    copyFile.mockImplementationOnce(async (from: string, staged: string) => {
      await actual.copyFile(from, staged);
      await actual.rename(join(base, "home/real"), join(base, "home/moved"));
      await actual.symlink("../outside", join(base, "home/real"));
      await put("outside/a.txt", "theirs too");
    });
    await expect(upload("real/a.txt")).rejects.toThrow("The folder changed while writing");
    const { [`home/moved/a.txt`]: old, ...rest } = await tree();
    expect(old).toBe("old");
    expect(rest).toMatchObject({
      "home/real": "-> ../outside",
      "outside/a.txt": "theirs too",
      "outside/theirs.txt": "theirs",
    });
    expect(Object.keys(rest).filter((name) => name.startsWith("outside"))).toHaveLength(2);
  });

  it("does nothing on the notes root, and nothing for an app that calls", async () => {
    await put("notes/n.txt", "old");
    await upload("n.txt", "new", { root: "notes" });
    const app: AppIdentity = { appId: "notepad", instanceId: "w1", windowId: "w1", groups: ["notepad"] };
    await upload("real/a.txt", "new", { who: app });
    expect(await tree()).toEqual({ ...BEFORE, "home/real/a.txt": "new", "notes/n.txt": "new" });
  });
});
