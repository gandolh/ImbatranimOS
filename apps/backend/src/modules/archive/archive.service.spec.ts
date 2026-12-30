import { zipSync, type Zippable } from "fflate";
import { execFile } from "child_process";
import { promisify } from "util";
import * as fs from "fs/promises";
import * as os from "os";
import { join } from "path";
import { FilesService } from "../files/files.service";
import { ArchiveService } from "./archive.service";
import { filesBelow, zipFile } from "./testing";

const execFileAsync = promisify(execFile);
const tar = async (args: string[]): Promise<void> => {
  await execFileAsync("tar", args);
};

describe("ArchiveService (zip-slip jail + resource caps)", () => {
  let files: FilesService;
  let service: ArchiveService;
  let jail: string;
  let outside: string;
  const prevEnv = process.env.FILES_ROOT;

  beforeEach(async () => {
    jail = await fs.mkdtemp(join(os.tmpdir(), "imb-arch-jail-"));
    outside = await fs.mkdtemp(join(os.tmpdir(), "imb-arch-out-"));
    process.env.FILES_ROOT = jail;
    files = new FilesService();
    service = new ArchiveService(files);
  });

  afterEach(async () => {
    process.env.FILES_ROOT = prevEnv;
    await fs.rm(jail, { recursive: true, force: true });
    await fs.rm(outside, { recursive: true, force: true });
  });

  async function writeZip(rel: string, tree: Zippable): Promise<void> {
    const bytes = zipSync(tree);
    await fs.mkdir(join(jail, "archives"), { recursive: true });
    await fs.writeFile(join(jail, rel), Buffer.from(bytes));
  }

  const enc = (s: string) => new TextEncoder().encode(s);

  it("round-trips a zip: compress a tree then extract it back", async () => {
    await fs.mkdir(join(jail, "src/nested"), { recursive: true });
    await fs.writeFile(join(jail, "src/a.txt"), "alpha");
    await fs.writeFile(join(jail, "src/nested/b.txt"), "bravo");

    await service.compress("home", ["src"], "out.zip", "zip");
    expect(await fs.stat(join(jail, "out.zip"))).toBeTruthy();

    const res = await service.extract("home", "out.zip", "unpacked");
    expect(res.entries).toBe(2);
    expect(await fs.readFile(join(jail, "unpacked/src/a.txt"), "utf-8")).toBe("alpha");
    expect(await fs.readFile(join(jail, "unpacked/src/nested/b.txt"), "utf-8")).toBe("bravo");
  });

  it("round-trips a tar.gz through the real tar binary", async () => {
    await fs.mkdir(join(jail, "data"), { recursive: true });
    await fs.writeFile(join(jail, "data/x.txt"), "x-ray");
    await fs.writeFile(join(jail, "data/y.txt"), "yankee");

    await service.compress("home", ["data"], "bundle.tar.gz", "targz");
    const res = await service.extract("home", "bundle.tar.gz", "restored");
    expect(res.entries).toBeGreaterThanOrEqual(2);
    expect(await fs.readFile(join(jail, "restored/data/x.txt"), "utf-8")).toBe("x-ray");
    expect(await fs.readFile(join(jail, "restored/data/y.txt"), "utf-8")).toBe("yankee");
  });

  describe.each(["zip", "targz"] as const)("a %s made onto a link", (format) => {
    it.each([
      ["to a file", "theirs.txt"],
      ["to a folder", "src"],
      ["to a link", "l"],
      ["to nothing", "gone.zip"],
      ["to nothing, outside the home", null],
    ])("%s is refused, and the link and what is behind it stay", async (_what, inside) => {
      const target = inside ?? join(outside, "gone.zip");
      await fs.mkdir(join(jail, "src"));
      await fs.writeFile(join(jail, "src/a.txt"), "alpha");
      await fs.writeFile(join(jail, "theirs.txt"), "theirs");
      await fs.symlink("theirs.txt", join(jail, "l"));
      await fs.symlink(target, join(jail, "x.zip"));

      await expect(service.compress("home", ["src"], "x.zip", format)).rejects.toMatchObject({
        status: 400,
        message: '"x.zip" is a link. Choose another name for the archive.',
      });

      expect(await fs.readlink(join(jail, "x.zip"))).toBe(target);
      expect(await fs.readlink(join(jail, "l"))).toBe("theirs.txt");
      expect(await fs.readFile(join(jail, "theirs.txt"), "utf-8")).toBe("theirs");
      expect((await fs.readdir(jail)).sort()).toEqual(["l", "src", "theirs.txt", "x.zip"]);
      expect(await fs.readdir(join(jail, "src"))).toEqual(["a.txt"]);
      expect(await fs.readdir(outside)).toEqual([]);
    });

    it("to a file outside the home is refused as a way out, and one in a linked folder is made there", async () => {
      await fs.writeFile(join(outside, "theirs.zip"), "theirs");
      await fs.symlink(join(outside, "theirs.zip"), join(jail, "x.zip"));
      await fs.writeFile(join(jail, "a.txt"), "alpha");
      await expect(service.compress("home", ["a.txt"], "x.zip", format)).rejects.toThrow("Path traversal detected");
      expect(await fs.readFile(join(outside, "theirs.zip"), "utf-8")).toBe("theirs");

      await fs.mkdir(join(jail, "real"));
      await fs.symlink("real", join(jail, "linked"));
      await service.compress("home", ["a.txt"], "linked/x.zip", format);
      expect(await fs.readdir(join(jail, "real"))).toEqual(["x.zip"]);
      expect(await fs.readlink(join(jail, "linked"))).toBe("real");
    });
  });

  // A leading dash reads as an option, and GNU tar reads a backslash in a name as an escape.
  it("puts names tar could read as something else into a tar.gz, and gives them back", async () => {
    const names = ["-notes.txt", "--checkpoint=1", "a\\nb"];
    for (const name of names) await fs.writeFile(join(jail, name), `in ${name}`);

    await service.compress("home", names, "odd.tar.gz", "targz");
    await service.extract("home", "odd.tar.gz", "restored");

    expect((await fs.readdir(join(jail, "restored"))).sort()).toEqual([...names].sort());
    for (const name of names) expect(await fs.readFile(join(jail, "restored", name), "utf-8")).toBe(`in ${name}`);
  });

  it.each(["zip", "targz"] as const)("a %s keeps a backslash and a drive letter in a name", async (format) => {
    const names = ["C:/in.txt", "C:x.txt", "..\\up.txt", "\\notes.md", "a\\b.txt", "docs/plan.txt", "way\\in/c.txt"];
    for (const name of names) {
      await fs.mkdir(join(jail, "src", name, ".."), { recursive: true });
      await fs.writeFile(join(jail, "src", name), `in ${name}`);
    }

    await service.compress("home", ["src"], "packed", format);
    await fs.rename(join(jail, "packed"), join(jail, format === "zip" ? "packed.zip" : "packed.tgz"));
    await service.extract("home", format === "zip" ? "packed.zip" : "packed.tgz", "restored");

    expect(await filesBelow(join(jail, "restored"))).toEqual(names.map((name) => `src/${name}`).sort());
    for (const name of names) {
      expect(await fs.readFile(join(jail, "restored/src", name), "utf-8")).toBe(`in ${name}`);
    }
  });

  it("derives a sibling dest folder when none is given", async () => {
    await writeZip("archives/pack.zip", { "hello.txt": enc("hi") });
    const res = await service.extract("home", "archives/pack.zip");
    expect(res.dest).toBe("archives/pack");
    expect(await fs.readFile(join(jail, "archives/pack/hello.txt"), "utf-8")).toBe("hi");
  });

  it("rejects a zip-slip entry (../../escape)", async () => {
    await writeZip("archives/evil.zip", {
      "../../escape.txt": enc("pwned"),
    });
    await expect(service.extract("home", "archives/evil.zip", "dest")).rejects.toThrow(/escape|traversal/i);
    await expect(fs.stat(join(jail, "../escape.txt"))).rejects.toBeTruthy();
    await expect(fs.stat(join(outside, "escape.txt"))).rejects.toBeTruthy();
  });

  it("rejects an absolute-path entry", async () => {
    await writeZip("archives/abs.zip", {
      "/etc/cron.d/pwn": enc("* * * * * root sh"),
    });
    await expect(service.extract("home", "archives/abs.zip", "dest")).rejects.toThrow(/absolute|escape|traversal/i);
  });

  it("rejects a mid-path ../ climb (a/b/../../../etc)", async () => {
    await writeZip("archives/mid.zip", {
      "a/b/../../../../etc/x": enc("nope"),
    });
    await expect(service.extract("home", "archives/mid.zip", "dest")).rejects.toThrow(/escape|traversal/i);
  });

  it("rejects a tar symlink entry that escapes the destination", async () => {
    await fs.writeFile(join(outside, "secret.txt"), "top secret");
    const staging = await fs.mkdtemp(join(os.tmpdir(), "imb-arch-stg-"));
    await fs.symlink(join(outside, "secret.txt"), join(staging, "link"));
    await tar(["-czf", join(jail, "archives-link.tar.gz"), "-C", staging, "link"]);
    await fs.rm(staging, { recursive: true, force: true });

    await expect(service.extract("home", "archives-link.tar.gz", "dest")).rejects.toThrow(/symlink/i);
    await expect(fs.stat(join(jail, "dest/link"))).rejects.toBeTruthy();
  });

  it("rejects a tar symlink-then-write escape (l -> /outside, l/evil)", async () => {
    const staging = await fs.mkdtemp(join(os.tmpdir(), "imb-arch-stg2-"));
    await fs.symlink(outside, join(staging, "l"));
    await tar(["-czf", join(jail, "archives-linkdir.tar.gz"), "-C", staging, "l"]);
    await fs.rm(staging, { recursive: true, force: true });

    await expect(service.extract("home", "archives-linkdir.tar.gz", "dest")).rejects.toThrow(/symlink/i);
    await expect(fs.stat(join(outside, "evil"))).rejects.toBeTruthy();
  });

  it("trips the entry-count cap", async () => {
    const prev = process.env.ARCHIVE_MAX_ENTRIES;
    process.env.ARCHIVE_MAX_ENTRIES = "5";
    try {
      const tree: Zippable = {};
      for (let i = 0; i < 20; i++) tree[`f${i}.txt`] = enc("x");
      await writeZip("archives/many.zip", tree);
      await expect(service.extract("home", "archives/many.zip", "dest")).rejects.toThrow(/too many entries/i);
    } finally {
      process.env.ARCHIVE_MAX_ENTRIES = prev;
    }
  });

  it("trips the total-size cap (zip-bomb guard)", async () => {
    const prev = process.env.ARCHIVE_MAX_TOTAL_BYTES;
    process.env.ARCHIVE_MAX_TOTAL_BYTES = "1024";
    try {
      const big = new Uint8Array(1024 * 1024);
      await writeZip("archives/bomb.zip", { "big.bin": big });
      await expect(service.extract("home", "archives/bomb.zip", "dest")).rejects.toThrow(/size cap/i);
      await expect(fs.stat(join(jail, "dest/big.bin"))).rejects.toBeTruthy();
    } finally {
      process.env.ARCHIVE_MAX_TOTAL_BYTES = prev;
    }
  });

  it("trips the compression-ratio cap (forged/amplified declared size)", async () => {
    const prev = process.env.ARCHIVE_MAX_RATIO;
    process.env.ARCHIVE_MAX_RATIO = "1";
    try {
      const compressible = enc("A".repeat(100_000));
      await writeZip("archives/amp.zip", { "a.txt": compressible });
      await expect(service.extract("home", "archives/amp.zip", "dest")).rejects.toThrow(/size cap/i);
      await expect(fs.stat(join(jail, "dest/a.txt"))).rejects.toBeTruthy();
    } finally {
      process.env.ARCHIVE_MAX_RATIO = prev;
    }
  });

  it("rejects an unsupported archive format", async () => {
    await fs.writeFile(join(jail, "file.rar"), "not really a rar");
    await expect(service.extract("home", "file.rar", "dest")).rejects.toThrow(/unsupported/i);
  });

  it("compress refuses a source outside the jail", async () => {
    await expect(service.compress("home", ["../../etc/passwd"], "out.zip", "zip")).rejects.toThrow(/traversal/i);
  });
});

describe("Extract — the names in a zip", () => {
  /** The home lies two folders deep, so that a file beside it or above it is seen too. */
  let top: string;
  let service: ArchiveService;
  const prevRoot = process.env.FILES_ROOT;
  const HOME = "above/home";
  const DEST = `${HOME}/in/dest`;

  /** DOS, NTFS by the format's note, NTFS by Info-ZIP, VFAT. */
  const WINDOWS = [0, 10, 11, 14];
  /** Unix, OS/2's HPFS, the old Mac, today's Mac, one that stands for nothing. */
  const ELSEWHERE = [3, 6, 7, 19, 255];

  beforeEach(async () => {
    top = await fs.mkdtemp(join(os.tmpdir(), "imb-zip-names-"));
    await fs.mkdir(join(top, HOME), { recursive: true });
    process.env.FILES_ROOT = join(top, HOME);
    service = new ArchiveService(new FilesService());
  });

  afterEach(async () => {
    process.env.FILES_ROOT = prevRoot;
    await fs.rm(top, { recursive: true, force: true });
  });

  /** Unpacks a zip made on `madeOn`, and says what lies in the whole temporary folder then, but for the zip. */
  const unpack = async (madeOn: number, files: [string, string][], only?: string[]): Promise<string[]> => {
    await fs.writeFile(join(top, HOME, "made.zip"), zipFile(madeOn, files));
    await service.extract("home", "made.zip", "in/dest", only);
    return landed();
  };
  const landed = async (): Promise<string[]> => (await filesBelow(top)).filter((path) => path !== `${HOME}/made.zip`);
  const list = async (): Promise<{ shown: [string, boolean][]; refused: string[] }> => {
    const { entries, refused } = await service.list("home", "made.zip");
    return { shown: entries.map((e) => [e.name, e.directory]), refused: refused.map((r) => r.name) };
  };

  it.each(WINDOWS)("made on Windows (%i): the backslashes between its folders make the folders", async (madeOn) => {
    const files: [string, string][] = [
      ["docs\\plan.txt", "the plan"],
      ["docs\\old\\notes.txt", "the notes"],
      ["top.txt", "at the top"],
    ];

    expect(await unpack(madeOn, files)).toEqual([
      `${DEST}/docs/old/notes.txt`,
      `${DEST}/docs/plan.txt`,
      `${DEST}/top.txt`,
    ]);
    expect(await fs.readFile(join(top, DEST, "docs/plan.txt"), "utf-8")).toBe("the plan");
  });

  it.each(WINDOWS)("made on Windows (%i): the list has the folders too, and an empty one is made", async (madeOn) => {
    const files: [string, string][] = [
      ["docs\\plan.txt", "the plan"],
      ["docs\\empty\\", ""],
      ["docs\\old\\notes.txt", "the notes"],
      ["top.txt", "at the top"],
    ];

    expect(await unpack(madeOn, files)).toContain(`${DEST}/docs/empty/`);
    expect(await list()).toEqual({
      shown: [
        ["docs/plan.txt", false],
        ["docs/empty/", true],
        ["docs/old/notes.txt", false],
        ["top.txt", false],
      ],
      refused: [],
    });
  });

  it("takes one file out of such a zip by the name the list has for it", async () => {
    const files: [string, string][] = [
      ["docs\\plan.txt", "the plan"],
      ["docs\\old\\notes.txt", "the notes"],
    ];

    expect(await unpack(0, files, ["docs/old/notes.txt"])).toEqual([`${DEST}/docs/old/notes.txt`]);
    expect(await fs.readFile(join(top, DEST, "docs/old/notes.txt"), "utf-8")).toBe("the notes");
  });

  it.each(ELSEWHERE)("made elsewhere (%i): a backslash and a drive letter are letters of the name", async (madeOn) => {
    const names = [
      "..\\x",
      "a\\..\\..\\x",
      "\\x",
      "C:\\x",
      "\\\\server\\share\\x",
      "C:x",
      "\\",
      "docs\\plan.txt",
      "docs\\",
    ];

    const files = await unpack(
      madeOn,
      names.map((name) => [name, `in ${name}`]),
    );

    expect(files).toEqual(names.map((name) => `${DEST}/${name}`).sort());
    for (const name of names) expect(await fs.readFile(join(top, DEST, name), "utf-8")).toBe(`in ${name}`);
    expect(await list()).toEqual({ shown: names.map((name) => [name, false]), refused: [] });
  });

  it("made on Windows with a / in a name: that one keeps its backslashes, and stays inside", async () => {
    const names = ["docs/a\\b.txt", "a/..\\..\\x", "\\a/b", "..\\a/b", "a\\../b"];

    const files = await unpack(
      0,
      names.map((name) => [name, "x"]),
    );

    expect(files).toEqual(names.map((name) => `${DEST}/${name}`).sort());
    expect((await list()).shown).toEqual(names.map((name) => [name, false]));
  });

  it.each([...WINDOWS, ...ELSEWHERE])(
    "made on %i with an entry called /: that is the folder itself",
    async (madeOn) => {
      const files: [string, string][] = [
        ["/", ""],
        ["good.txt", "x"],
      ];

      expect(await unpack(madeOn, files)).toEqual([`${DEST}/good.txt`]);
    },
  );

  /** What comes of a zip with a good file and `name` in it. */
  const tryWith = async (madeOn: number, name: string) => {
    const files: [string, string][] = [
      ["good.txt", "x"],
      [name, "x"],
    ];
    const said = await unpack(madeOn, files).then(() => "unpacked", String);
    const { shown, refused } = await list();
    return { said, landed: await landed(), shown, refused: refused.length };
  };
  const REFUSED = {
    said: expect.stringMatching(
      /: Refusing (absolute archive entry|archive entry that escapes the destination): /,
    ) as string,
    landed: [],
    shown: [["good.txt", false]],
    refused: 1,
  };

  it.each([
    "..\\x",
    "a\\..\\..\\x",
    "a\\..",
    "..\\",
    "\\x",
    "\\",
    "\\\\server\\share\\x",
    "C:\\x",
    "c:\\x",
    "C:x",
    "C:",
    "C:/x",
  ])("made on Windows, a zip with %s is refused whole", async (name) => {
    for (const madeOn of WINDOWS) expect(await tryWith(madeOn, name)).toEqual(REFUSED);
  });

  it("a refused zip leaves a folder that was there, and the ones it made go", async () => {
    await fs.mkdir(join(top, HOME, "in"));
    const refused: [string, string][] = [["../x", "x"]];

    await expect(unpack(3, refused)).rejects.toThrow(/^Refusing/);
    expect(await landed()).toEqual([`${HOME}/in/`]);

    await fs.mkdir(join(top, DEST));
    await expect(unpack(3, refused)).rejects.toThrow(/^Refusing/);
    expect(await landed()).toEqual([`${DEST}/`]);
  });

  it.each(["../x", "a/../../x", "a/..", "..", "/x", "//server/share/x", "a\\/../../x", "/..\\x"])(
    "wherever it was made, a zip with %s is refused whole",
    async (name) => {
      for (const madeOn of [...WINDOWS, ...ELSEWHERE]) expect(await tryWith(madeOn, name)).toEqual(REFUSED);
    },
  );
});

describe.each(["plain.txt", "plain.txt/a"])("a destination in %s, below a plain file", (folder) => {
  let jail: string;
  let service: ArchiveService;
  const prevEnv = process.env.FILES_ROOT;

  beforeEach(async () => {
    jail = await fs.mkdtemp(join(os.tmpdir(), "imb-arch-below-"));
    process.env.FILES_ROOT = jail;
    service = new ArchiveService(new FilesService());
    await fs.writeFile(join(jail, "plain.txt"), "as it was");
    await fs.writeFile(join(jail, "a.txt"), "alpha");
    await service.compress("home", ["a.txt"], "ok.zip", "zip");
    await service.compress("home", ["a.txt"], "ok.tar.gz", "targz");
  });

  afterEach(async () => {
    process.env.FILES_ROOT = prevEnv;
    await fs.rm(jail, { recursive: true, force: true });
  });

  it.each<[string, () => Promise<unknown>]>([
    ["a zip made there", () => service.compress("home", ["a.txt"], `${folder}/x.zip`, "zip")],
    ["a tar.gz made there", () => service.compress("home", ["a.txt"], `${folder}/x.tar.gz`, "targz")],
    ["a zip extracted there", () => service.extract("home", "ok.zip", `${folder}/x`)],
    ["a tar.gz extracted there", () => service.extract("home", "ok.tar.gz", `${folder}/x`)],
  ])("%s is refused and changes nothing", async (_what, act) => {
    const before = (await fs.readdir(jail, { recursive: true })).sort();
    await expect(act()).rejects.toMatchObject({ status: 400, message: "Not a folder" });
    expect((await fs.readdir(jail, { recursive: true })).sort()).toEqual(before);
    expect(await fs.readFile(join(jail, "plain.txt"), "utf8")).toBe("as it was");
  });
});
