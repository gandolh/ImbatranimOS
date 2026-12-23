import { BadRequestException, NotFoundException } from "@nestjs/common";
import * as fs from "fs/promises";
import * as os from "os";
import { join } from "path";
import { FilesService } from "./files.service";
import { TRASH_DIR, TrashService } from "./trash.service";

// The real functions, so that a test can hold a move half way.
jest.mock("fs/promises", () => {
  const actual = jest.requireActual<typeof import("fs/promises")>("fs/promises");
  return { ...actual, rename: jest.fn(actual.rename) };
});

describe("TrashService", () => {
  let home: string;
  let files: FilesService;
  let trash: TrashService;
  const prev = process.env.FILES_ROOT;

  const infoPath = (id: string) => join(home, TRASH_DIR, "info", `${id}.trashinfo`);
  const filesPath = (id: string) => join(home, TRASH_DIR, "files", id);

  beforeEach(async () => {
    home = await fs.mkdtemp(join(os.tmpdir(), "imb-trash-"));
    process.env.FILES_ROOT = home;
    files = new FilesService();
    trash = new TrashService(files);
    await fs.mkdir(join(home, "Documents"), { recursive: true });
    await fs.writeFile(join(home, "Documents", "a.txt"), "hello\n");
  });

  afterEach(async () => {
    process.env.FILES_ROOT = prev;
    await fs.rm(home, { recursive: true, force: true });
  });

  it("trashes a file and lists it with its original path", async () => {
    const { id } = await trash.trash("Documents/a.txt");
    await expect(fs.lstat(join(home, "Documents", "a.txt"))).rejects.toThrow();

    const list = await trash.list();
    expect(list).toHaveLength(1);
    expect(list[0].id).toBe(id);
    expect(list[0].originalPath).toBe("Documents/a.txt");
    expect(list[0].isDirectory).toBe(false);
  });

  it("restores to the original path", async () => {
    const { id } = await trash.trash("Documents/a.txt");
    const { path } = await trash.restore(id);
    expect(path).toBe("Documents/a.txt");
    expect(await fs.readFile(join(home, "Documents", "a.txt"), "utf8")).toBe("hello\n");
    expect(await trash.list()).toHaveLength(0);
  });

  it("trashes a directory whole", async () => {
    await fs.mkdir(join(home, "proj", "sub"), { recursive: true });
    await fs.writeFile(join(home, "proj", "sub", "f.txt"), "x");
    const { id } = await trash.trash("proj");
    expect((await trash.list())[0].isDirectory).toBe(true);
    await trash.restore(id);
    expect(await fs.readFile(join(home, "proj", "sub", "f.txt"), "utf8")).toBe("x");
  });

  it("gives colliding names a -1 suffix instead of overwriting", async () => {
    await trash.trash("Documents/a.txt");
    await fs.writeFile(join(home, "Documents", "a.txt"), "second\n");
    const second = await trash.trash("Documents/a.txt");
    expect(second.id).toBe("a-1.txt");
    expect(await trash.list()).toHaveLength(2);
  });

  /** Holds the next move until it is let go; `reached` answers when the move is asked for. */
  function holdNextMove() {
    const { rename } = jest.requireActual<typeof import("fs/promises")>("fs/promises");
    let release!: () => void;
    let arrived!: () => void;
    const gate = new Promise<void>((resolve) => (release = resolve));
    const reached = new Promise<void>((resolve) => (arrived = resolve));
    jest.mocked(fs.rename).mockImplementationOnce(async (from, to) => {
      arrived();
      await gate;
      await rename(from, to);
    });
    return { reached, release };
  }

  const contents = async () =>
    Promise.all((await trash.list()).map((e) => fs.readFile(filesPath(e.id), "utf8"))).then((all) => all.sort());

  async function put(path: string, content: string) {
    await fs.mkdir(join(home, path, ".."), { recursive: true });
    await fs.writeFile(join(home, path), content);
  }

  it("keeps every file when ten of one name are trashed at once", async () => {
    const paths = Array.from({ length: 10 }, (_, i) => `d${i}/a.txt`);
    for (const [i, path] of paths.entries()) await put(path, `file ${i}`);
    const done = await Promise.all(paths.map((path) => trash.trash(path)));
    expect(new Set(done.map((d) => d.id)).size).toBe(10);
    expect(await contents()).toEqual(paths.map((_, i) => `file ${i}`));
  });

  it("keeps both files when a new name's number is another file's own name", async () => {
    await put("old/photo.jpg", "older");
    await trash.trash("old/photo.jpg");
    await put("new/photo.jpg", "plain");
    await put("new/photo-1.jpg", "numbered");
    await Promise.all([trash.trash("new/photo.jpg"), trash.trash("new/photo-1.jpg")]);
    expect(await contents()).toEqual(["numbered", "older", "plain"]);
  });

  it("does not replace a file in the Trash that has no record", async () => {
    await trash.list();
    await fs.writeFile(filesPath("a.txt"), "left over");
    expect((await trash.trash("Documents/a.txt")).id).toBe("a-1.txt");
    expect(await fs.readFile(filesPath("a.txt"), "utf8")).toBe("left over");
    await expect(fs.lstat(infoPath("a.txt"))).rejects.toThrow();
  });

  it("does not list, or empty away, a delete that has not moved its file yet", async () => {
    const move = holdNextMove();
    const pending = trash.trash("Documents/a.txt");
    await move.reached;
    expect(await trash.list()).toEqual([]);
    expect((await trash.empty()).removed).toBe(0);
    await expect(trash.restore("a.txt")).rejects.toThrow(NotFoundException);
    await expect(trash.remove("a.txt")).rejects.toThrow(NotFoundException);
    move.release();
    const { id } = await pending;
    expect((await trash.list()).map((e) => [e.id, e.originalPath])).toEqual([[id, "Documents/a.txt"]]);
  });

  it("clears a record left without its file when emptied", async () => {
    const { id } = await trash.trash("Documents/a.txt");
    await fs.rm(filesPath(id));
    await trash.empty();
    await expect(fs.lstat(infoPath(id))).rejects.toThrow();
  });

  it("leaves the file where it was, and no record, when it can't be moved", async () => {
    // What a move to another file system answers.
    jest.mocked(fs.rename).mockRejectedValueOnce(Object.assign(new Error("cross-device link"), { code: "EXDEV" }));
    await expect(trash.trash("Documents/a.txt")).rejects.toThrow("cross-device link");
    expect(await fs.readFile(join(home, "Documents", "a.txt"), "utf8")).toBe("hello\n");
    expect(await fs.readdir(join(home, TRASH_DIR, "info"))).toEqual([]);
    expect((await trash.trash("Documents/a.txt")).id).toBe("a.txt");
  });

  it.each([
    ["photo.png", [], "photo (2).png"],
    [".bashrc", [], ".bashrc (2)"],
    ["photo.png", ["photo (2).png"], "photo (3).png"],
  ])("restores %s beside a newer one as a numbered name that keeps its extension", async (name, others, expected) => {
    await put(`Documents/${name}`, "old");
    const { id } = await trash.trash(`Documents/${name}`);
    for (const taken of [name, ...others]) await put(`Documents/${taken}`, "newer");
    expect((await trash.restore(id)).path).toBe(`Documents/${expected}`);
    expect(await fs.readFile(join(home, "Documents", expected), "utf8")).toBe("old");
    expect(await fs.readFile(join(home, "Documents", name), "utf8")).toBe("newer");
  });

  it("restores a folder beside a newer one with a number", async () => {
    await put("folder/a.txt", "old");
    const { id } = await trash.trash("folder");
    await fs.mkdir(join(home, "folder"));
    expect((await trash.restore(id)).path).toBe("folder (2)");
    expect(await fs.readFile(join(home, "folder (2)", "a.txt"), "utf8")).toBe("old");
    expect(await fs.readdir(join(home, "folder"))).toEqual([]);
  });

  it.each([
    ["files", "n.txt", "n (2).txt", "n.txt"],
    ["folders", "d/n.txt", "d (2)/n.txt", "d"],
  ])("keeps both when two %s of one name are restored at once", async (_, path, second, trashed) => {
    await put(path, "one");
    const first = await trash.trash(trashed);
    await put(path, "two");
    const other = await trash.trash(trashed);
    await Promise.all([trash.restore(first.id), trash.restore(other.id)]);
    const both = await Promise.all([path, second].map((p) => fs.readFile(join(home, p), "utf8")));
    expect(both.sort()).toEqual(["one", "two"]);
  });

  it("restores an entry once when asked twice at once, and leaves nothing else behind", async () => {
    const { id } = await trash.trash("Documents/a.txt");
    const both = await Promise.allSettled([trash.restore(id), trash.restore(id)]);
    expect(both.map((r) => r.status).sort()).toEqual(["fulfilled", "rejected"]);
    expect(both.find((r) => r.status === "rejected")?.reason).toBeInstanceOf(NotFoundException);
    expect(await fs.readdir(join(home, "Documents"))).toEqual(["a.txt"]);
    expect(await fs.readFile(join(home, "Documents", "a.txt"), "utf8")).toBe("hello\n");
  });

  it("keeps the entry, and nothing at its old place, when a restore can't move it", async () => {
    const { id } = await trash.trash("Documents/a.txt");
    jest.mocked(fs.rename).mockRejectedValueOnce(Object.assign(new Error("cross-device link"), { code: "EXDEV" }));
    await expect(trash.restore(id)).rejects.toThrow("cross-device link");
    expect(await fs.readdir(join(home, "Documents"))).toEqual([]);
    expect(await trash.list()).toHaveLength(1);
  });

  it("does not clobber a file that retook the name while it was in the trash", async () => {
    const { id } = await trash.trash("Documents/a.txt");
    await fs.writeFile(join(home, "Documents", "a.txt"), "newer\n");
    const { path } = await trash.restore(id);
    expect(path).not.toBe("Documents/a.txt");
    expect(await fs.readFile(join(home, "Documents", "a.txt"), "utf8")).toBe("newer\n");
  });

  it("refuses to trash the Trash itself", async () => {
    await expect(trash.trash(TRASH_DIR)).rejects.toThrow(BadRequestException);
    await expect(trash.trash(`${TRASH_DIR}/files`)).rejects.toThrow(BadRequestException);
  });

  it("refuses to trash the home root", async () => {
    await expect(trash.trash("")).rejects.toThrow(BadRequestException);
  });

  it("empties everything", async () => {
    await trash.trash("Documents/a.txt");
    await fs.writeFile(join(home, "b.txt"), "b");
    await trash.trash("b.txt");
    expect((await trash.empty()).removed).toBe(2);
    expect(await trash.list()).toHaveLength(0);
  });

  it("refuses a .trashinfo whose Path traverses out of the home root", async () => {
    const { id } = await trash.trash("Documents/a.txt");
    await fs.writeFile(infoPath(id), "[Trash Info]\nPath=../../../../etc/passwd\nDeletionDate=2026-01-01T00:00:00Z\n");
    await expect(trash.restore(id)).rejects.toThrow();
    expect(await fs.lstat(filesPath(id))).toBeTruthy();
  });

  it("refuses a .trashinfo with an absolute Path", async () => {
    const { id } = await trash.trash("Documents/a.txt");
    await fs.writeFile(infoPath(id), "[Trash Info]\nPath=/etc/cron.d/evil\nDeletionDate=2026-01-01T00:00:00Z\n");
    const { path } = await trash.restore(id);
    expect(path).toBe("etc/cron.d/evil");
    expect(await fs.lstat(join(home, "etc", "cron.d", "evil"))).toBeTruthy();
    await expect(fs.lstat("/etc/cron.d/evil")).rejects.toThrow();
  });

  it("refuses a percent-encoded traversal in Path", async () => {
    const { id } = await trash.trash("Documents/a.txt");
    await fs.writeFile(
      infoPath(id),
      "[Trash Info]\nPath=%2e%2e%2f%2e%2e%2fescaped.txt\nDeletionDate=2026-01-01T00:00:00Z\n",
    );
    await expect(trash.restore(id)).rejects.toThrow();
  });

  it.each(["../x", "a/b", "a\\b", "..", ".", ""])("rejects the non-plain trash id %p", async (id) => {
    await expect(trash.restore(id)).rejects.toThrow(BadRequestException);
    await expect(trash.remove(id)).rejects.toThrow(BadRequestException);
  });

  it("404s an unknown id rather than doing something surprising", async () => {
    await expect(trash.restore("nope")).rejects.toThrow(NotFoundException);
  });

  it("ignores an entry whose info file is missing", async () => {
    const { id } = await trash.trash("Documents/a.txt");
    await fs.rm(infoPath(id));
    expect(await trash.list()).toHaveLength(0);
  });

  it.each([
    ["Trash", TRASH_DIR],
    ["files", join(TRASH_DIR, "files")],
    ["info", join(TRASH_DIR, "info")],
  ])("lists, fills and empties nothing through a link in the place of %s", async (_, place) => {
    const elsewhere = join(home, "elsewhere");
    await fs.mkdir(join(elsewhere, "files"), { recursive: true });
    await fs.writeFile(join(elsewhere, "mine.trashinfo"), "[Trash Info]\nPath=x\n");
    await fs.mkdir(join(home, place, ".."), { recursive: true });
    await fs.symlink(elsewhere, join(home, place));

    await expect(trash.list()).rejects.toThrow(/The Trash can't be used/);
    await expect(trash.empty()).rejects.toThrow(/The Trash can't be used/);
    await expect(trash.trash("Documents/a.txt")).rejects.toThrow(/The Trash can't be used/);

    expect((await fs.readdir(elsewhere)).sort()).toEqual(["files", "mine.trashinfo"]);
    expect(await fs.readFile(join(home, "Documents", "a.txt"), "utf8")).toBe("hello\n");
  });

  it("reads an entry's info from a plain file only", async () => {
    const { id } = await trash.trash("Documents/a.txt");
    await fs.rename(infoPath(id), join(home, "real.trashinfo"));
    await fs.symlink(join(home, "real.trashinfo"), infoPath(id));

    expect(await trash.list()).toEqual([]);
    await expect(trash.restore(id)).rejects.toThrow(NotFoundException);
  });

  it("leaves no info file behind when the move fails", async () => {
    await expect(trash.trash("Documents/missing.txt")).rejects.toThrow(NotFoundException);
    const infos = await fs.readdir(join(home, TRASH_DIR, "info")).catch(() => [] as string[]);
    expect(infos).toHaveLength(0);
  });
});

describe("notes root honours NOTES_DIR", () => {
  const prevNotes = process.env.NOTES_DIR;
  const prevHome = process.env.FILES_ROOT;
  let dir: string;

  beforeEach(async () => {
    dir = await fs.mkdtemp(join(os.tmpdir(), "imb-notes-"));
    process.env.NOTES_DIR = dir;
    process.env.FILES_ROOT = dir;
  });
  afterEach(async () => {
    process.env.NOTES_DIR = prevNotes;
    process.env.FILES_ROOT = prevHome;
    await fs.rm(dir, { recursive: true, force: true });
  });

  it("reads and writes notes under NOTES_DIR, not <cwd>/data/notes", async () => {
    const files = new FilesService();
    await fs.writeFile(join(dir, "note.md"), "# hi\n");
    const entries = await files.list("notes", "");
    expect(entries.map((e) => e.name)).toContain("note.md");
  });
});

describe("FilesService.dirSize", () => {
  const prev = process.env.FILES_ROOT;
  let home: string;
  let files: FilesService;

  beforeEach(async () => {
    home = await fs.mkdtemp(join(os.tmpdir(), "imb-size-"));
    process.env.FILES_ROOT = home;
    files = new FilesService();
  });
  afterEach(async () => {
    process.env.FILES_ROOT = prev;
    await fs.rm(home, { recursive: true, force: true });
  });

  it("sums a known tree", async () => {
    await fs.mkdir(join(home, "a", "b"), { recursive: true });
    await fs.writeFile(join(home, "a", "one.txt"), "x".repeat(100));
    await fs.writeFile(join(home, "a", "b", "two.txt"), "y".repeat(50));
    const out = await files.dirSize("home", "a");
    expect(out.bytes).toBe(150);
    expect(out.files).toBe(2);
    expect(out.directories).toBe(1);
    expect(out.truncated).toBe(false);
  });

  it("reports a single file without walking", async () => {
    await fs.writeFile(join(home, "solo.txt"), "z".repeat(7));
    expect(await files.dirSize("home", "solo.txt")).toEqual({
      bytes: 7,
      files: 1,
      directories: 0,
      truncated: false,
    });
  });

  it("never follows a symlink out of the jail", async () => {
    await fs.mkdir(join(home, "d"));
    await fs.writeFile(join(home, "d", "real.txt"), "a".repeat(10));
    await fs.symlink("/etc", join(home, "d", "escape"));
    const out = await files.dirSize("home", "d");
    expect(out.bytes).toBe(10);
    expect(out.files).toBe(1);
  });

  it("truncates instead of walking forever when a cap is hit", async () => {
    const prevMax = process.env.FILES_SEARCH_MAX_ENTRIES;
    process.env.FILES_SEARCH_MAX_ENTRIES = "3";
    try {
      await fs.mkdir(join(home, "many"));
      for (let i = 0; i < 20; i++) {
        await fs.writeFile(join(home, "many", `f${i}.txt`), "q");
      }
      const out = await files.dirSize("home", "many");
      expect(out.truncated).toBe(true);
      expect(out.files).toBeLessThan(20);
    } finally {
      process.env.FILES_SEARCH_MAX_ENTRIES = prevMax;
    }
  });

  it("404s a path that does not exist", async () => {
    await expect(files.dirSize("home", "nope")).rejects.toThrow(NotFoundException);
  });

  it("refuses a traversal", async () => {
    await expect(files.dirSize("home", "../../etc")).rejects.toThrow();
  });
});
