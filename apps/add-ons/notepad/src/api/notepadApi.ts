import {
  decodeFileText,
  encodeFileText,
  fileName,
  FileConflictError,
  toOldLetters,
  type FileEncoding,
  type SystemHandle,
  type SystemHttp,
} from "@imbatranim/ui";
import type { NoteEntry, NoteFile } from "../types";
import type { NotepadRoot } from "../lib/notepadRoot";
import { BOM, fromBoxText, lineEndingOf, toBoxText, type LineEnding } from "../lib/lineEndings";

export async function fetchNotes(http: SystemHttp, root: NotepadRoot, path: string = ""): Promise<NoteEntry[]> {
  const res = await http.get<NoteEntry[]>("/files", { params: { root, path } });
  return res.data;
}

function fromDisk(path: string, text: string, version: string | null, encoding: FileEncoding | null): NoteFile {
  const bom = text.startsWith(BOM);
  return {
    path,
    content: toBoxText(bom ? text.slice(1) : text),
    bom,
    version,
    encoding,
    eol: lineEndingOf(text),
  };
}

type Files = Pick<SystemHandle, "http" | "fs">;

export async function readFile({ http, fs }: Files, root: NotepadRoot, path: string): Promise<NoteFile> {
  const res = await http.get<{ path: string; content: string; version?: string; utf8?: boolean }>("/files/content", {
    params: { root, path },
  });
  // An older server does not say, and it is taken to be text.
  if (res.data.utf8 ?? true) return fromDisk(res.data.path, res.data.content, res.data.version ?? null, "utf-8");
  // The server's text has lost the bytes it could not read.
  const { bytes, version } = await fs.readWithVersion(root, path);
  const { text, encoding } = decodeFileText(bytes);
  return fromDisk(res.data.path, text, version, encoding);
}

export async function createFile(
  http: SystemHttp,
  root: NotepadRoot,
  path: string,
  content: string = "",
): Promise<NoteFile> {
  const res = await http.put<NoteEntry>("/files/content", { root, path, content });
  return { path: res.data.path, content, version: res.data.version ?? null, encoding: "utf-8", eol: "\n", bom: false };
}

/** `missing` names a character that the file's old encoding lacks: the file is UTF-8 from this save on. */
export async function updateFile(
  { http, fs }: Files,
  root: NotepadRoot,
  path: string,
  content: string,
  eol: LineEnding,
  bom: boolean,
  encoding: FileEncoding,
  expected?: string,
): Promise<NoteFile & { missing: string | null }> {
  try {
    const onDisk = (bom ? BOM : "") + fromBoxText(content, eol);
    if (encoding === "utf-8") {
      const res = await http.put<NoteEntry>("/files/content", { root, path, content: onDisk, expected });
      return {
        path: res.data.path,
        content,
        version: res.data.version ?? null,
        encoding,
        eol,
        bom,
        missing: null,
      };
    }
    const out = encodeFileText(onDisk, encoding);
    const { version } = await fs.upload(root, path, out.bytes, fileName(path), { expected });
    return {
      path,
      content: out.encoding === "windows-1250" ? toOldLetters(content) : content,
      version,
      encoding: out.encoding,
      eol,
      bom,
      missing: out.missing,
    };
  } catch (err) {
    const response = (err as { response?: { status?: number; data?: { current?: unknown } } }).response;
    if (response?.status === 409) {
      const current = response.data?.current;
      throw new FileConflictError(typeof current === "string" ? current : null);
    }
    throw err;
  }
}

export async function deleteFile(http: SystemHttp, root: NotepadRoot, path: string): Promise<void> {
  await http.delete("/files", { params: { root, path } });
}

export async function createDirectory(http: SystemHttp, root: NotepadRoot, path: string): Promise<void> {
  await http.post("/files/directory", { root, path });
}

export async function deleteDirectory(http: SystemHttp, root: NotepadRoot, path: string): Promise<void> {
  await http.delete("/files", { params: { root, path } });
}

export async function notesRootHasFiles(_http: SystemHttp): Promise<boolean> {
  return false;
}
