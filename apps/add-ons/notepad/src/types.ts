import type { LineEnding } from "./lib/lineEndings";
export type NoteEntry = {
  name: string;
  path: string;
  type: "file" | "directory";
  version?: string;
};

export type NoteFile = {
  path: string;
  content: string;
  version: string | null;
  /** False when the bytes on disk are not UTF-8 text: `content` then has replacement characters in it. */
  utf8: boolean;
  /** How the file ends its lines; `content` always has Unix ones. */
  eol: LineEnding;
  /** Whether the file starts with a byte order mark; `content` never has it. */
  bom: boolean;
};
