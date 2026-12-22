import { gzipSync } from "zlib";

export interface PackedEntry {
  name: string;
  type: "file" | "folder" | "link" | "second name" | "pipe";
  target?: string;
  content?: Buffer;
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
  owner = "",
  time = 1_766_000_000n,
}: Block): Buffer {
  const header = Buffer.alloc(512);
  const octal = (value: number, at: number, length: number) =>
    header.write(value.toString(8).padStart(length - 1, "0"), at);
  header.write(name.slice(0, LONGEST_NAME_IN_A_HEADER), 0);
  octal(type === "folder" ? 0o755 : 0o644, 100, 8);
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
