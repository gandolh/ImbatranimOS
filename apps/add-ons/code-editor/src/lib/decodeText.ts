const strict = new TextDecoder("utf-8", { fatal: true, ignoreBOM: true });
const lossy = new TextDecoder("utf-8", { ignoreBOM: true });

export const BOM = "\uFEFF";

/**
 * The text of a file, with its byte order mark if it has one. Bytes that are not
 * UTF-8 still give a text to read, but saving it would damage the file.
 */
export function decodeText(bytes: ArrayBuffer | Uint8Array): { text: string; utf8: boolean } {
  try {
    return { text: strict.decode(bytes), utf8: true };
  } catch {
    return { text: lossy.decode(bytes), utf8: false };
  }
}
