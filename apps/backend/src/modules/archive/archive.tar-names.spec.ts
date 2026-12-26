import { execFile } from "child_process";
import { existsSync } from "fs";
import * as fs from "fs/promises";
import * as os from "os";
import { join } from "path";
import { promisify } from "util";
import { FilesService } from "../files/files.service";
import { ArchiveService } from "./archive.service";
import { refuseUnsafeEntries, type TarEntry } from "./tar-listing";
import { filesBelow, type PackedEntry, tarball } from "./testing";

const execFileAsync = promisify(execFile);

/** The image has busybox's `tar`, a developer's machine GNU's: they write and list the same names differently. */
const BUSYBOX = "/bin/busybox";
const PROGRAMS = ["the first tar in PATH", ...(existsSync(BUSYBOX) ? ["busybox tar"] : [])];

describe.each(PROGRAMS)("Extract — the names in a tar archive, with %s", (program) => {
  let home: string;
  let outside: string;
  let service: ArchiveService;
  const prevRoot = process.env.FILES_ROOT;
  const prevPath = process.env.PATH;

  beforeEach(async () => {
    home = await fs.mkdtemp(join(os.tmpdir(), "imb-names-home-"));
    outside = await fs.mkdtemp(join(os.tmpdir(), "imb-names-out-"));
    process.env.FILES_ROOT = home;
    if (program === "busybox tar") {
      await fs.mkdir(join(home, "bin"));
      await fs.symlink(BUSYBOX, join(home, "bin", "tar"));
      process.env.PATH = `${join(home, "bin")}:${prevPath}`;
    }
    service = new ArchiveService(new FilesService());
  });

  afterEach(async () => {
    process.env.FILES_ROOT = prevRoot;
    process.env.PATH = prevPath;
    await fs.rm(home, { recursive: true, force: true });
    await fs.rm(outside, { recursive: true, force: true });
  });

  const extract = async (entries: PackedEntry[]): Promise<void> => {
    await fs.writeFile(join(home, "made.tar.gz"), tarball(entries));
    await service.extract("home", "made.tar.gz", "out");
  };
  /** Pack with the program itself, as people do. */
  const packAndExtract = async (...args: string[]): Promise<void> => {
    await execFileAsync("tar", ["-czf", join(home, "packed.tar.gz"), "-C", join(home, "from"), ...args], {
      env: { ...process.env },
    });
    await service.extract("home", "packed.tar.gz", "out");
  };
  const file = (name: string, text: string): PackedEntry => ({ name, type: "file", content: Buffer.from(text) });
  const folder = (name: string): PackedEntry => ({ name, type: "folder" });
  const link = (name: string, target: string): PackedEntry => ({ name, type: "link", target });

  it("takes a folder packed twice, with a link in it", async () => {
    await fs.mkdir(join(home, "from", "album"), { recursive: true });
    await fs.writeFile(join(home, "from", "album", "one.txt"), "1");
    await fs.symlink("one.txt", join(home, "from", "album", "first"));

    await packAndExtract("album", "album");

    expect(await fs.readlink(join(home, "out", "album", "first"))).toBe("one.txt");
    expect(await fs.readFile(join(home, "out", "album", "one.txt"), "utf8")).toBe("1");
  });

  it("takes a file that comes twice, and keeps the last one", async () => {
    await extract([file("./notes.txt", "old"), file("./notes.txt", "new")]);

    expect(await fs.readFile(join(home, "out", "notes.txt"), "utf8")).toBe("new");
  });

  it("takes the names people have, whatever is in them", async () => {
    const names = [
      "a -> b",
      "line\nbreak",
      " spaces ",
      "back\\slash",
      "Icon\r",
      "2 0 2026-01-01 00:00:00 x",
      "ñandú ♥",
    ];
    await fs.mkdir(join(home, "from"));
    for (const name of names) await fs.writeFile(join(home, "from", name), name);
    await fs.symlink("a -> b", join(home, "from", "one -> two\nthree"));

    await packAndExtract("./");

    for (const name of names) expect(await fs.readFile(join(home, "out", name), "utf8")).toBe(name);
    expect(await fs.readlink(join(home, "out", "one -> two\nthree"))).toBe("a -> b");
  });

  /** What lies in the home, but for the archive and the program. */
  const lying = async (): Promise<string[]> =>
    (await filesBelow(home)).filter((path) => path !== "made.tar.gz" && path !== "bin/tar");
  /** What lies there after unpacking `name` three folders down. */
  const landed = async (name: string): Promise<string[]> => {
    await fs.writeFile(join(home, "made.tar.gz"), tarball([file(name, "x")]));
    await service.extract("home", "made.tar.gz", "some/where/out");
    return lying();
  };

  it.each([
    "..\\x",
    "a\\..\\..\\x",
    "a/..\\..\\x",
    "..\\a/x",
    "\\x",
    "\\",
    "\\\\server\\share\\x",
    "C:\\x",
    "C:x",
    "C:/x",
  ])("takes %s as the letters it has, inside the folder", async (name) => {
    expect(await landed(name)).toEqual([`some/where/out/${name}`]);
  });

  it.each(["../x", "a/../../x", "a\\/../../x", "/x", "//x"])("lets nothing out with %s", async (name) => {
    if (program === "busybox tar") {
      // busybox takes everything up to the last `../` off itself, and a leading slash, so the file lands inside.
      expect(await landed(name)).toEqual(["some/where/out/x"]);
    } else {
      await expect(landed(name)).rejects.toThrow(/^Refusing (absolute archive entry|archive entry that escapes)/);
      expect(await lying()).toEqual([]);
    }
  });

  it.each(["..", "./..", "a\\/.."])("refuses %s", async (name) => {
    await expect(landed(name)).rejects.toThrow(/^Refusing archive entry that escapes/);
    expect(await lying()).toEqual([]);
  });

  describe("a refused or damaged archive", () => {
    const climbs = tarball([file("good.txt", "x"), file("..", "x")]);
    const whole = tarball([file("good.txt", "x".repeat(9000))]);
    const REFUSED: [what: string, archive: Buffer][] = [
      ["with a name that climbs out", climbs],
      ["cut off in the middle", whole.subarray(0, whole.length - 20)],
      ["of random bytes", Buffer.from("no archive, whatever its name says")],
      ["that tar can't unpack whole", tarball([file("a", "a file"), file("a/b", "in it")])],
    ];

    it.each(REFUSED)("%s leaves no folder it made, and takes the same name again", async (_, archive) => {
      await fs.mkdir(join(home, "mine"));
      await fs.writeFile(join(home, "made.tar.gz"), archive);

      for (const dest of ["mine/some/where/out", undefined, undefined]) {
        await expect(service.extract("home", "made.tar.gz", dest)).rejects.toThrow();
        expect(await lying()).toEqual(["mine/"]);
      }
    });

    it.each(REFUSED)("%s leaves a folder that was there, empty or not", async (_, archive) => {
      await fs.mkdir(join(home, "mine", "empty"), { recursive: true });
      await fs.mkdir(join(home, "mine", "full"));
      await fs.writeFile(join(home, "mine", "full", "notes.txt"), "my own words");
      await fs.writeFile(join(home, "made.tar.gz"), archive);

      for (const dest of ["mine/empty", "mine/full"]) {
        await expect(service.extract("home", "made.tar.gz", dest)).rejects.toThrow();
      }
      expect(await lying()).toEqual(["mine/empty/", "mine/full/notes.txt"]);
      expect(await fs.readFile(join(home, "mine", "full", "notes.txt"), "utf8")).toBe("my own words");
    });

    it("leaves what someone puts into the new folder meanwhile, and that folder", async () => {
      const real = program === "busybox tar" ? `${BUSYBOX} tar` : (await execFileAsync("which", ["tar"])).stdout.trim();
      await fs.mkdir(join(home, "bin"), { recursive: true });
      await fs.rm(join(home, "bin", "tar"), { force: true });
      const meanwhile = `echo "my own words" > '${join(home, "new", "notes.txt")}'`;
      await fs.writeFile(join(home, "bin", "tar"), `#!/bin/sh\n${meanwhile}\nexec ${real} "$@"\n`, { mode: 0o755 });
      process.env.PATH = `${join(home, "bin")}:${prevPath}`;
      await fs.writeFile(join(home, "made.tar.gz"), climbs);

      await expect(service.extract("home", "made.tar.gz", "new/out")).rejects.toThrow(/^Refusing/);

      expect(await lying()).toEqual(["new/notes.txt"]);
      expect(await fs.readFile(join(home, "new", "notes.txt"), "utf8")).toBe("my own words\n");
    });
  });

  it("takes a name spelled with empty and dot parts", async () => {
    await extract([folder("./a/"), file("a//b", "1"), file("././c", "2"), file("a/./d", "3"), link(".//a//e", "b")]);

    for (const [name, text] of [
      ["a/b", "1"],
      ["c", "2"],
      ["a/d", "3"],
      ["a/e", "1"],
    ]) {
      expect(await fs.readFile(join(home, "out", name), "utf8")).toBe(text);
    }
  });

  it("refuses a link that takes another entry's place, or whose place is taken", async () => {
    const twice: PackedEntry[][] = [
      [folder("./way/"), link("./way", "gone")],
      [link("./way", "gone"), folder("./way/")],
      [link("./way", "gone"), file("way", "x")],
      [link("./way", "gone"), file(".//way", "x")],
      [link("./in/way", "gone"), file("in//.//way", "x")],
      [link("./way", "one"), link("./way", "two")],
      [file("./one", "x"), link("./way", "one"), { name: "./way", type: "second name", target: "./one" }],
    ];

    for (const entries of twice) await expect(extract(entries)).rejects.toThrow(/way both as a link and as/);
  });

  it("refuses an entry below a link, and below a second name for one", async () => {
    const second: PackedEntry = { name: "./again", type: "second name", target: "./way" };

    await expect(extract([folder("./in/"), link("./way", "in"), file("./way/x", "x")])).rejects.toThrow(
      /inside a link: way\/x/,
    );
    await expect(extract([link("./way", outside), second, file("./again/x", "x")])).rejects.toThrow(
      /inside a link: again\/x/,
    );
    await expect(extract([file("./way/x", "x"), link("./way", "in")])).rejects.toThrow(/inside a link: way\/x/);
    // GNU tar takes the slash off such a target itself, so it does mean the file inside.
    if (program === "busybox tar") {
      const away: PackedEntry = { ...second, target: "/in/x" };
      await expect(extract([file("./in/x", "x"), away, file("./again/x", "x")])).rejects.toThrow(
        /inside a link: again\/x/,
      );
    }
    await expect(extract([link("./way\nout", outside), file("./way\nout/x", "x")])).rejects.toThrow(/inside a link/);
    await expect(extract([link("./way", outside), file(".//way//x", "x")])).rejects.toThrow(/inside a link: way\/x/);
    expect(await fs.readdir(outside)).toEqual([]);
  });

  it.each([2n ** 40n, 2n ** 62n])("takes a file whose time is far off: %s", async (time) => {
    await extract([{ ...file("./old.txt", "x"), time }]);

    expect(await fs.readFile(join(home, "out", "old.txt"), "utf8")).toBe("x");
  });

  describe("a choice from an archive", () => {
    const mine = "my own words, newer than the archive's";

    /** Unpack what is `chosen` over a folder with a photo.txt of its own, by the names the list has. What is there then. */
    const choose = async (entries: PackedEntry[], chosen: PackedEntry[]): Promise<string[]> => {
      await fs.writeFile(join(home, "made.tar.gz"), tarball(entries));
      await fs.mkdir(join(home, "out"), { recursive: true });
      await fs.writeFile(join(home, "out", "photo.txt"), mine);
      const listed = (await service.list("home", "made.tar.gz")).entries.map((entry) => entry.name);
      expect(listed).toHaveLength(entries.length);
      const names = chosen.map((entry) => listed[entries.indexOf(entry)] ?? "");
      try {
        await service.extract("home", "made.tar.gz", "out", names);
      } finally {
        expect((await fs.readdir(home)).filter((name) => name.startsWith(".archive-tmp-"))).toEqual([]);
        expect(await fs.readFile(join(home, "out", "photo.txt"), "utf8")).toBe(mine);
      }
      return (await filesBelow(join(home, "out"))).filter((path) => path !== "photo.txt");
    };
    const words = async (name: string): Promise<string> => fs.readFile(join(home, "out", name), "utf8");

    it.each([
      ["a\\b.txt", ["ab.txt", "a\b.txt"]],
      ["n[1].txt", ["n1.txt"]],
      ["p*.txt", ["photo.txt", "plain.txt"]],
      ["q?.txt", ["qa.txt"]],
      ["in/p*.txt", ["in/photo.txt", "photo.txt"]],
    ])("brings %s alone", async (name, others) => {
      const wanted = file(`./${name}`, "the chosen one");
      const entries = [folder("./"), ...others.map((other) => file(`./${other}`, "another")), wanted];

      expect(await choose(entries, [wanted])).toEqual([name]);
      expect(await words(name)).toBe("the chosen one");
    });

    it("brings what is below a folder with brackets, and nothing of the folder a pattern would mean", async () => {
      const wanted = [folder("d[1]/"), file("d[1]/one.txt", "1"), file("d[1]/two.txt", "2")];
      const entries = [folder("d1/"), file("d1/one.txt", "another"), ...wanted];

      expect(await choose(entries, wanted)).toEqual(["d[1]/one.txt", "d[1]/two.txt"]);
      await fs.rm(join(home, "out"), { recursive: true });
      expect(await choose(entries, [wanted[0]])).toEqual(["d[1]/one.txt", "d[1]/two.txt"]);
      expect(await words("d[1]/two.txt")).toBe("2");
    });

    it("isn't refused for a link that nobody chose, nor for a second name of the file", async () => {
      const wanted = file("n[1].txt", "the chosen one");
      const second: PackedEntry = { name: "again.txt", type: "second name", target: "n[1].txt" };

      expect(await choose([wanted, second, link("away", outside)], [wanted])).toEqual(["n[1].txt"]);
    });

    it("is refused for a chosen link that leads out, and leaves nothing", async () => {
      const wanted = link("n[1].txt", outside);

      await expect(choose([wanted, file("n1.txt", "another")], [wanted])).rejects.toThrow(/^Refusing symlink entry/);
      expect(await filesBelow(join(home, "out"))).toEqual(["photo.txt"]);
    });

    it("leaves nothing when tar can't unpack all of it", async () => {
      const wanted = file("n[1].txt", "the chosen one");

      await expect(choose([wanted, file("a", "a file"), file("a/b", "in it")], [wanted])).rejects.toThrow(/tar/);
      expect(await filesBelow(join(home, "out"))).toEqual(["photo.txt"]);
    });

    it("finds a name with a line break where the list has it whole, and says so where it hasn't", async () => {
      await fs.writeFile(join(home, "made.tar.gz"), tarball([file("n[1]\nmore é.txt", "x"), file("n1", "another")]));
      const listed = (await service.list("home", "made.tar.gz")).entries;
      const chosen = service.extract("home", "made.tar.gz", "out", [listed[0]?.name ?? ""]);

      // busybox writes the line break as it is, so there the name is in the list as two.
      if (listed.length === 3) {
        await expect(chosen).rejects.toThrow("That archive does not contain an entry named n[1]");
      } else {
        await chosen;
        expect(await filesBelow(join(home, "out"))).toEqual(["n[1]\nmore é.txt"]);
      }
      expect((await fs.readdir(home)).filter((name) => name.startsWith(".archive-tmp-"))).toEqual([]);
    });

    it("asks tar for ordinary names alone, and unpacks no archive over the cap for the others", async () => {
      const real = program === "busybox tar" ? `${BUSYBOX} tar` : (await execFileAsync("which", ["tar"])).stdout.trim();
      const calls = join(home, "calls.txt");
      await fs.mkdir(join(home, "watched"));
      await fs.writeFile(join(home, "watched", "tar"), `#!/bin/sh\necho "$*" >> '${calls}'\nexec ${real} "$@"\n`, {
        mode: 0o755,
      });
      process.env.PATH = `${join(home, "watched")}:${process.env.PATH}`;
      process.env.ARCHIVE_MAX_TOTAL_BYTES = "1000";
      const unpackings = async (): Promise<string[]> =>
        (await fs.readFile(calls, "utf8")).split("\n").filter((call) => call.startsWith("-xz"));
      const [plain, odd] = [file("small.txt", "small"), file("n[1].txt", "the chosen one")];
      const entries = [file("large.bin", "x".repeat(999)), plain, odd];
      try {
        expect(await choose(entries, [plain])).toEqual(["small.txt"]);
        expect(await unpackings()).toEqual([expect.stringMatching(/ -- small\.txt$/)]);

        await expect(choose(entries, [odd])).rejects.toThrow("Archive uncompresses past the size cap (max 1000 bytes)");
        expect(await unpackings()).toHaveLength(1);
        expect(await filesBelow(join(home, "out"))).toEqual(["photo.txt", "small.txt"]);
      } finally {
        delete process.env.ARCHIVE_MAX_TOTAL_BYTES;
      }
    });
  });

  it("refuses a name too long for any file, before it looks into it", async () => {
    // busybox takes no such archive itself.
    const why = program === "busybox tar" ? /^The tar\.gz file is damaged or not tar\.gz$/ : /too long for any file/;
    await expect(extract([file(`./a${"/".repeat(50_000)}b`, "x")])).rejects.toThrow(why);
  });
});

it("counts every file and folder once, with the folders tar makes by itself", () => {
  const entry = (name: string, kind: TarEntry["kind"] = "file"): TarEntry => ({
    name,
    kind,
    mode: 0o755,
    size: 0,
    target: "",
  });
  const entries = [entry("./", "folder"), entry("./a/", "folder"), entry("./a/b/c"), entry("a/b/d"), entry("a/b/d")];

  expect(refuseUnsafeEntries(entries, 4)).toBe(4);
  expect(() => refuseUnsafeEntries(entries, 3)).toThrow(/too many entries \(max 3\)/);
});
