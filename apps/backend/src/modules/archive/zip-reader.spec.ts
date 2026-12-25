import { mkdtempSync, rmSync, writeFileSync } from "fs";
import { tmpdir } from "os";
import { join } from "path";
import { zipFile } from "./testing";
import { openZipEntry, readZipDirectory, ZipFormatError } from "./zip-reader";
import { ZipWriter } from "./zip-writer";

const collect = async (stream: NodeJS.ReadableStream) => {
  const chunks: Buffer[] = [];
  for await (const c of stream) chunks.push(c as Buffer);
  return Buffer.concat(chunks);
};

describe("zip-reader", () => {
  let work: string;
  beforeEach(() => {
    work = mkdtempSync(join(tmpdir(), "zip-reader-"));
  });
  afterEach(() => rmSync(work, { recursive: true, force: true }));

  it("reads the directory off disk and streams each entry back", async () => {
    const body = Buffer.from("line\n".repeat(20_000));
    writeFileSync(join(work, "a.txt"), body);
    writeFileSync(join(work, "e.txt"), "");
    const writer = new ZipWriter(join(work, "x.zip"));
    await writer.addFile("dir/a.txt", join(work, "a.txt"), new Date(2026, 10, 24, 10, 20, 30));
    await writer.addFile("dir/ţ.txt", join(work, "e.txt"), new Date(2026, 10, 24));
    await writer.finish();

    const { entries, declared } = await readZipDirectory(join(work, "x.zip"), 100);
    expect(declared).toBe(2);
    expect(entries.map((e) => [e.name, e.size, e.method])).toEqual([
      ["dir/a.txt", body.length, 8],
      ["dir/ţ.txt", 0, 8],
    ]);
    const [a, empty] = entries as [(typeof entries)[0], (typeof entries)[0]];
    expect((await collect(await openZipEntry(join(work, "x.zip"), a))).equals(body)).toBe(true);
    expect((await collect(await openZipEntry(join(work, "x.zip"), empty))).length).toBe(0);
  });

  it("refuses a file that is not a zip", async () => {
    writeFileSync(join(work, "no.zip"), "not a zip at all");
    await expect(readZipDirectory(join(work, "no.zip"), 100)).rejects.toBeInstanceOf(ZipFormatError);
  });

  it("says which entries were made on Windows, by the upper byte of the version that made them", async () => {
    const windows: number[] = [];
    for (let madeOn = 0; madeOn < 256; madeOn++) {
      writeFileSync(join(work, "x.zip"), zipFile(madeOn, [["a.txt", "x"]]));
      const { entries } = await readZipDirectory(join(work, "x.zip"), 100);
      if (entries[0]?.madeOnWindows) windows.push(madeOn);
    }
    expect(windows).toEqual([0, 10, 11, 14]);
  });

  it.each([true, false])("reads a name by its bytes, when the entry says it is UTF-8: %s", async (saysUtf8) => {
    const stored: [bytes: number[], name: string, isUtf8: boolean][] = [
      [[0x61, 0x2e, 0x74, 0x78, 0x74], "a.txt", true],
      [[0xc5, 0xa3, 0x2e, 0x74, 0x78, 0x74], "ţ.txt", true],
      [[0xef, 0xbb, 0xbf, 0x61], "\ufeffa", true],
      [[0x63, 0x61, 0x66, 0xe9], "café", false],
      // One letter too many, in a form that UTF-8 forbids for it, and half a letter.
      [[0xc0, 0xaf], "À¯", false],
      [[0xc5, 0xa3, 0xc5], "Å£Å", false],
    ];
    const files = stored.map(([bytes]): [Buffer, string] => [Buffer.from(bytes), "x"]);
    writeFileSync(join(work, "x.zip"), zipFile(0, files, saysUtf8));

    const { entries } = await readZipDirectory(join(work, "x.zip"), 100);

    expect(entries.map((e) => [e.name, e.nameIsUtf8])).toEqual(stored.map(([, name, isUtf8]) => [name, isUtf8]));
  });

  it("refuses a directory that is cut off between that field's two bytes", async () => {
    const whole = zipFile(0, [["a.txt", "x"]]);
    const cut = Buffer.concat([whole.subarray(0, whole.indexOf("PK\x01\x02") + 5), whole.subarray(-22)]);
    cut.writeUInt32LE(5, cut.length - 10);
    writeFileSync(join(work, "x.zip"), cut);

    await expect(readZipDirectory(join(work, "x.zip"), 100)).rejects.toThrow(
      new ZipFormatError("Corrupt zip central directory"),
    );
  });
});
