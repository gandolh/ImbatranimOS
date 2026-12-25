import { isUtf8 } from "buffer";

const old = new TextDecoder("windows-1250");
const bytesOfOld = new Map(
  Array.from(old.decode(Uint8Array.from({ length: 256 }, (_, byte) => byte)), (letter, byte) => [letter, byte]),
);

/**
 * Whether what git wrote is read as windows-1250, the old encoding of Romanian Windows,
 * as the desktop's editors do: the bytes are not UTF-8 and have no NUL. Any other bytes
 * that are not UTF-8 are a program's file or UTF-16.
 */
export function isOldText(bytes: Buffer): boolean {
  return !isUtf8(bytes) && !bytes.includes(0);
}

/**
 * The text of what git wrote. windows-1250 has one character for each of the 256 bytes,
 * so that text can be turned back. A program's file gives one with replacement signs.
 */
export function decodeText(bytes: Buffer): string {
  return isOldText(bytes) ? old.decode(bytes) : bytes.toString("utf8");
}

/** The windows-1250 bytes that {@link decodeText} gives this text for, or null when a letter of it is not among them. */
export function encodeOldText(text: string): Buffer | null {
  const bytes = Array.from(text, (letter) => bytesOfOld.get(letter));
  return bytes.includes(undefined) ? null : Buffer.from(bytes as number[]);
}

/**
 * A diff in its parts, one for each file, since each file has an encoding of its own. In
 * a file's part every line of its content starts with a sign, so none starts like these.
 */
export function splitDiff(diff: Buffer): Buffer[] {
  return diff
    .toString("latin1")
    .split(/(?<=^|\n)(?=diff --|\* Unmerged path )/)
    .map((part) => Buffer.from(part, "latin1"));
}
