/**
 * The text of a file, both ways: UTF-8, and windows-1250 for the old files of
 * Romanian Windows. windows-1250 has one character for each of the 256 bytes, so
 * whatever a file that isn't UTF-8 really holds goes there and back unchanged.
 */
export type FileEncoding = "utf-8" | "windows-1250";

export const BOM = "\uFEFF";

const strict = new TextDecoder("utf-8", { fatal: true, ignoreBOM: true });
const lossy = new TextDecoder("utf-8", { ignoreBOM: true });
const old = new TextDecoder("windows-1250");

/**
 * The text of a file, with its byte order mark if it has one. `encoding` is null
 * for bytes that are not UTF-8 and have a NUL: a program's file or UTF-16, which
 * gives a text to read and must never be saved.
 */
export function decodeFileText(bytes: ArrayBuffer | Uint8Array): { text: string; encoding: FileEncoding | null } {
  try {
    return { text: strict.decode(bytes), encoding: "utf-8" };
  } catch {
    const view = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
    if (view.includes(0)) return { text: lossy.decode(view), encoding: null };
    return { text: old.decode(view), encoding: "windows-1250" };
  }
}

const COMMA_BELOW = /[\u0218-\u021B]/g;
// windows-1250 has S and T with a cedilla, not with a comma below.
const CEDILLA: Record<string, string> = {
  "\u0218": "\u015E",
  "\u0219": "\u015F",
  "\u021A": "\u0162",
  "\u021B": "\u0163",
};

/** The text as a windows-1250 file holds it. Each letter keeps its place. */
export function toOldLetters(text: string): string {
  return text.replace(COMMA_BELOW, (letter) => CEDILLA[letter] ?? letter);
}

let byteOf: Map<string, number> | undefined;

/**
 * The bytes to write. A character that windows-1250 doesn't have turns the file
 * into UTF-8: `encoding` then says so, and `missing` is the first such character.
 */
export function encodeFileText(
  text: string,
  encoding: FileEncoding,
): { bytes: Uint8Array; encoding: FileEncoding; missing: string | null } {
  let missing: string | null = null;
  if (encoding === "windows-1250") {
    byteOf ??= new Map(
      [...old.decode(Uint8Array.from({ length: 256 }, (_, byte) => byte))].map((c, byte) => [c, byte]),
    );
    const bytes: number[] = [];
    for (const letter of text) {
      const byte = byteOf.get(toOldLetters(letter));
      if (byte === undefined) {
        missing = letter;
        break;
      }
      bytes.push(byte);
    }
    if (missing === null) return { bytes: Uint8Array.from(bytes), encoding, missing };
  }
  return { bytes: new TextEncoder().encode(text), encoding: "utf-8", missing };
}

export function savedAsUtf8Notice(missing: string): string {
  return `Saved as UTF-8: this file's old encoding has no “${missing}”.`;
}
