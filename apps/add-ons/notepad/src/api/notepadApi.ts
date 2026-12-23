import { FileConflictError, type SystemHttp } from "@imbatranim/ui";
import type { NoteEntry, NoteFile } from "../types";
import type { NotepadRoot } from "../lib/notepadRoot";
import { BOM, fromBoxText, lineEndingOf, toBoxText, type LineEnding } from "../lib/lineEndings";

export async function fetchNotes(http: SystemHttp, root: NotepadRoot, path: string = ""): Promise<NoteEntry[]> {
  const res = await http.get<NoteEntry[]>("/files", { params: { root, path } });
  return res.data;
}

export async function readFile(http: SystemHttp, root: NotepadRoot, path: string): Promise<NoteFile> {
  const res = await http.get<{ path: string; content: string; version?: string; utf8?: boolean }>("/files/content", {
    params: { root, path },
  });
  const { content } = res.data;
  const bom = content.startsWith(BOM);
  return {
    path: res.data.path,
    content: toBoxText(bom ? content.slice(1) : content),
    bom,
    version: res.data.version ?? null,
    // An older server does not say, and it is taken to be text.
    utf8: res.data.utf8 ?? true,
    eol: lineEndingOf(content),
  };
}

export async function createFile(
  http: SystemHttp,
  root: NotepadRoot,
  path: string,
  content: string = "",
): Promise<NoteFile> {
  const res = await http.put<NoteEntry>("/files/content", { root, path, content });
  return { path: res.data.path, content, version: res.data.version ?? null, utf8: true, eol: "\n", bom: false };
}

export async function updateFile(
  http: SystemHttp,
  root: NotepadRoot,
  path: string,
  content: string,
  eol: LineEnding,
  bom: boolean,
  expected?: string,
): Promise<NoteFile> {
  try {
    const onDisk = (bom ? BOM : "") + fromBoxText(content, eol);
    const res = await http.put<NoteEntry>("/files/content", { root, path, content: onDisk, expected });
    return { path: res.data.path, content, version: res.data.version ?? null, utf8: true, eol, bom };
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
