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

  /** What lies in the home after unpacking `name` three folders down, but for the archive and the program. */
  const landed = async (name: string): Promise<string[]> => {
    await fs.writeFile(join(home, "made.tar.gz"), tarball([file(name, "x")]));
    await service.extract("home", "made.tar.gz", "some/where/out");
    return (await filesBelow(home)).filter((path) => path !== "made.tar.gz" && path !== "bin/tar");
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
      expect(await filesBelow(join(home, "some"))).toEqual(["where/out/"]);
    }
  });

  it.each(["..", "./..", "a\\/.."])("refuses %s", async (name) => {
    await expect(landed(name)).rejects.toThrow(/^Refusing archive entry that escapes/);
    expect(await filesBelow(join(home, "some"))).toEqual(["where/out/"]);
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

  it("refuses a name too long for any file, before it looks into it", async () => {
    // busybox takes no such archive itself.
    const why = program === "busybox tar" ? /bad archive/ : /too long for any file/;
    await expect(extract([file(`./a${"/".repeat(50_000)}b`, "x")])).rejects.toThrow(why);
  });
});

it("counts every file and folder once, with the folders tar makes by itself", () => {
  const entry = (name: string, kind: TarEntry["kind"] = "file"): TarEntry => ({ name, kind, size: 0, target: "" });
  const entries = [entry("./", "folder"), entry("./a/", "folder"), entry("./a/b/c"), entry("a/b/d"), entry("a/b/d")];

  expect(refuseUnsafeEntries(entries, 4)).toBe(4);
  expect(() => refuseUnsafeEntries(entries, 3)).toThrow(/too many entries \(max 3\)/);
});
