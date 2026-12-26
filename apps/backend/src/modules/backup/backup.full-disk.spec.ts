import { ConsoleLogger, HttpException, Logger } from "@nestjs/common";
import { createHash } from "crypto";
import * as fs from "fs/promises";
import { tmpdir } from "os";
import { join, relative } from "path";
import { backUp, homeOf, type Place, startMachine } from "../../../test/fixtures/stopped-restore";

const DISK_FILLED_UP =
  "The disk filled up while restoring. Your home directory was left unchanged. Free some space and try again.";

describe("a restore whose disk fills up while the backup is unpacked", () => {
  let place: Place;
  let machine: Awaited<ReturnType<typeof startMachine>>;
  let logged: string[];
  const prevRoot = process.env.FILES_ROOT;
  const prevPath = process.env.PATH;
  const at = (...parts: string[]) => join(homeOf(place), ...parts);

  beforeEach(async () => {
    place = { root: await fs.mkdtemp(join(tmpdir(), "imb-full-disk-")), db: "home/.imbatranim/db.sqlite" };
    await fs.mkdir(at(".imbatranim"), { recursive: true });
    await fs.mkdir(at("Documents"));
    await fs.writeFile(at("Documents/letter.txt"), "dear world");
    machine = await startMachine(place);
    logged = [];
    const keep = (message: unknown) => logged.push(String(message));
    Logger.overrideLogger({ log: keep, warn: keep, error: keep });
  });

  afterEach(async () => {
    Logger.overrideLogger(new ConsoleLogger());
    machine.db.onModuleDestroy();
    if (prevRoot === undefined) delete process.env.FILES_ROOT;
    else process.env.FILES_ROOT = prevRoot;
    process.env.PATH = prevPath;
    await fs.rm(place.root, { recursive: true, force: true });
  });

  /** Everything in the home but the system log: name, mode, size and checksum. */
  const homeNow = async (): Promise<string[]> => {
    const all = await fs.readdir(homeOf(place), { recursive: true, withFileTypes: true });
    const lines = all.map(async (entry) => {
      const path = join(entry.parentPath, entry.name);
      const { mode } = await fs.lstat(path);
      const bytes = entry.isFile() ? await fs.readFile(path) : Buffer.alloc(0);
      const sum = createHash("sha256").update(bytes).digest("hex");
      return `${relative(homeOf(place), path)} ${mode.toString(8)} ${bytes.length} ${sum}`;
    });
    return (await Promise.all(lines)).filter((line) => !line.startsWith(".imbatranim/logs/system.log")).sort();
  };

  /** Restore the home's own backup with a `tar` that unpacks it, writes `words` and fails. The home stays as it was. */
  const failedRestore = async (words: string): Promise<unknown> => {
    const tarball = join(place.root, "backup.tar.gz");
    await backUp(machine.service, tarball);
    await fs.writeFile(at("Documents/letter.txt"), "edited since");
    const { id } = await machine.service.inspect(tarball);
    await fs.mkdir(join(place.root, "bin"));
    await fs.writeFile(join(place.root, "words"), words);
    const script = `case "$1" in -x*) real "$@"; cat "${join(place.root, "words")}" >&2; exit 2;; *) real "$@";; esac`;
    const real = `real() { env PATH="${prevPath}" tar "$@"; }`;
    await fs.writeFile(join(place.root, "bin/tar"), `#!/bin/sh\n${real}\n${script}\n`, { mode: 0o755 });
    process.env.PATH = `${join(place.root, "bin")}:${prevPath}`;
    const before = await homeNow();

    const failure: unknown = await machine.service.apply(id).then(
      () => "it was restored",
      (err: unknown) => err,
    );

    expect(await homeNow()).toEqual(before);
    return failure;
  };

  it.each([
    ["busybox's words", "tar: write error: No space left on device"],
    ["GNU's words", "tar: ./Documents/letter.txt: Cannot write: No space left on device"],
    ["what GNU says of a file that went in half", "tar: ./Documents/letter.txt: Wrote only 3584 of 10240 bytes"],
    ["a used-up quota", "tar: write error: Quota exceeded"],
    ["other capital letters", "tar: write error: no space left on Device"],
    ["a line for each of 20,000 files", "tar: ./a/file: Cannot write: No space left on device\n".repeat(20_000)],
  ])("says so in the answer and leaves the home as it was, for %s", async (_, words) => {
    const failure = await failedRestore(words);

    expect(failure).toBeInstanceOf(HttpException);
    expect((failure as HttpException).message).toBe(DISK_FILLED_UP);
    expect((failure as HttpException).getStatus()).toBe(413);
  });

  it("keeps the program's own words for the server's log", async () => {
    await failedRestore("tar: write error: No space left on device");

    expect(logged).toEqual([expect.stringContaining("tar: write error: No space left on device")]);
  });

  it("doesn't blame the disk for a file that is named like a full one", async () => {
    const failure = await failedRestore("tar: ./a: No space left on device: Cannot open: Permission denied");

    expect(failure).not.toBeInstanceOf(HttpException);
    expect(String(failure)).toContain("Permission denied");
  });
});
