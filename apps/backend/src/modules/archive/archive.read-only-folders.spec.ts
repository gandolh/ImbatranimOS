import { ConsoleLogger, Logger } from "@nestjs/common";
import { execFile } from "child_process";
import { existsSync } from "fs";
import * as fs from "fs/promises";
import * as os from "os";
import { join } from "path";
import { promisify } from "util";
import { gzipSync } from "zlib";
import { FilesService } from "../files/files.service";
import { ArchiveService } from "./archive.service";
import type { ArchiveFormat } from "./dto/archive.dto";
import { type PackedEntry, tarball, zipFile } from "./testing";

const execFileAsync = promisify(execFile);

/** The image has busybox's `tar`, a developer's machine GNU's: only GNU's gives the folders their modes at the end. */
const BUSYBOX = "/bin/busybox";
const PROGRAMS = ["the first tar in PATH", ...(existsSync(BUSYBOX) ? ["busybox tar"] : [])];

const folder = (name: string, mode?: number): PackedEntry => ({ name, type: "folder", mode });
const file = (name: string, text: string, mode?: number): PackedEntry => ({
  name,
  type: "file",
  content: Buffer.from(text),
  mode,
});
const link = (name: string, target: string): PackedEntry => ({ name, type: "link", target });

/** Every file and folder below `dir` with its mode, and a file's words. A closed folder is opened to look inside. */
async function contents(dir: string): Promise<Record<string, string>> {
  const found: Record<string, string> = {};
  const look = async (at: string): Promise<void> => {
    for (const d of await fs.readdir(join(dir, at), { withFileTypes: true })) {
      const path = join(at, d.name);
      const abs = join(dir, path);
      const mode = (await fs.lstat(abs)).mode & 0o7777;
      const shown = mode.toString(8).padStart(3, "0");
      if (d.isDirectory()) {
        found[`${path}/`] = shown;
        await fs.chmod(abs, 0o700);
        await look(path);
        await fs.chmod(abs, mode);
      } else if (d.isFile()) found[path] = `${shown} ${await fs.readFile(abs, "utf8")}`;
      else found[path] = `-> ${await fs.readlink(abs)}`;
    }
  };
  await look("");
  return found;
}

describe.each(PROGRAMS)("Extract — folders that their owner can't write into, with %s", (program) => {
  let home: string;
  let work: string;
  let service: ArchiveService;
  let umaskBefore: number;
  let isGnu: boolean;
  const prevRoot = process.env.FILES_ROOT;
  const prevPath = process.env.PATH;

  beforeEach(async () => {
    umaskBefore = process.umask(0o022);
    home = await fs.mkdtemp(join(os.tmpdir(), "imb-closed-home-"));
    work = await fs.mkdtemp(join(os.tmpdir(), "imb-closed-work-"));
    process.env.FILES_ROOT = home;
    if (program === "busybox tar") {
      await fs.symlink(BUSYBOX, join(work, "tar"));
      process.env.PATH = `${work}:${prevPath}`;
    }
    isGnu = (await execFileAsync("tar", ["--version"], { env: { ...process.env } })).stdout.includes("GNU tar");
    service = new ArchiveService(new FilesService());
  });

  afterEach(async () => {
    process.umask(umaskBefore);
    process.env.FILES_ROOT = prevRoot;
    process.env.PATH = prevPath;
    for (const dir of [home, work]) {
      await execFileAsync("chmod", ["-R", "u+rwX", dir]);
      await fs.rm(dir, { recursive: true, force: true });
    }
  });

  /** Unpack over what lies in `out`, all of it or the chosen names. What is there then, with nothing left beside it. */
  const extract = async (entries: PackedEntry[], only?: string[]): Promise<Record<string, string>> => {
    await fs.writeFile(join(home, "made.tar.gz"), tarball(entries));
    const beside = (await fs.readdir(home)).filter((name) => name !== "out");
    try {
      await service.extract("home", "made.tar.gz", "out", only);
    } finally {
      expect((await fs.readdir(home)).filter((name) => name !== "out")).toEqual(beside);
    }
    return contents(join(home, "out"));
  };

  /** Each archive, and what GNU's `tar -xzf` makes of it in an empty folder, with 022 as the umask. */
  const ARCHIVES: [what: string, entries: PackedEntry[], made: Record<string, string>][] = [
    [
      "a read-only folder with a file",
      [folder("Mod/"), folder("Mod/cache/", 0o555), file("Mod/cache/f.txt", "words", 0o444)],
      { "Mod/": "755", "Mod/cache/": "555", "Mod/cache/f.txt": "444 words" },
    ],
    [
      "one inside another, below a private folder",
      [
        folder("priv/", 0o700),
        folder("priv/ro/", 0o555),
        file("priv/ro/r.txt", "r", 0o600),
        folder("priv/ro/deep/", 0o555),
        file("priv/ro/deep/p.txt", "p"),
        folder("plain/", 0o777),
        file("plain/x.txt", "x", 0o640),
      ],
      {
        "priv/": "700",
        "priv/ro/": "555",
        "priv/ro/r.txt": "600 r",
        "priv/ro/deep/": "555",
        "priv/ro/deep/p.txt": "644 p",
        "plain/": "755",
        "plain/x.txt": "640 x",
      },
    ],
    [
      "folders closed to their owner in other ways",
      [
        folder("none/", 0o000),
        file("none/n.txt", "n"),
        folder("none/in/", 0o555),
        file("none/in/i.txt", "i"),
        folder("no-entry/", 0o666),
        file("no-entry/e.txt", "e"),
        folder("no-list/", 0o333),
        file("no-list/l.txt", "l"),
      ],
      {
        "none/": "000",
        "none/n.txt": "644 n",
        "none/in/": "555",
        "none/in/i.txt": "644 i",
        "no-entry/": "644",
        "no-entry/e.txt": "644 e",
        "no-list/": "311",
        "no-list/l.txt": "644 l",
      },
    ],
    [
      "a read-only folder below one that no entry names, and one that comes after its file",
      [folder("a/b/c/", 0o555), file("a/b/c/x.txt", "x"), file("late/y.txt", "y"), folder("late/", 0o511)],
      {
        "a/": "755",
        "a/b/": "755",
        "a/b/c/": "555",
        "a/b/c/x.txt": "644 x",
        "late/": "511",
        "late/y.txt": "644 y",
      },
    ],
    [
      "a folder that comes twice",
      [
        folder("opens/", 0o555),
        file("opens/1.txt", "1"),
        folder("opens/", 0o750),
        folder("closes/", 0o750),
        file("closes/2.txt", "2"),
        folder("closes/", 0o555),
      ],
      { "opens/": "750", "opens/1.txt": "644 1", "closes/": "555", "closes/2.txt": "644 2" },
    ],
    [
      "odd names and special bits",
      [
        folder("./s\\t [1]*\nü//", 0o3555),
        file("./s\\t [1]*\nü/./x.txt", "x"),
        folder("t/", 0o1544),
        file("t/t.txt", "t"),
      ],
      { "s\\t [1]*\nü/": "555", "s\\t [1]*\nü/x.txt": "644 x", "t/": "544", "t/t.txt": "644 t" },
    ],
  ];

  it.each(ARCHIVES)("unpacks %s", async (_, entries, made) => {
    expect(await extract(entries)).toEqual(made);
  });

  if (program !== "busybox tar") {
    it.each(ARCHIVES)("and GNU tar itself makes the same of %s", async (_, entries, made) => {
      if (!isGnu) return;
      await fs.writeFile(join(work, "made.tar.gz"), tarball(entries));
      await fs.mkdir(join(work, "by-hand"));
      await execFileAsync("tar", ["-xzf", join(work, "made.tar.gz"), "-C", join(work, "by-hand")]);
      expect(await contents(join(work, "by-hand"))).toEqual(made);
    });
  }

  it("leaves a file its own mode where GNU tar puts it over a read-only folder of the same name", async () => {
    const unpacked = extract([folder("x/", 0o555), file("x", "a file by now", 0o600)]);

    if (isGnu) expect(await unpacked).toEqual({ x: "600 a file by now" });
    else await expect(unpacked).rejects.toThrow(/tar/);
  });

  it("takes off what the umask takes off", async () => {
    process.umask(0o027);

    expect(await extract([folder("Mod/", 0o777), folder("Mod/ro/", 0o555), file("Mod/ro/f", "x", 0o400)])).toEqual({
      "Mod/": "750",
      "Mod/ro/": "550",
      "Mod/ro/f": "400 x",
    });
  });

  it("unpacks an archive whose own folder is read-only, and leaves the target its mode", async () => {
    await fs.mkdir(join(home, "out"), { mode: 0o750 });

    expect(await extract([folder("./", 0o555), file("./x.txt", "x")])).toEqual({ "x.txt": "644 x" });
    expect((await fs.stat(join(home, "out"))).mode & 0o7777).toBe(0o750);
  });

  describe("a choice", () => {
    const MOD = [
      folder("priv/", 0o700),
      folder("priv/ro/", 0o555),
      file("priv/ro/r.txt", "r"),
      folder("Mod/", 0o750),
      folder("Mod/cache/", 0o555),
      file("Mod/cache/f.txt", "f", 0o444),
      file("Mod/cache/n[1].txt", "n"),
    ];

    it.each([
      ["Mod/cache/f.txt", "444 f"],
      ["Mod/cache/n[1].txt", "644 n"],
    ])("of the file %s from a read-only folder brings the file, in ordinary folders", async (name, made) => {
      expect(await extract(MOD, [name])).toEqual({ "Mod/": "755", "Mod/cache/": "755", [name]: made });
    });

    it("of a read-only folder brings it as it is, and no other", async () => {
      expect(await extract(MOD, ["Mod/cache/"])).toEqual({
        "Mod/": "755",
        "Mod/cache/": "555",
        "Mod/cache/f.txt": "444 f",
        "Mod/cache/n[1].txt": "644 n",
      });
    });

    it("of one with a bracket in its name does too", async () => {
      const entries = [folder("d[1]/", 0o711), folder("d[1]/ro/", 0o555), file("d[1]/ro/x", "x"), ...MOD];

      expect(await extract(entries, ["d[1]/"])).toEqual({ "d[1]/": "711", "d[1]/ro/": "555", "d[1]/ro/x": "644 x" });
    });
  });

  describe("over a folder that has some of it", () => {
    const AGAIN = [
      folder("Mod/", 0o755),
      folder("Mod/cache/", 0o555),
      file("Mod/cache/f.txt", "from the archive"),
      folder("priv/", 0o700),
      folder("priv/ro/", 0o555),
      file("priv/ro/r.txt", "from the archive"),
      folder("priv/ro/deep/", 0o511),
      file("priv/ro/deep/p.txt", "from the archive"),
    ];

    it("keeps the modes of the folders that were there, and everything the archive doesn't hold", async () => {
      await fs.mkdir(join(home, "out", "Mod", "mine"), { recursive: true });
      await fs.mkdir(join(home, "out", "priv", "ro"), { recursive: true });
      await fs.writeFile(join(home, "out", "Mod", "mine", "notes.txt"), "my words", { mode: 0o600 });
      await fs.writeFile(join(home, "out", "priv", "ro", "r.txt"), "older", { mode: 0o600 });
      for (const [path, mode] of [
        ["Mod/mine", 0o555],
        ["Mod", 0o750],
        ["priv/ro", 0o711],
        ["priv", 0o775],
      ] as const) {
        await fs.chmod(join(home, "out", path), mode);
      }

      expect(await extract(AGAIN)).toEqual({
        "Mod/": "750",
        "Mod/mine/": "555",
        "Mod/mine/notes.txt": "600 my words",
        "Mod/cache/": "555",
        "Mod/cache/f.txt": "644 from the archive",
        "priv/": "775",
        "priv/ro/": "711",
        "priv/ro/r.txt": "644 from the archive",
        "priv/ro/deep/": "511",
        "priv/ro/deep/p.txt": "644 from the archive",
      });
    });

    it("writes nothing into a folder of the person's that is read-only", async () => {
      await fs.mkdir(join(home, "out", "Mod", "cache"), { recursive: true });
      await fs.writeFile(join(home, "out", "Mod", "cache", "f.txt"), "my words", { mode: 0o600 });
      await fs.chmod(join(home, "out", "Mod", "cache"), 0o555);
      const before = await contents(join(home, "out"));

      await expect(extract(AGAIN)).rejects.toMatchObject({
        message: 'The folder "cache" is read-only, so nothing could be put into it.',
        status: 409,
      });

      expect(await contents(join(home, "out"))).toEqual(before);
    });

    it("gives what is in already its mode when the rest can't follow", async () => {
      await fs.mkdir(join(home, "out", "taken"), { recursive: true });
      const entries = [folder("ro/", 0o555), file("ro/x.txt", "x"), file("taken", "a file")];

      await expect(extract(entries)).rejects.toThrow(/is a folder here/);

      expect(await contents(join(home, "out"))).toEqual({ "ro/": "555", "ro/x.txt": "644 x", "taken/": "755" });
    });
  });

  describe("a folder that refuses what is put into it", () => {
    const PACKED: [name: string, bytes: Buffer][] = [
      ["plans.tar.gz", tarball([file("in.txt", "in")])],
      ["plans.zip", zipFile(3, [["in.txt", "in"]])],
      ["plans.txt.gz", gzipSync("in")],
    ];
    const LOCKED = 'The folder "locked" is read-only, so nothing could be put into it.';
    const prevNotes = process.env.NOTES_DIR;
    let logged: string[];

    beforeEach(async () => {
      logged = [];
      const keep = (message: unknown) => logged.push(String(message));
      Logger.overrideLogger({ log: keep, warn: keep, error: keep });
      await fs.mkdir(join(home, "locked", "open"), { recursive: true });
      await fs.writeFile(join(home, "locked", "mine.txt"), "my words", { mode: 0o600 });
      for (const [name, bytes] of PACKED) {
        await fs.writeFile(join(home, "locked", name), bytes);
        await fs.writeFile(join(home, name), bytes);
      }
      await fs.chmod(join(home, "locked"), 0o555);
    });

    afterEach(() => {
      jest.restoreAllMocks();
      Logger.overrideLogger(new ConsoleLogger());
      if (prevNotes === undefined) delete process.env.NOTES_DIR;
      else process.env.NOTES_DIR = prevNotes;
    });

    /** What a call that fails says, with everything in the home as it was. */
    const saidBy = async (call: () => Promise<unknown>): Promise<string> => {
      const before = await contents(home);
      const said = await call().then(
        () => "nothing: it worked",
        (err: Error) => err.message,
      );
      expect(await contents(home)).toEqual(before);
      return said;
    };
    const refusal = (path: string, dest?: string, root = "home") => saidBy(() => service.extract(root, path, dest));

    it.each(PACKED)("is named when %s is unpacked beside itself, and the log has the error", async (name) => {
      expect(await refusal(`locked/${name}`)).toBe(LOCKED);

      expect(logged).toHaveLength(1);
      expect(logged[0]).toContain("EACCES: permission denied");
      expect(logged[0]).toContain(join(home, "locked"));
    });

    it("is named in the job that Files asks about", async () => {
      const { id } = service.startExtractJob("home", "locked/plans.zip");
      while (service.getJob(id).state === "running") await new Promise((resolve) => setTimeout(resolve, 5));

      expect(service.getJob(id)).toMatchObject({ state: "failed", error: LOCKED });
    });

    it.each(PACKED)("is named when %s goes into a new folder two levels below it", async (name) => {
      expect(await refusal(name, "locked/new/deeper")).toBe(LOCKED);
    });

    it.each(PACKED.slice(0, 2))("is named when %s goes into an open folder in it", async (name) => {
      expect(await refusal(name, "locked/open")).toBe(LOCKED);
    });

    it.each(PACKED)("is called the home folder when it is that, for %s", async (name) => {
      const sentence = "Your home folder is read-only, so nothing could be put into it.";
      await fs.chmod(home, 0o555);
      expect(await refusal(name)).toBe(sentence);

      await fs.symlink(home, join(work, "way-home"));
      process.env.FILES_ROOT = join(work, "way-home");
      expect(await refusal(name)).toBe(sentence);
    });

    it("is called by its name when it holds the notes", async () => {
      process.env.NOTES_DIR = join(work, "notes");
      await fs.mkdir(process.env.NOTES_DIR);
      await fs.writeFile(join(process.env.NOTES_DIR, "plans.zip"), zipFile(3, [["in.txt", "in"]]));
      await fs.chmod(process.env.NOTES_DIR, 0o555);

      expect(await refusal("plans.zip", undefined, "notes")).toBe(
        'The folder "notes" is read-only, so nothing could be put into it.',
      );
    });

    it("is named when the system says EPERM, as for a folder that nobody may change", async () => {
      const real = jest.requireActual<typeof fs>("fs/promises");
      const mkdir = real.mkdir;
      jest.spyOn(real, "mkdir").mockImplementation((async (path: string, options: object) => {
        if (!path.startsWith(join(home, "locked"))) return mkdir(path, options);
        throw Object.assign(new Error(`EPERM: operation not permitted, mkdir '${path}'`), { code: "EPERM", path });
      }) as never);

      expect(await refusal("locked/plans.zip")).toBe(LOCKED);
    });

    it.each(PACKED)("isn't blamed when it is %s that can't be read", async (name) => {
      const unreadable = join(home, "locked", name);
      await fs.chmod(unreadable, 0o000);

      await expect(service.extract("home", `locked/${name}`, "out")).rejects.toThrow(
        name.endsWith(".tar.gz")
          ? "The tar.gz file is damaged or not tar.gz"
          : `EACCES: permission denied, open '${unreadable}'`,
      );
    });

    it.each(PACKED)("isn't called read-only when it is one that nobody can enter, for %s", async (name) => {
      await fs.mkdir(join(home, "no-entry", "sub"), { recursive: true });
      await fs.chmod(join(home, "no-entry"), 0o666);

      expect(await refusal(name, "no-entry/new")).toMatch(/^EACCES: permission denied/);
      expect(await refusal(name, "no-entry/sub/new")).toMatch(/^EACCES: permission denied/);
      expect(logged.filter((line) => line.includes("read-only"))).toEqual([]);
    });

    it("isn't meant when the place is a file", async () => {
      expect(await refusal("plans.txt.gz", "locked/mine.txt")).toBe("Not a folder: locked/mine.txt");
    });

    it.each(PACKED)("has the name of the link that was chosen, for %s", async (name) => {
      await fs.symlink("locked", join(home, "way"));

      expect(await refusal(name, "way")).toBe('The folder "way" is read-only, so nothing could be put into it.');
    });

    it.each(PACKED)("is called the home folder through a link to it, for %s", async (name) => {
      await fs.symlink(".", join(home, "way"));
      await fs.chmod(home, 0o555);

      expect(await refusal(name, "way")).toBe("Your home folder is read-only, so nothing could be put into it.");
    });

    describe.each<ArchiveFormat>(["zip", "targz"])("when a %s is made", (format) => {
      const packing = (dest: string) => service.compress("home", ["plans.zip"], dest, format);

      it("in it, is named, and the log has the error", async () => {
        await expect(packing("locked/made")).rejects.toMatchObject({ message: LOCKED, status: 409 });
        expect(logged).toHaveLength(1);
        expect(logged[0]).toContain("EACCES: permission denied");
        expect(logged[0]).toContain(join(home, "locked"));

        expect(await saidBy(() => packing("locked/made"))).toBe(LOCKED);
      });

      it("in a new folder two levels below it, is named", async () => {
        await expect(packing("locked/new/deeper/made")).rejects.toMatchObject({ message: LOCKED, status: 409 });

        expect(await saidBy(() => packing("locked/new/deeper/made"))).toBe(LOCKED);
      });

      it("in the home, is called the home folder, through a link too", async () => {
        const sentence = "Your home folder is read-only, so nothing could be put into it.";
        await fs.symlink(".", join(home, "way"));
        await fs.chmod(home, 0o555);

        expect(await saidBy(() => packing("made"))).toBe(sentence);
        expect(await saidBy(() => packing("way/made"))).toBe(sentence);
      });

      it("in a link to it, has the name of the link", async () => {
        await fs.symlink("locked", join(home, "way"));

        expect(await saidBy(() => packing("way/made"))).toBe(
          'The folder "way" is read-only, so nothing could be put into it.',
        );
      });

      it("isn't called read-only when it is one that nobody can enter", async () => {
        await fs.mkdir(join(home, "no-entry", "sub"), { recursive: true });
        await fs.chmod(join(home, "no-entry"), 0o666);

        expect(await saidBy(() => packing("no-entry/made"))).toMatch(/^EACCES: permission denied/);
        expect(await saidBy(() => packing("no-entry/new/made"))).toMatch(/^EACCES: permission denied/);
        expect(logged.filter((line) => line.includes("read-only"))).toEqual([]);
      });

      it("over an archive that is there already, lets it be made anew", async () => {
        const made = join(home, "locked", "mine.txt");
        await packing("locked/mine.txt");

        expect(await fs.readFile(made, "utf8")).not.toBe("my words");
        expect(logged).toEqual([]);
      });
    });
  });

  it("follows no link, and leaves nothing behind when the archive can't be unpacked", async () => {
    await fs.mkdir(join(work, "outside"));
    await fs.writeFile(join(work, "outside", "o.txt"), "theirs");
    await fs.chmod(join(work, "outside"), 0o555);
    const closed = [folder("ro/", 0o555), file("ro/x.txt", "x"), link("ro/way", join(work, "outside"))];

    await expect(extract(closed)).rejects.toThrow(/^Refusing symlink entry/);
    await expect(extract([...closed, file("a", "a file"), file("a/b", "in it")])).rejects.toThrow(/tar/);

    expect(await contents(work)).toMatchObject({ "outside/": "555", "outside/o.txt": "644 theirs" });
    expect(await fs.readdir(home)).toEqual(["made.tar.gz"]);
  });

  it("never opens a private folder above a read-only one to others", async () => {
    const seen = new Set<string>();
    const real = jest.requireActual<typeof fs>("fs/promises");
    /** The modes of every folder called `priv` in the home, wherever it lies now. */
    const look = async (dir = home): Promise<void> => {
      for (const d of await real.readdir(dir, { withFileTypes: true }).catch(() => [])) {
        if (!d.isDirectory()) continue;
        if (d.name === "priv") seen.add(((await real.stat(join(dir, d.name))).mode & 0o777).toString(8));
        await look(join(dir, d.name));
      }
    };
    const spies = (["mkdir", "chmod", "rename"] as const).map((name) => {
      const call = real[name] as (...args: unknown[]) => Promise<unknown>;
      return jest.spyOn(real, name).mockImplementation((async (...args: unknown[]) => {
        const answer = await call(...args);
        await look();
        return answer;
      }) as never);
    });
    try {
      const entries = [folder("priv/", 0o700), folder("priv/ro/", 0o555), file("priv/ro/r.txt", "r")];
      expect(await extract(entries)).toEqual({ "priv/": "700", "priv/ro/": "555", "priv/ro/r.txt": "644 r" });
    } finally {
      for (const spy of spies) spy.mockRestore();
    }
    expect([...seen]).toEqual(["700"]);
  });

  it("unpacks for a restore as it always did: it isn't asked for the modes", async () => {
    await fs.writeFile(join(home, "made.tar.gz"), tarball([folder("ro/", 0o555), file("ro/x.txt", "x")]));
    const staged = service.stageTarExtraction({
      root: "home",
      destVirtual: "",
      tmpVirtual: ".staged",
      archiveAbs: join(home, "made.tar.gz"),
      flavour: "targz",
      keepLinks: true,
    });

    if (isGnu) {
      expect((await staged).folderModes.size).toBe(0);
      expect(await contents(join(home, ".staged"))).toEqual({ "ro/": "555", "ro/x.txt": "644 x" });
    } else {
      await expect(staged).rejects.toThrow(/Permission denied/);
      expect(await fs.readdir(home)).toEqual(["made.tar.gz"]);
    }
  });
});
