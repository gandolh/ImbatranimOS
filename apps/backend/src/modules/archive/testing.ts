import * as fs from "fs/promises";
import { join } from "path";
import { crc32, gzipSync } from "zlib";

export interface PackedEntry {
  name: string;
  type: "file" | "folder" | "link" | "second name" | "pipe";
  target?: string;
  content?: Buffer;
  /** 0755 for a folder and 0644 for the rest, when it isn't given. */
  mode?: number;
  owner?: string;
  /** In seconds. GNU tar prints one it can't write as a date as a bare number. */
  time?: bigint;
}

const TYPE_FLAGS = { file: "0", "second name": "1", link: "2", folder: "5", pipe: "6", "long name": "L" };
const LONGEST_NAME_IN_A_HEADER = 100;

type Block = Omit<PackedEntry, "type"> & { type: keyof typeof TYPE_FLAGS };

function block({
  name,
  type,
  target = "",
  content = Buffer.alloc(0),
  mode = type === "folder" ? 0o755 : 0o644,
  owner = "",
  time = 1_766_000_000n,
}: Block): Buffer {
  const header = Buffer.alloc(512);
  const octal = (value: number, at: number, length: number) =>
    header.write(value.toString(8).padStart(length - 1, "0"), at);
  header.write(name.slice(0, LONGEST_NAME_IN_A_HEADER), 0);
  octal(mode, 100, 8);
  octal(0, 108, 8);
  octal(0, 116, 8);
  octal(content.length, 124, 12);
  if (time < 0o77777777777n) octal(Number(time), 136, 12);
  else {
    // GNU's form for a number too large for eleven octal digits.
    header.writeUInt8(0x80, 136);
    header.writeBigUInt64BE(time, 140);
  }
  header.write(" ".repeat(8), 148);
  header.write(TYPE_FLAGS[type], 156);
  header.write(target, 157);
  header.write("ustar\0" + "00", 257);
  header.write(owner, 265);
  octal(
    header.reduce((sum, byte) => sum + byte, 0),
    148,
    7,
  );
  return Buffer.concat([header, content, Buffer.alloc((512 - (content.length % 512)) % 512)]);
}

/** A `.tar.gz` written by hand, for the entries no `tar` program writes. */
export function tarball(entries: PackedEntry[]): Buffer {
  const blocks = entries.flatMap((entry) =>
    entry.name.length > LONGEST_NAME_IN_A_HEADER
      ? [block({ name: "././@LongLink", type: "long name", content: Buffer.from(`${entry.name}\0`) }), block(entry)]
      : [block(entry)],
  );
  return gzipSync(Buffer.concat([...blocks, Buffer.alloc(1024)]));
}

/**
 * A zip written by hand, its files stored as they are. `madeOn` is the upper byte of "version made by": 0 for DOS and
 * Windows, 3 for Unix. A name may be given as the bytes to store. With `saysUtf8` each entry has the flag for a UTF-8
 * name, whatever its bytes are.
 */
export function zipFile(madeOn: number, files: [name: string | Buffer, text: string][], saysUtf8 = true): Buffer {
  const locals: Buffer[] = [];
  const directory: Buffer[] = [];
  let at = 0;
  for (const [given, text] of files) {
    const name = Buffer.from(given);
    const content = Buffer.from(text);
    // From "version needed" to the lengths, which the two headers have in common.
    const common = Buffer.alloc(26);
    common.writeUInt16LE(20, 0);
    if (saysUtf8) common.writeUInt16LE(0x0800, 2);
    common.writeUInt32LE(crc32(content), 10);
    common.writeUInt32LE(content.length, 14);
    common.writeUInt32LE(content.length, 18);
    common.writeUInt16LE(name.length, 22);
    const place = Buffer.alloc(14);
    place.writeUInt32LE(at, 10);
    const local = Buffer.concat([Buffer.from("PK\x03\x04"), common, name, content]);
    locals.push(local);
    directory.push(Buffer.from("PK\x01\x02"), Buffer.from([20, madeOn]), common, place, name);
    at += local.length;
  }
  const end = Buffer.alloc(22);
  end.write("PK\x05\x06");
  end.writeUInt16LE(files.length, 8);
  end.writeUInt16LE(files.length, 10);
  end.writeUInt32LE(Buffer.concat(directory).length, 12);
  end.writeUInt32LE(at, 16);
  return Buffer.concat([...locals, ...directory, end]);
}

/** Every file and link below `dir`, and every empty folder with a `/` at its end, by walking it: no link is followed. */
export async function filesBelow(dir: string): Promise<string[]> {
  const found: string[] = [];
  for (const entry of await fs.readdir(dir, { withFileTypes: true })) {
    if (!entry.isDirectory()) {
      found.push(entry.name);
      continue;
    }
    const inside = await filesBelow(join(dir, entry.name));
    found.push(...(inside.length === 0 ? [`${entry.name}/`] : inside.map((path) => `${entry.name}/${path}`)));
  }
  return found.sort();
}
