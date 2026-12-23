export type LineEnding = "\n" | "\r\n";

/** The byte order mark, which is kept beside a text and never in the box. */
export const BOM = "\uFEFF";

/** The line ending most lines of a text have. A new or one-line file gets Unix ones. */
export function lineEndingOf(text: string): LineEnding {
  const windows = text.split("\r\n").length - 1;
  const all = text.split("\n").length - 1;
  return windows > all - windows ? "\r\n" : "\n";
}

/** The text as a text box holds it, which knows Unix line breaks only. */
export function toBoxText(text: string): string {
  return text.replace(/\r\n?/g, "\n");
}

export function fromBoxText(text: string, eol: LineEnding): string {
  return eol === "\n" ? text : text.replaceAll("\n", eol);
}
