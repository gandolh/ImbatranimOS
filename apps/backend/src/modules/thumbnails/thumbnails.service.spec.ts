import { execFileSync } from "child_process";
import * as fs from "fs/promises";
import { existsSync, readFileSync, truncateSync, utimesSync, writeFileSync } from "fs";
import { tmpdir } from "os";
import { delimiter, join } from "path";
import { deflateSync, crc32 } from "zlib";

import { FilesService } from "../files/files.service";
import { ThumbnailsService } from "./thumbnails.service";

const MIB = 1024 * 1024;
const REAL = (process.env.PATH ?? "")
  .split(delimiter)
  .map((dir) => join(dir, "vipsthumbnail"))
  .find((file) => existsSync(file));

function pngChunk(type: string, data: Buffer): Buffer {
  const head = Buffer.alloc(8);
  head.writeUInt32BE(data.length, 0);
  head.write(type, 4, "latin1");
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(Buffer.concat([head.subarray(4), data])), 0);
  return Buffer.concat([head, data, crc]);
}

/** A white picture of one bit per pixel. */
function whitePng(width: number, height: number): Buffer {
  const header = Buffer.alloc(13);
  header.writeUInt32BE(width, 0);
  header.writeUInt32BE(height, 4);
  header[8] = 1;
  const rows = Buffer.alloc((Math.ceil(width / 8) + 1) * height, 255);
  for (let y = 0; y < height; y++) rows[y * (Math.ceil(width / 8) + 1)] = 0;
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    pngChunk("IHDR", header),
    pngChunk("IDAT", deflateSync(rows, { level: 1 })),
    pngChunk("IEND", Buffer.alloc(0)),
  ]);
}

/** The width and height a lossy or extended WebP file names. */
function webpSize(bytes: Buffer): [number, number] {
  expect(bytes.toString("latin1", 0, 4) + bytes.toString("latin1", 8, 12)).toBe("RIFFWEBP");
  return bytes.toString("latin1", 12, 16) === "VP8X"
    ? [bytes.readUIntLE(24, 3) + 1, bytes.readUIntLE(27, 3) + 1]
    : [bytes.readUInt16LE(26) & 0x3fff, bytes.readUInt16LE(28) & 0x3fff];
}

/** Turns of the event loop, for a real process to get somewhere, with no clock to wait on. */
async function until(done: () => boolean): Promise<void> {
  while (!done()) await new Promise((resolve) => setImmediate(resolve));
}

/** The 10 seconds a process may take pass only when a test says so. */
function stopTheTimers(): void {
  jest.useFakeTimers({
    doNotFake: ["Date", "hrtime", "nextTick", "performance", "queueMicrotask", "setImmediate", "clearImmediate"],
  });
}

describe("ThumbnailsService", () => {
  const before = { root: process.env.FILES_ROOT, path: process.env.PATH };
  let work: string;
  let home: string;
  let cache: string;
  let thumbnails: ThumbnailsService;

  /** The program is a script here: it notes that it started, and does as it is told. */
  async function standIn(script: string): Promise<void> {
    await fs.writeFile(join(work, "bin", "vipsthumbnail"), `#!/bin/sh\necho $$ >> ${work}/started\n${script}\n`, {
      mode: 0o755,
    });
  }
  const started = () =>
    existsSync(join(work, "started")) ? readFileSync(join(work, "started"), "utf8").trim().split("\n") : [];
  const of = (path: string) => thumbnails.of(null, "home", path);
  const keptNames = async () => (existsSync(cache) ? await fs.readdir(cache) : []);
  /** A kept file that takes no room on the disk. */
  const keep = (name: string, mib: number, usedAt: number) => {
    writeFileSync(join(cache, name), "");
    truncateSync(join(cache, name), mib * MIB);
    utimesSync(join(cache, name), usedAt, usedAt);
  };

  beforeEach(async () => {
    work = await fs.mkdtemp(join(tmpdir(), "imb-thumbnails-"));
    home = join(work, "home");
    cache = join(home, ".cache", "imbatranim", "thumbnails");
    await fs.mkdir(home);
    await fs.mkdir(join(work, "bin"));
    process.env.FILES_ROOT = home;
    process.env.PATH = `${join(work, "bin")}${delimiter}${before.path}`;
    await fs.writeFile(join(home, "a.png"), "picture a");
    await standIn('printf "small "; cat');
    thumbnails = new ThumbnailsService(new FilesService());
  });

  afterEach(async () => {
    jest.useRealTimers();
    process.env.PATH = before.path;
    if (before.root === undefined) delete process.env.FILES_ROOT;
    else process.env.FILES_ROOT = before.root;
    await fs.rm(work, { recursive: true, force: true });
  });

  it("makes a picture once, and again when the file changed", async () => {
    expect(String(await of("a.png"))).toBe("small picture a");
    expect(String(await of("a.png"))).toBe("small picture a");
    // Another window's service, or the next start's, has it too.
    thumbnails = new ThumbnailsService(new FilesService());
    expect(String(await of("a.png"))).toBe("small picture a");
    expect(started()).toHaveLength(1);
    await fs.writeFile(join(home, "a.png"), "a changed one");
    expect(String(await of("a.png"))).toBe("small a changed one");
    expect(started()).toHaveLength(2);
    expect((await fs.stat(cache)).mode & 0o777).toBe(0o700);
  });

  it("makes one process for two who ask at once", async () => {
    const both = await Promise.all([of("a.png"), of("/a.png")]);
    expect(both.map(String)).toEqual(["small picture a", "small picture a"]);
    expect(started()).toHaveLength(1);
  });

  it("refuses a path outside the home, a link that leads out, a folder and a file that isn't there", async () => {
    await fs.writeFile(join(work, "outside.png"), "secret");
    await fs.symlink(join(work, "outside.png"), join(home, "link.png"));
    await expect(of("../outside.png")).rejects.toMatchObject({ status: 400 });
    await expect(of("link.png")).rejects.toMatchObject({ status: 400 });
    await expect(of("")).rejects.toMatchObject({ status: 400 });
    await expect(of("gone.png")).rejects.toMatchObject({ status: 404 });
    expect(started()).toEqual([]);
  });

  it("has nothing for a broken picture or a pipe, keeps nothing of it, and goes on", async () => {
    await standIn('read -r text; [ "$text" = "picture a" ] && printf ok && exit 0; printf half; exit 1');
    await fs.writeFile(join(home, "broken.png"), "broken");
    execFileSync("mkfifo", [join(home, "pipe.png")]);
    expect(await of("broken.png")).toBeNull();
    expect(await of("pipe.png")).toBeNull();
    expect(await keptNames()).toEqual([]);
    expect(String(await of("a.png"))).toBe("ok");
  });

  it("has nothing while the program isn't installed", async () => {
    process.env.PATH = join(work, "bin");
    await fs.symlink("/bin/sh", join(work, "bin", "sh"));
    await fs.rm(join(work, "bin", "vipsthumbnail"));
    expect(await of("a.png")).toBeNull();
    expect(await keptNames()).toEqual([]);
  });

  it("runs two at a time, and the others after them", async () => {
    stopTheTimers();
    // Each marks itself as at work, notes that, and ends when the test names it. "other" is a picture beside these.
    await standIn(`
      read -r name; [ "$name" = other ] && exec echo other
      touch ${work}/at-work.$name; echo "$name" >> ${work}/begun
      while [ -d ${work} ] && [ ! -e ${work}/end.$name ]; do sleep 0.01; done
      rm -f ${work}/at-work.$name; echo "small $name"`);
    const begun = () =>
      existsSync(join(work, "begun")) ? readFileSync(join(work, "begun"), "utf8").trim().split("\n") : [];
    const atWork = () => begun().filter((name) => existsSync(join(work, `at-work.${name}`)));
    const end = (name: string) => writeFileSync(join(work, `end.${name}`), "");
    const beside = new ThumbnailsService(new FilesService());
    const names = ["1", "2", "3", "4", "5"];
    for (const name of names) {
      await fs.writeFile(join(home, name), `${name}\n`);
      await fs.writeFile(join(home, `beside-${name}`), "other\n");
    }
    const all = Promise.all(names.map(of));
    for (let count = 2; count <= names.length; count++) {
      await until(() => !existsSync(work) || begun().length >= count);
      // Nothing says that no third one comes. A whole picture asked for after these gives it the time to, on any machine.
      expect(String(await beside.of(null, "home", `beside-${count}`))).toBe("other\n");
      expect(atWork()).toHaveLength(2);
      end(atWork()[0]);
    }
    names.forEach(end);
    expect((await all).map(String)).toEqual(names.map((name) => `small ${name}\n`));
  }, 30_000);

  it("ends a process that takes 10 seconds, and serves the next one", async () => {
    stopTheTimers();
    await standIn("exec sleep 1000");
    const hung = of("a.png");
    await until(() => started().length === 1);
    let ended = false;
    void hung.then(() => (ended = true));
    jest.advanceTimersByTime(9_999);
    await new Promise((resolve) => setImmediate(resolve));
    const pid = Number(started()[0]);
    expect([ended, process.kill(pid, 0)]).toEqual([false, true]);
    jest.advanceTimersByTime(1);
    expect(await hung).toBeNull();
    expect(() => process.kill(pid, 0)).toThrow("ESRCH");
    await standIn("cat");
    expect(String(await of("a.png"))).toBe("picture a");
  });

  it("ends a process that wants more than 256 MiB", async () => {
    // It doubles a text until it has 512 MiB of it, and has a picture only if it got there.
    await standIn(`awk 'BEGIN { s = "12345678"; for (i = 0; i < 26; i++) s = s s; print length(s) }' && cat`);
    expect(await of("a.png")).toBeNull();
    await standIn(`awk 'BEGIN { s = "12345678"; for (i = 0; i < 20; i++) s = s s; print length(s) }' && cat`);
    expect(String(await of("a.png"))).toBe("8388608\npicture a");
  });

  it("keeps 200 MiB at most, and lets go of what was used longest ago", async () => {
    await fs.mkdir(cache, { recursive: true });
    await of("a.png");
    const [kept] = await keptNames();
    // "a" was used first of all, and is used once more below.
    utimesSync(join(cache, kept), 1_000, 1_000);
    keep("older.webp", 60, 2_000);
    keep("newer.webp", 130, 3_000);
    thumbnails = new ThumbnailsService(new FilesService());
    await of("a.png");
    await fs.writeFile(join(home, "b.png"), "picture b");
    await of("b.png");
    const all = await keptNames();
    expect(all).toHaveLength(4);
    expect(all).toEqual(expect.arrayContaining([kept, "older.webp", "newer.webp"]));

    keep("last.webp", 20, 4_000);
    thumbnails = new ThumbnailsService(new FilesService());
    await fs.writeFile(join(home, "c.png"), "picture c");
    await of("c.png");
    const names = await keptNames();
    expect(names).not.toContain("older.webp");
    expect(names).toEqual(expect.arrayContaining(["newer.webp", "last.webp", kept]));
  });

  it("answers a picture whose clean-up fails, and cleans up after the next one", async () => {
    await fs.mkdir(cache, { recursive: true });
    keep("old.webp", 201, 1_000);
    // Its files can be written and read by name, and can't be listed.
    await fs.chmod(cache, 0o300);
    const first = await of("a.png");
    await fs.chmod(cache, 0o700);
    expect(String(first)).toBe("small picture a");
    expect(await keptNames()).toContain("old.webp");

    await fs.writeFile(join(home, "b.png"), "picture b");
    expect(String(await of("b.png"))).toBe("small picture b");
    expect(await keptNames()).toHaveLength(2);
    expect(await keptNames()).not.toContain("old.webp");
  });

  (REAL ? describe : describe.skip)("with the real vipsthumbnail, where it is installed", () => {
    beforeEach(() => fs.rm(join(work, "bin", "vipsthumbnail")));

    it("makes a WebP of 256 px on the long side, and leaves a smaller picture's size alone", async () => {
      await fs.writeFile(join(home, "wide [1].png"), whitePng(1280, 800));
      await fs.writeFile(join(home, "tall.png"), whitePng(100, 1000));
      await fs.writeFile(join(home, "small.png"), whitePng(90, 60));
      expect(webpSize((await of("wide [1].png"))!)).toEqual([256, 160]);
      expect(webpSize((await of("tall.png"))!)).toEqual([26, 256]);
      expect(webpSize((await of("small.png"))!)).toEqual([90, 60]);
    });

    it("turns a photo upright", async () => {
      const jpeg = execFileSync(REAL!, ["stdin", "--size=400", "--path=.jpg"], { input: whitePng(400, 100) });
      // Orientation 6: the camera was held on its side, so the picture is 100 wide and 400 tall.
      const exif = Buffer.from(
        "457869660000" + "49492a0008000000" + "0100" + "120103000100000006000000" + "00000000",
        "hex",
      );
      const marker = Buffer.from([0xff, 0xe1, 0, exif.length + 2]);
      await fs.writeFile(join(home, "side.jpg"), Buffer.concat([jpeg.subarray(0, 2), marker, exif, jpeg.subarray(2)]));
      expect(webpSize((await of("side.jpg"))!)).toEqual([64, 256]);
    });

    it("stays inside its memory with 100 megapixels, and has nothing for what is no picture", async () => {
      await fs.writeFile(join(home, "huge.png"), whitePng(10_000, 10_000));
      expect(webpSize((await of("huge.png"))!)).toEqual([256, 256]);
      expect(await of("a.png")).toBeNull();
    });
  });
});
