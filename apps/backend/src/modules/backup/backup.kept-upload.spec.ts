import { execFileSync } from "child_process";
import { createHash } from "crypto";
import nodeFs, { promises } from "fs";
import * as fs from "fs/promises";
import { tmpdir } from "os";
import { dirname, join, relative } from "path";
import { backUp, homeOf, type Place, startMachine } from "../../../test/fixtures/stopped-restore";
import { ArchiveService } from "../archive/archive.service";
import { LocalIdentityService } from "../local-identity/local-identity.service";

const MINUTE = 60_000;
const refused = () => Object.assign(new Error("EIO: i/o error"), { code: "EIO" });

/** A failed restore needs no second upload when the home is as it was and the backup isn't the reason. */
describe("the uploaded backup of a restore that failed", () => {
  let place: Place;
  let machine: Awaited<ReturnType<typeof startMachine>>;
  let tarball: string;
  const prevRoot = process.env.FILES_ROOT;
  const at = (...parts: string[]) => join(homeOf(place), ...parts);
  const read = (...parts: string[]) => fs.readFile(at(...parts), "utf8");
  const write = async (rel: string, text: string): Promise<void> => {
    await fs.mkdir(dirname(at(rel)), { recursive: true });
    await fs.writeFile(at(rel), text);
  };

  beforeEach(async () => {
    place = { root: await fs.mkdtemp(join(tmpdir(), "imb-kept-upload-")), db: "home/.imbatranim/db.sqlite" };
    await write("Documents/letter.txt", "dear world");
    await write("Locked/sealed.txt", "sealed in the backup");
    await fs.mkdir(at(".imbatranim"));
    machine = await startMachine(place);
    jest.spyOn(console, "error").mockImplementation(() => undefined);
    tarball = join(place.root, "backup.tar.gz");
    await backUp(machine.service, tarball);
    await write("Documents/letter.txt", "edited since");
  });

  afterEach(async () => {
    jest.restoreAllMocks();
    machine.db.onApplicationShutdown();
    if (prevRoot === undefined) delete process.env.FILES_ROOT;
    else process.env.FILES_ROOT = prevRoot;
    execFileSync("chmod", ["-R", "u+rwX", place.root]);
    await fs.rm(place.root, { recursive: true, force: true });
  });

  const upload = async (name = "upload", from = tarball) => {
    const file = join(place.root, `${name}.tar.gz`);
    await fs.copyFile(from, file);
    return { file, ...(await machine.service.inspect(file)) };
  };
  const apply = ({ id }: { id: string }) => machine.service.apply(id);
  /** Whether the server has the file and takes the same id again. Both or none. */
  const isKept = ({ id, file }: { id: string; file: string }) => {
    const there = nodeFs.existsSync(file);
    expect(machine.service.hasUpload(id)).toBe(there);
    return there;
  };

  /**
   * Everything in the home: name, mode, size and checksum. Not the system log, and not SQLite's index of the
   * database's log, which it makes anew whenever it opens the database.
   */
  const homeNow = async (): Promise<string[]> => {
    const all = await fs.readdir(homeOf(place), { recursive: true, withFileTypes: true });
    const lines = all.map(async (entry) => {
      const path = join(entry.parentPath, entry.name);
      const { mode } = await fs.lstat(path);
      const bytes = entry.isFile() ? await fs.readFile(path) : Buffer.alloc(0);
      const sum = createHash("sha256").update(bytes).digest("hex");
      return `${relative(homeOf(place), path)} ${mode.toString(8)} ${bytes.length} ${sum}`;
    });
    const changing = /^\.imbatranim\/(logs\/system\.log|db\.sqlite-shm) /;
    return (await Promise.all(lines)).filter((line) => !changing.test(line)).sort();
  };

  const diskHas = (bytes: number) =>
    jest.spyOn(promises, "statfs").mockResolvedValue({ bavail: bytes, bsize: 1 } as nodeFs.StatsFs);
  /** The last step that can fail: everything is in its place, and the sessions don't end. */
  const failLate = () =>
    jest.spyOn(LocalIdentityService.prototype, "revokeAll").mockImplementationOnce(() => {
      throw new Error("injected");
    });
  /** What the unpacking does with these limits, or with `instead` in its place, once. */
  const unpackWith = (limits: object, instead?: () => Promise<never>) =>
    jest.spyOn(ArchiveService.prototype, "stageTarExtraction").mockImplementationOnce(function (
      this: ArchiveService,
      opts,
    ) {
      return instead?.() ?? this.stageTarExtraction({ ...opts, ...limits });
    });
  const refuseRename = (when: (from: string, to: string) => boolean) => {
    const { rename } = promises;
    jest
      .spyOn(promises, "rename")
      .mockImplementation((from, to) =>
        when(String(from), String(to)) ? Promise.reject(refused()) : rename(from, to),
      );
  };
  /** A restore that is done renames it, and one that undid itself deletes it. */
  const refuseToTakeTheUndoFileAway = (times: number) => {
    const { renameSync, rmSync } = nodeFs;
    let left = times;
    const refuse = (path: unknown) => {
      if (String(path).endsWith(".imbatranim-undo.json") && left-- > 0) throw refused();
    };
    jest.spyOn(nodeFs, "renameSync").mockImplementation((from, to) => {
      refuse(from);
      renameSync(from, to);
    });
    jest.spyOn(nodeFs, "rmSync").mockImplementation((path, options) => {
      refuse(path);
      rmSync(path, options);
    });
  };

  /** The second try with the same id works, and it is the last one. */
  const restoresNow = async (sent: { id: string; file: string }) => {
    await apply(sent);
    expect(await read("Documents/letter.txt")).toBe("dear world");
    expect(isKept(sent)).toBe(false);
    await expect(apply(sent)).rejects.toThrow("That upload has expired");
  };

  it.each([
    ["was free when it was uploaded", 1 << 30, true],
    ["was too little when it was uploaded", 1024, false],
  ])("restores with the same id once there is space, which %s", async (_, atFirst, fits) => {
    diskHas(atFirst);
    const sent = await upload();
    expect(sent.fits).toBe(fits);
    diskHas(1024);
    const before = await homeNow();

    await expect(apply(sent)).rejects.toThrow("only 1024 are free");
    expect(isKept(sent)).toBe(true);
    expect(await homeNow()).toEqual(before);

    diskHas(1 << 30);
    await restoresNow(sent);
  });

  it.each<[string, () => void, string]>([
    [
      "the disk filled up while it was unpacked",
      () => unpackWith({}, () => Promise.reject(Object.assign(new Error("write"), { code: "ENOSPC" }))),
      "The disk filled up while restoring.",
    ],
    [
      "the disk refused a move",
      () => refuseRename((from, to) => from.includes(".imbatranim-restore-") && to === at("Documents")),
      "EIO",
    ],
    ["the last step failed", failLate, "injected"],
    ["the undo file didn't go at once", () => refuseToTakeTheUndoFileAway(1), "EIO"],
    ["the free space could not be read", () => jest.spyOn(promises, "statfs").mockRejectedValue(refused()), "EIO"],
  ])("restores with the same id after %s and the home is as it was", async (_, fail, words) => {
    const sent = await upload();
    const before = await homeNow();
    fail();

    await expect(apply(sent)).rejects.toThrow(words);
    jest.restoreAllMocks();
    expect(isKept(sent)).toBe(true);
    expect(await homeNow()).toEqual(before);

    await restoresNow(sent);
  });

  it("restores with the same id when an old folder is back without its mode, which the disk refused", async () => {
    await fs.chmod(at("Locked"), 0o555);
    const sent = await upload();
    failLate();
    jest.spyOn(nodeFs, "chmodSync").mockImplementationOnce(() => {
      throw refused();
    });

    await expect(apply(sent)).rejects.toThrow("injected");
    expect(await read("Documents/letter.txt")).toBe("edited since");
    expect(isKept(sent)).toBe(true);

    await restoresNow(sent);
  });

  it.each<[string, object, string]>([
    ["has too many entries", { maxEntries: 1 }, "too many entries"],
    ["holds more than it says", { maxTotalBytes: 1 }, "past the size cap"],
  ])("is gone when the backup %s", async (_, limits, words) => {
    const sent = await upload();
    unpackWith(limits);

    await expect(apply(sent)).rejects.toThrow(words);

    expect(isKept(sent)).toBe(false);
  });

  it("is gone when the backup is refused while it is restored", async () => {
    const inside = join(place.root, "inside");
    await fs.mkdir(inside);
    execFileSync("tar", ["-xzf", tarball, "-C", inside]);
    await fs.writeFile(join(inside, ".imbatranim/backup-staging/db.sqlite"), "no database");
    const damaged = join(place.root, "damaged.tar.gz");
    execFileSync("tar", ["-czf", damaged, "-C", inside, "."]);
    const sent = await upload("upload", damaged);

    await expect(apply(sent)).rejects.toThrow("database is damaged");

    expect(isKept(sent)).toBe(false);
  });

  it("is gone when old files could not go back", async () => {
    const sent = await upload();
    failLate();
    refuseRename((from, to) => from.includes(".imbatranim-rollback-") && to === at("Documents"));

    await expect(apply(sent)).rejects.toThrow("some of your files could not go back");

    expect(isKept(sent)).toBe(false);
  });

  it("is gone when the undo file stays, which the next start reads", async () => {
    const sent = await upload();
    refuseToTakeTheUndoFileAway(2);

    await expect(apply(sent)).rejects.toThrow("EIO");

    expect(isKept(sent)).toBe(false);
  });

  it("is gone when the backup is in and only something after it failed", async () => {
    const sent = await upload();
    // The first thing that the log gets, once the undo file is gone.
    jest.spyOn(machine.logs, "record").mockImplementationOnce(() => {
      throw new Error("injected");
    });

    await expect(apply(sent)).rejects.toThrow("injected");

    expect(await read("Documents/letter.txt")).toBe("dear world");
    expect(isKept(sent)).toBe(false);
  });

  it("has its full half hour again from the failure on", async () => {
    let now = Date.now();
    jest.spyOn(Date, "now").mockImplementation(() => now);
    const sent = await upload();
    now += 29 * MINUTE;
    failLate();
    await expect(apply(sent)).rejects.toThrow("injected");

    now += 29 * MINUTE;
    await upload("second");
    expect(isKept(sent)).toBe(true);

    now += 2 * MINUTE;
    await upload("third");
    expect(machine.service.hasUpload(sent.id)).toBe(false);
  });

  it("stays one of three, and no upload beside it takes its file while it is read", async () => {
    const sent = await upload();
    const others: Awaited<ReturnType<typeof upload>>[] = [];
    unpackWith({}, async () => {
      for (const name of ["a", "b", "c"]) others.push(await upload(name));
      expect(nodeFs.existsSync(sent.file)).toBe(true);
      throw refused();
    });

    await expect(apply(sent)).rejects.toThrow("EIO");

    expect(isKept(sent)).toBe(true);
    expect(others.map(({ id }) => machine.service.hasUpload(id))).toEqual([false, true, true]);
    await restoresNow(sent);
  });

  it("isn't touched while a backup is being made", async () => {
    const sent = await upload();
    const backup = await machine.service.openBackupStream();

    await expect(apply(sent)).rejects.toThrow("A backup is already running");
    expect(isKept(sent)).toBe(true);

    backup.stream.resume();
    await backup.done;
    await backup.dispose();
    await restoresNow(sent);
  });
});
