import { existsSync } from "fs";
import * as fs from "fs/promises";
import * as os from "os";
import { join } from "path";
import { FilesService } from "../files/files.service";
import { ArchiveService } from "./archive.service";
import { tarball } from "./testing";

const BUSYBOX = "/bin/busybox";
const PROGRAMS = ["the first tar in PATH", ...(existsSync(BUSYBOX) ? ["busybox tar"] : [])];

const DAMAGED = "The tar.gz file is damaged or not tar.gz";

/** Folders whose names a disk can take, one in another. */
const FOLDERS = `${"n".repeat(250)}/`.repeat(15);

/** `count` names of 3,827 letters. */
const names = (count: number): string[] =>
  Array.from({ length: count }, (_, i) => `${FOLDERS}${String(i).padStart(62, "0")}`);

describe.each(PROGRAMS)("Files — a tar whose list is longer than 32 MB, with %s", (program) => {
  let home: string;
  let work: string;
  let service: ArchiveService;
  const prevRoot = process.env.FILES_ROOT;
  const prevPath = process.env.PATH;

  beforeEach(async () => {
    home = await fs.mkdtemp(join(os.tmpdir(), "imb-long-list-home-"));
    work = await fs.mkdtemp(join(os.tmpdir(), "imb-long-list-work-"));
    process.env.FILES_ROOT = home;
    if (program === "busybox tar") {
      await fs.symlink(BUSYBOX, join(work, "tar"));
      process.env.PATH = `${work}:${prevPath}`;
    }
    // Files looks where each name would go, folder by folder up to one that is there. With the last one there, it asks once.
    await fs.mkdir(join(home, "long", FOLDERS), { recursive: true });
    service = new ArchiveService(new FilesService());
  });

  afterEach(async () => {
    if (prevRoot === undefined) delete process.env.FILES_ROOT;
    else process.env.FILES_ROOT = prevRoot;
    process.env.PATH = prevPath;
    for (const dir of [home, work]) await fs.rm(dir, { recursive: true, force: true });
  });

  const pack = (all: string[]): Buffer => tarball(all.map((name) => ({ name, type: "file" })));

  it("lists every entry of one with fewer than 10,000", async () => {
    const all = names(9000);
    await fs.writeFile(join(home, "long.tar.gz"), pack(all));

    const { entries, refused, truncated } = await service.list("home", "long.tar.gz");

    expect(entries.map((entry) => entry.name)).toEqual(all);
    expect({ refused, truncated }).toEqual({ refused: [], truncated: false });
  }, 60_000);

  it("lists the first 10,000 of one with more and says that the list is cut short, unless the rest is damaged", async () => {
    const all = names(10_500);
    const packed = pack(all);
    await fs.writeFile(join(home, "long.tar.gz"), packed);
    await fs.writeFile(join(home, "cut.tar.gz"), packed.subarray(0, Math.floor(packed.length * 0.99)));

    const { entries, truncated } = await service.list("home", "long.tar.gz");

    expect(entries.map((entry) => entry.name)).toEqual(all.slice(0, 10_000));
    expect(truncated).toBe(true);
    await expect(service.list("home", "cut.tar.gz")).rejects.toThrow(DAMAGED);
  }, 60_000);

  it("counts the files of one that it makes, however long their list is", async () => {
    const files = Array.from({ length: 40 }, (_, i) => `packed/in/${String(i).padStart(3, "0")}-${"n".repeat(60)}`);
    await fs.mkdir(join(home, "packed/in"), { recursive: true });
    for (const name of files) await fs.writeFile(join(home, name), "words");
    process.env.ARCHIVE_TAR_MAX_BUFFER = "1000";
    try {
      // The service reads the limit as its file loads.
      jest.resetModules();
      const anew = jest.requireActual<{ ArchiveService: typeof ArchiveService }>("./archive.service");
      const limited = new anew.ArchiveService(new FilesService());

      expect(await limited.compress("home", ["packed"], "made.tar.gz", "targz")).toMatchObject({ entries: 40 });
    } finally {
      delete process.env.ARCHIVE_TAR_MAX_BUFFER;
    }

    const { entries } = await service.list("home", "made.tar.gz");
    expect(entries.filter((entry) => !entry.directory).map((entry) => entry.name)).toEqual(
      expect.arrayContaining(files),
    );
  });

  it("says that a name is too long for any file, however long it is", async () => {
    await fs.writeFile(join(home, "endless.tar.gz"), tarball([{ name: "a.txt", type: "file" }]));
    await fs.mkdir(join(work, "endless"));
    await fs.writeFile(join(work, "endless/tar"), "#!/bin/sh\nexec tr '\\0' a < /dev/zero\n", { mode: 0o755 });
    process.env.PATH = `${join(work, "endless")}:${prevPath}`;

    await expect(service.list("home", "endless.tar.gz")).rejects.toThrow(
      "Refusing an archive with a name that is too long for any file",
    );
  });
});
