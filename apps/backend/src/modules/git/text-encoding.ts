import { isUtf8 } from "buffer";

const old = new TextDecoder("windows-1250");

/**
 * The text of what git wrote. Bytes that are not UTF-8 and have no NUL are read as
 * windows-1250, the old encoding of Romanian Windows, as the desktop's editors do. It
 * has one character for each of the 256 bytes. Any other bytes that are not UTF-8 are a
 * program's file or UTF-16, and give a text with replacement signs.
 */
export function decodeText(bytes: Buffer): string {
  return isUtf8(bytes) || bytes.includes(0) ? bytes.toString("utf8") : old.decode(bytes);
}
