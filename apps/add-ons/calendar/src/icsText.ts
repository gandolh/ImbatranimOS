import { BOM, decodeFileText } from "@imbatranim/ui";

const TAB = 9;
const LF = 10;
const CR = 13;
const SPACE = 32;

/** The bytes with every folded line made whole: a line break and the space or tab after it go. */
function unfolded(bytes: Uint8Array): Uint8Array {
  const kept: number[] = [];
  for (let i = 0; i < bytes.length; i++) {
    const lineBreak = bytes[i] === CR && bytes[i + 1] === LF ? i + 1 : i;
    const next = bytes[lineBreak + 1];
    if (bytes[lineBreak] === LF && (next === SPACE || next === TAB)) i = lineBreak + 1;
    else kept.push(bytes[i]);
  }
  return Uint8Array.from(kept);
}

/**
 * The text of a calendar file, without a byte order mark. Some programs cut a long line in the middle of a
 * UTF-8 letter, so a file counts as an old one only when its whole lines aren't UTF-8 either.
 */
export function icsText(bytes: ArrayBuffer): string {
  const asItIs = decodeFileText(bytes);
  const { text } = asItIs.encoding === "utf-8" ? asItIs : decodeFileText(unfolded(new Uint8Array(bytes)));
  return text.startsWith(BOM) ? text.slice(1) : text;
}
