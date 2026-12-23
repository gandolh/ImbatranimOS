import type { FileEncoding } from "@imbatranim/ui";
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
  /** How the bytes on disk are read and written; null for a file that must not be saved. */
  encoding: FileEncoding | null;
  /** How the file ends its lines; `content` always has Unix ones. */
  eol: LineEnding;
  /** Whether the file starts with a byte order mark; `content` never has it. */
  bom: boolean;
};
