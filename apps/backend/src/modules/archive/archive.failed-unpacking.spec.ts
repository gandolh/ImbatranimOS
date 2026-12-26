import { ConsoleLogger, HttpException, Logger } from "@nestjs/common";
import { createHash } from "crypto";
import nodeFs, { existsSync, promises } from "fs";
import * as fs from "fs/promises";
import * as os from "os";
import { join } from "path";
import { FilesService } from "../files/files.service";
import { ArchiveService } from "./archive.service";
import { filesBelow, tarball, zipFile } from "./testing";

/** The image has busybox's `tar`, a developer's machine GNU's, and each has its own words for a failure. */
const BUSYBOX = "/bin/busybox";
const PROGRAMS = ["the first tar in PATH", ...(existsSync(BUSYBOX) ? ["busybox tar"] : [])];

const DISK_IS_FULL = "The disk is full. Free some space and try again.";
const DAMAGED = "The tar.gz file is damaged or not tar.gz";
const GNU_ENDS = "tar: Exiting with failure status due to previous errors";

/** Bytes that no program takes for an archive, the same in every run. */
const NOISE = Buffer.concat(Array.from({ length: 200 }, (_, i) => createHash("sha512").update(`${i}`).digest()));

describe.each(PROGRAMS)("Files — what a failed unpacking says, with %s", (program) => {
  let home: string;
  let work: string;
  let service: ArchiveService;
  let logged: string[];
  let pathOfTheReal: string;
  const prevRoot = process.env.FILES_ROOT;
  const prevPath = process.env.PATH;

  beforeEach(async () => {
    home = await fs.mkdtemp(join(os.tmpdir(), "imb-failed-home-"));
    work = await fs.mkdtemp(join(os.tmpdir(), "imb-failed-work-"));
    process.env.FILES_ROOT = home;
    pathOfTheReal = prevPath ?? "";
    if (program === "busybox tar") {
      await fs.mkdir(join(work, "real"));
      await fs.symlink(BUSYBOX, join(work, "real", "tar"));
      pathOfTheReal = `${join(work, "real")}:${pathOfTheReal}`;
      process.env.PATH = pathOfTheReal;
    }
    logged = [];
    const keep = (message: unknown) => logged.push(String(message));
    Logger.overrideLogger({ log: keep, warn: keep, error: keep });
    service = new ArchiveService(new FilesService());
    await fs.writeFile(join(home, "mine.txt"), "mine");
    const entries = [{ name: "in.txt", type: "file" as const, content: Buffer.from("in") }];
    await fs.writeFile(join(home, "good.tar.gz"), tarball(entries));
    await fs.writeFile(join(home, "good.zip"), zipFile(3, [["in.txt", "in"]]));
  });

  afterEach(async () => {
    jest.restoreAllMocks();
    Logger.overrideLogger(new ConsoleLogger());
    process.env.FILES_ROOT = prevRoot;
    process.env.PATH = prevPath;
    for (const dir of [home, work]) await fs.rm(dir, { recursive: true, force: true });
  });

  /** From here on `tar` is this script. `real` in it is the program that was there. */
  const tarIs = async (script: string): Promise<void> => {
    await fs.mkdir(join(work, "bin"));
    const real = `real() { env PATH="${pathOfTheReal}" tar "$@"; }`;
    await fs.writeFile(join(work, "bin", "tar"), `#!/bin/sh\n${real}\n${script}\n`, { mode: 0o755 });
    process.env.PATH = `${join(work, "bin")}:${pathOfTheReal}`;
  };
  /** It lists as the real one does. It unpacks too, then writes `words` and fails. */
  const unpackingEndsWith = async (words: string): Promise<void> => {
    await fs.writeFile(join(work, "words"), words);
    await tarIs(`case "$1" in -x*) real "$@"; cat "${join(work, "words")}" >&2; exit 2;; *) real "$@";; esac`);
  };

  const wordsOf = (err: unknown): string => (err instanceof HttpException ? err.message : `a bare 500: ${String(err)}`);
  /** What Files says after Extract. Nothing in the home is another after it. */
  const unpack = async (path: string, by = service): Promise<string | undefined> => {
    const before = await filesBelow(home);
    const { id } = by.startExtractJob("home", path);
    while (by.getJob(id).state === "running") await new Promise((resolve) => setTimeout(resolve, 5));
    expect(await filesBelow(home)).toEqual(before);
    return by.getJob(id).error;
  };
  const open = (path: string, by = service): Promise<string> => by.list("home", path).then(() => "it opened", wordsOf);

  it.each([
    ["busybox's words", "tar: write error: No space left on device"],
    ["GNU's words", `tar: ./in.txt: Cannot write: No space left on device\n${GNU_ENDS}`],
    ["what GNU says of a file that went in half", `tar: ./in.txt: Wrote only 3584 of 10240 bytes\n${GNU_ENDS}`],
    ["glibc's words for a used-up quota", `tar: ./in.txt: Cannot write: Disk quota exceeded\n${GNU_ENDS}`],
    ["musl's words for a used-up quota", "tar: write error: Quota exceeded"],
    ["other capital letters", "tar: write error: no space left on Device"],
    ["a line for each of 20,000 files", "tar: ./a/file: Cannot write: No space left on device\n".repeat(20_000)],
  ])("says that the disk is full, for %s", async (_, words) => {
    await unpackingEndsWith(words);

    expect(await unpack("good.tar.gz")).toBe(DISK_IS_FULL);
  });

  it.each([
    ["another reason", "tar: can't open 'in.txt': Permission denied"],
    ["a file that is named like a full disk", "tar: a: No space left on device: Cannot open: File exists"],
    ["no words at all", ""],
  ])("says that the file is damaged, for %s", async (_, words) => {
    await unpackingEndsWith(words);

    expect(await unpack("good.tar.gz")).toBe(DAMAGED);
  });

  it("keeps the program's own words for the server's log, and no more than a part of very many", async () => {
    await unpackingEndsWith("tar: can't open 'in.txt': Permission denied");
    await unpack("good.tar.gz");
    await fs.writeFile(join(work, "words"), "tar: ./a/file: Cannot open: Permission denied\n".repeat(1000));
    await unpack("good.tar.gz");

    expect(logged).toHaveLength(2);
    expect(logged[0]).toContain("tar: can't open 'in.txt': Permission denied");
    expect(logged[1]).toContain("tar: ./a/file: Cannot open: Permission denied");
    expect(logged[1].length).toBeLessThan(3000);
  });

  it.each([
    ["x.tar.gz", "tar.gz"],
    ["x.tgz", "tar.gz"],
    ["x.tar", "tar"],
    ["x.tar.bz2", "tar.bz2"],
    ["x.tar.xz", "tar.xz"],
  ])("calls a file of noise named %s damaged, opened and unpacked", async (name, kind) => {
    await fs.writeFile(join(home, name), NOISE);

    const sentence = `The ${kind} file is damaged or not ${kind}`;
    expect(await open(name)).toBe(sentence);
    expect(await unpack(name)).toBe(sentence);
  });

  it("calls an archive that was cut short damaged, opened and unpacked", async () => {
    const whole = tarball([{ name: "noise.bin", type: "file", content: NOISE }]);
    await fs.writeFile(join(home, "cut.tar.gz"), whole.subarray(0, whole.length / 2));

    expect(await open("cut.tar.gz")).toBe(DAMAGED);
    expect(await unpack("cut.tar.gz")).toBe(DAMAGED);
  });

  it("says that it took too long when tar doesn't end, with the limit it has", async () => {
    await tarIs("exec sleep 1000");
    process.env.ARCHIVE_TAR_TIMEOUT_MS = "100";
    try {
      jest.resetModules();
      const inAHurry = jest.requireActual<{ ArchiveService: typeof ArchiveService }>("./archive.service");
      const hurried = new inAHurry.ArchiveService(new FilesService());

      expect(await unpack("good.tar.gz", hurried)).toBe("Decompressing took too long (over 0.1 s)");
      await expect(hurried.list("home", "good.tar.gz")).rejects.toThrow(
        /^Decompressing took too long \(over 0\.1 s\)$/,
      );
    } finally {
      delete process.env.ARCHIVE_TAR_TIMEOUT_MS;
    }
  });

  it("says that the disk is full, and not that the zip is damaged, when a file of a zip finds no space", async () => {
    const { createWriteStream } = nodeFs;
    // The system refuses every write to this device, as a full disk does.
    jest.spyOn(nodeFs, "createWriteStream").mockImplementation(() => createWriteStream("/dev/full"));

    expect(await unpack("good.zip")).toBe(DISK_IS_FULL);
    expect(logged).toEqual([expect.stringContaining("ENOSPC")]);
  });

  it.each(["good.zip", "good.tar.gz"])("says so when %s finds no space for a folder", async (path) => {
    const { mkdir } = promises;
    for (const refused of [/\/good$/, /\.archive-tmp-/]) {
      jest.spyOn(promises, "mkdir").mockImplementation((dir, options) => {
        if (!refused.test(String(dir))) return mkdir(dir, options);
        return Promise.reject(
          Object.assign(new Error(`ENOSPC: no space left, mkdir '${String(dir)}'`), { code: "ENOSPC" }),
        );
      });

      expect(await unpack(path)).toBe(DISK_IS_FULL);
      jest.restoreAllMocks();
    }
  });
});
