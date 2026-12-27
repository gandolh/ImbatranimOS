import { execFile } from "child_process";
import { existsSync } from "fs";
import * as fs from "fs/promises";
import * as os from "os";
import { join } from "path";
import { promisify } from "util";
import { FilesService } from "../files/files.service";
import { ArchiveService } from "./archive.service";
import { entryPath, readTarListing } from "./tar-listing";
import { type PackedEntry, tarball } from "./testing";

const execFileAsync = promisify(execFile);

const BUSYBOX = "/bin/busybox";
const PROGRAMS = ["the first tar in PATH", ...(existsSync(BUSYBOX) ? ["busybox tar"] : [])];

const LIMITS = { timeout: 60_000, maxBytes: 128 * 1024 * 1024, maxEntries: 10_000 };
const file = (name: string): PackedEntry => ({ name, type: "file" });

describe.each(PROGRAMS)("the list of what an archive holds, with %s", (program) => {
  let home: string;
  let work: string;
  let archive: string;
  let isGnu: boolean;
  const prevRoot = process.env.FILES_ROOT;
  const prevPath = process.env.PATH;
  const prevLocale = process.env.LC_ALL;

  beforeEach(async () => {
    home = await fs.mkdtemp(join(os.tmpdir(), "imb-listing-home-"));
    work = await fs.mkdtemp(join(os.tmpdir(), "imb-listing-work-"));
    archive = join(home, "made.tar.gz");
    process.env.FILES_ROOT = home;
    process.env.LC_ALL = "C";
    await fs.mkdir(join(work, "bin"));
    if (program === "busybox tar") {
      await fs.symlink(BUSYBOX, join(work, "bin", "tar"));
      process.env.PATH = `${join(work, "bin")}:${prevPath}`;
    }
    isGnu = (await execFileAsync("tar", ["--version"], { env: { ...process.env } })).stdout.includes("GNU tar");
  });

  afterEach(async () => {
    process.env.FILES_ROOT = prevRoot;
    process.env.PATH = prevPath;
    if (prevLocale === undefined) delete process.env.LC_ALL;
    else process.env.LC_ALL = prevLocale;
    for (const dir of [home, work]) await fs.rm(dir, { recursive: true, force: true });
  });

  /** From here on `tar` is this script. It says which process it is, and never ends by itself. */
  const tarIs = async (script: string): Promise<void> => {
    await fs.rm(join(work, "bin", "tar"), { force: true });
    await fs.writeFile(join(work, "bin", "tar"), `#!/bin/sh\necho $$ > "${join(work, "pid")}"\n${script}\n`, {
      mode: 0o755,
    });
    process.env.PATH = `${join(work, "bin")}:${prevPath}`;
  };
  const stillRuns = async (): Promise<boolean> =>
    existsSync(`/proc/${(await fs.readFile(join(work, "pid"), "utf8")).trim()}`);

  it("has every name whole: with a line break, a return, and letters of two and three bytes", async () => {
    const names = ["Icon\r", "two\r\nlines", "line\nbreak", "\n", "ñandú", "♥ and ♠", "plain"];
    await fs.writeFile(archive, tarball(names.map(file)));

    const { entries } = await readTarListing(archive, "z", LIMITS);

    const spelled = [
      "Icon\\r",
      "two\\r\\nlines",
      "line\\nbreak",
      "\\n",
      "\\303\\261and\\303\\272",
      "\\342\\231\\245 and \\342\\231\\240",
      "plain",
    ];
    expect(entries.map((entry) => entry.name)).toEqual(isGnu ? spelled : names);
    expect(entries.every((entry) => entry.kind === "file" && entry.mode === 0o644)).toBe(true);
  });

  it("has every letter whole in a list of many pieces", async () => {
    // Three bytes a letter, and pieces of 4,096 bytes or a multiple of it: most of them end in the middle of one.
    const names = Array.from({ length: 3000 }, (_, i) => `${"♥".repeat(30)}${i}`);
    await fs.writeFile(join(work, "short"), names.map((name) => `${name}\n`).join(""));
    await fs.writeFile(
      join(work, "long"),
      names.map((name) => `-rw-r--r-- 0/0 7 2026-01-01 00:00:00 ${name}\n`).join(""),
    );
    await tarIs(`case "$1" in -tz*) exec cat "${work}/short";; *) exec cat "${work}/long";; esac`);

    const { lines, entries } = await readTarListing(archive, "z", LIMITS);

    expect(lines).toEqual(names);
    expect(entries.map(({ name, size }) => `${name} ${size}`)).toEqual(names.map((name) => `${name} 7`));
  });

  it("is read to its end by Extract when it is longer than 32 MB", async () => {
    const names = Array.from({ length: 8500 }, (_, i) => `${i}${"n".repeat(4000)}`);
    await fs.writeFile(archive, tarball(["./..", ...names].map(file)));

    // The first name is why, so the list was read. No disk takes the others.
    await expect(new ArchiveService(new FilesService()).extract("home", "made.tar.gz")).rejects.toThrow(
      "Refusing archive entry that escapes the destination: ./..",
    );
  }, 60_000);

  it("takes as many entries as allowed, and refuses one more", async () => {
    const pack = (count: number) =>
      fs.writeFile(archive, tarball(Array.from({ length: count }, (_, i) => file(`${i}.txt`))));
    await pack(20);
    expect((await readTarListing(archive, "z", { ...LIMITS, maxEntries: 20 })).entries).toHaveLength(20);

    await pack(21);
    await expect(readTarListing(archive, "z", { ...LIMITS, maxEntries: 20 })).rejects.toThrow(
      "Archive has too many entries (max 20)",
    );
  });

  it.each([
    ["one entry too many", "while :; do echo name; done", "Archive has too many entries (max 10000)"],
    ["a line that is too long", "exec tr '\\0' a < /dev/zero", "a name that is too long for any file"],
    ["more bytes than a list may have", `exec yes ${"n".repeat(30_000)}`, "tar listed more than 4000000 bytes"],
  ])("stops tar at %s", async (_, script, why) => {
    await tarIs(script);

    await expect(readTarListing(archive, "z", { ...LIMITS, maxBytes: 4_000_000 })).rejects.toThrow(why);

    expect(await stillRuns()).toBe(false);
  });

  it("stops tar at the time limit", async () => {
    await tarIs("sleep 20; echo late");

    await expect(readTarListing(archive, "z", { ...LIMITS, timeout: 100 })).rejects.toMatchObject({ killed: true });

    expect(await stillRuns()).toBe(false);
  });

  it("has nothing of an archive that tar couldn't read to its end, and says what tar wrote", async () => {
    await tarIs("echo name; echo 'tar: short read' >&2; exit 1");

    await expect(readTarListing(archive, "z", LIMITS)).rejects.toMatchObject({
      stderr: "tar: short read\n",
      killed: false,
    });
  });

  it("has nothing of an archive whose long list has a line more than its short one", async () => {
    await tarIs(
      `case "$1" in -tz*) echo a;; *) while :; do echo "-rw-r--r-- 0/0 0 2026-01-01 00:00:00 a"; done;; esac`,
    );

    await expect(readTarListing(archive, "z", LIMITS)).rejects.toThrow(
      "The archive's list of contents could not be read",
    );

    expect(await stillRuns()).toBe(false);
  });

  it.each([
    ["that tar couldn't read to its end", "echo 'tar: short read' >&2; exit 1", { stderr: "tar: short read\n" }],
    ["that tar read to its end", "", { message: "The archive's list of contents could not be read" }],
  ])("says of an archive %s what stopped it, after a line that makes no sense", async (_, end, why) => {
    const line = "-rw-r--r-- 0/0 0 2026-01-01 00:00:00";
    await tarIs(`case "$1" in -tz*) echo a; echo b;; *) echo "what is this"; echo "${line} b"; ${end}\n;; esac`);

    await expect(readTarListing(archive, "z", LIMITS)).rejects.toMatchObject(why);
  });

  it("has nothing of an archive whose long list has a line less than its short one", async () => {
    await tarIs(`case "$1" in -tz*) echo a; echo b;; *) echo "-rw-r--r-- 0/0 0 2026-01-01 00:00:00 a";; esac`);

    await expect(readTarListing(archive, "z", LIMITS)).rejects.toThrow(
      "The archive's list of contents could not be read",
    );
  });

  it("has a link's target whole", async () => {
    const line = "lrwxrwxrwx 0/0 0 2026-01-01 00:00:00 link -> far away/ñandú ♥ 🌻";
    await tarIs(`case "$1" in -tz*) echo link;; *) echo "${line}";; esac`);

    const { entries } = await readTarListing(archive, "z", LIMITS);

    expect(entries).toEqual([{ name: "link", kind: "link", mode: 0o777, size: 0, target: "far away/ñandú ♥ 🌻" }]);
  });
});

describe("the path that an entry's name means", () => {
  it.each([
    ["a/b", "a/b"],
    ["./a/b", "a/b"],
    ["a/b/", "a/b"],
    ["./a/b/", "a/b"],
    ["/a", "/a"],
    ["/a/", "/a"],
    ["//a", "/a"],
    ["/", ""],
    ["", ""],
    ["./", ""],
    [".", ""],
    ["./.", ""],
    ["././a", "a"],
    [".//a", "a"],
    ["a//b", "a/b"],
    ["a//", "a"],
    ["a/.", "a"],
    ["./a/./b", "a/b"],
    [".a", ".a"],
    ["./.a", ".a"],
    ["a./b", "a./b"],
    ["a/.b", "a/.b"],
    ["..", ".."],
    ["./..", ".."],
    ["a/../b", "a/../b"],
    ["...", "..."],
    ["./two\nlines/b", "two\nlines/b"],
    ["a\n/.\n/b", "a\n/.\n/b"],
    ["./a sunflower 🌻/🌻/", "a sunflower 🌻/🌻"],
    ["a\\.\\b", "a\\.\\b"],
  ])("of %j is %j", (name, path) => {
    expect(entryPath(name)).toBe(path);
  });
});
