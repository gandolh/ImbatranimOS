import * as fs from "fs/promises";
import * as os from "os";
import { join } from "path";
import { FilesService } from "../files/files.service";
import { ArchiveService } from "./archive.service";
import { filesBelow, zipFile } from "./testing";

type Packed = Parameters<typeof zipFile>[1];

const MADE_ON_UNIX = 3;
const OLD = "an old version, and longer. ".repeat(20_000);
const NEW = "the new one";
/** So many that what comes before them is on the disk before what comes after them. */
const SIXTY: Packed = Array.from({ length: 60 }, (_, i) => [`a-${i}.txt`, "between"]);

describe("Extract — a zip with several entries for one path", () => {
  let home: string;
  const prevRoot = process.env.FILES_ROOT;

  beforeEach(async () => {
    home = await fs.mkdtemp(join(os.tmpdir(), "imb-zip-twice-"));
    process.env.FILES_ROOT = home;
  });

  afterEach(async () => {
    if (prevRoot === undefined) delete process.env.FILES_ROOT;
    else process.env.FILES_ROOT = prevRoot;
    delete process.env.ARCHIVE_MAX_ENTRIES;
    delete process.env.ARCHIVE_MAX_TOTAL_BYTES;
    await fs.chmod(home, 0o755);
    await fs.rm(home, { recursive: true, force: true });
  });

  /** Unpack the zip into `out`: each file there and what is in it. */
  const unpack = async (files: Packed, chosen?: string[]): Promise<Record<string, string>> => {
    await fs.writeFile(join(home, "made.zip"), zipFile(MADE_ON_UNIX, files));
    await new ArchiveService(new FilesService()).extract("home", "made.zip", "out", chosen);
    const names = await filesBelow(join(home, "out"));
    const texts = await Promise.all(names.map((name) => fs.readFile(join(home, "out", name), "utf8")));
    return Object.fromEntries(names.map((name, i) => [name, texts[i]]));
  };

  it("unpacks the later one of two with the same name", async () => {
    const files: Packed = [
      ["a.txt", OLD],
      ["b.txt", "b"],
      ["a.txt", NEW],
    ];

    expect(await unpack(files)).toEqual({ "a.txt": NEW, "b.txt": "b" });
  });

  it("unpacks the later one of two whose name is stored in UTF-8 and in latin1", async () => {
    const files: Packed = [
      ["ñandú.txt", OLD],
      [Buffer.from("ñandú.txt", "latin1"), NEW],
    ];

    expect(await unpack(files)).toEqual({ "ñandú.txt": NEW });
  });

  it("unpacks the later one of two whose names are spelled in two ways, whole and alone", async () => {
    const all = Array.from({ length: 20 }, (_, i) => `${i}.txt`);
    const files = all.flatMap((name): Packed => [
      [name, OLD],
      [`./${name}`, NEW],
    ]);

    expect(await unpack(files)).toEqual(Object.fromEntries(all.map((name) => [name, NEW])));
  });

  it("unpacks the last one when its spelling comes first and last", async () => {
    const files: Packed = [
      ["in/a.txt", OLD],
      ["in//./a.txt", `${OLD}again`],
      ["in/a.txt", NEW],
    ];

    expect(await unpack(files)).toEqual({ "in/a.txt": NEW });
  });

  it("makes a folder once that comes twice", async () => {
    const files: Packed = [
      ["in/", ""],
      ["./in/", ""],
      ["in/a.txt", NEW],
    ];

    expect(await unpack(files)).toEqual({ "in/a.txt": NEW });
  });

  it.each<[string, Packed]>([
    [
      "a file, then a folder",
      [
        ["a", OLD],
        ["a/", ""],
      ],
    ],
    [
      "a folder, then a file",
      [
        ["a/", ""],
        ["a", OLD],
      ],
    ],
    [
      "a file, then a file in a folder of that name",
      [
        ["a", OLD],
        ["a/b.txt", NEW],
      ],
    ],
    [
      "a file, a folder and a newer file",
      [
        ["a", OLD],
        ["a/", ""],
        ["./a", NEW],
      ],
    ],
    ["a file, then a folder far behind it", [["a", NEW], ...SIXTY, ["a/", ""]]],
    ["a file, then a file in a folder of that name far behind it", [["a", NEW], ...SIXTY, ["a/b.txt", NEW]]],
    ["a file, then a file two folders below that name far behind it", [["a", NEW], ...SIXTY, ["a/b/c.txt", NEW]]],
  ])("refuses one path for %s, and leaves nothing of the zip", async (_, files) => {
    await fs.mkdir(join(home, "out"));
    await fs.writeFile(join(home, "out/mine.txt"), "mine");

    const refusal = { status: 400, message: "Corrupt or unreadable zip archive" };

    for (let time = 0; time < 20; time++) {
      await expect(unpack(files)).rejects.toMatchObject(refusal);

      expect(await filesBelow(home)).toEqual(["made.zip", "out/mine.txt"]);
    }

    // The files would be unpacked in the home first and moved to `out` after that. Here not one can be.
    await fs.chmod(home, 0o555);
    await expect(unpack(files)).rejects.toMatchObject(refusal);
  });

  it("unpacks the one that is chosen where one path is a file and a folder", async () => {
    expect(await unpack([["a", NEW], ...SIXTY, ["a/", ""]], ["a"])).toEqual({ a: NEW });
    await fs.rm(join(home, "out"), { recursive: true });
    expect(await unpack([["a", OLD], ...SIXTY, ["a/b.txt", NEW]], ["a/b.txt"])).toEqual({ "a/b.txt": NEW });
  });

  it("takes names that only begin alike", async () => {
    const files: Packed = [
      ["a/", ""],
      ["a-b", "1"],
      ["a.txt", "2"],
      ["a/b", "3"],
      ["a/b-c/d", "4"],
      ["ab/a", "5"],
    ];

    expect(await unpack(files)).toEqual({ "a-b": "1", "a.txt": "2", "a/b": "3", "a/b-c/d": "4", "ab/a": "5" });
  });

  it("unpacks the chosen one when only one of them is chosen", async () => {
    const files: Packed = [
      ["a.txt", "the first"],
      ["./a.txt", NEW],
    ];

    expect(await unpack(files, ["a.txt"])).toEqual({ "a.txt": "the first" });
    expect(await unpack(files, ["./a.txt"])).toEqual({ "a.txt": NEW });
    expect(await unpack(files, ["./a.txt", "a.txt"])).toEqual({ "a.txt": NEW });
  });

  it("leaves the files that the zip doesn't name as they were", async () => {
    await fs.mkdir(join(home, "out/in"), { recursive: true });
    await fs.writeFile(join(home, "out/in/mine.txt"), "mine");
    await fs.writeFile(join(home, "out/b.txt"), "mine too");

    const files: Packed = [
      ["in/a.txt", OLD],
      ["./in/a.txt", NEW],
    ];

    expect(await unpack(files)).toEqual({ "b.txt": "mine too", "in/a.txt": NEW, "in/mine.txt": "mine" });
  });

  it("counts every entry and every size against the limits, those it leaves out too", async () => {
    const files: Packed = [
      ["a.txt", "x".repeat(600)],
      ["./a.txt", "y".repeat(600)],
    ];

    process.env.ARCHIVE_MAX_TOTAL_BYTES = "1000";
    await expect(unpack(files)).rejects.toThrow("Archive uncompresses past the size cap (max 1000 bytes)");
    delete process.env.ARCHIVE_MAX_TOTAL_BYTES;
    process.env.ARCHIVE_MAX_ENTRIES = "1";
    await expect(unpack(files)).rejects.toThrow("Archive has too many entries (max 1)");
  });
});
