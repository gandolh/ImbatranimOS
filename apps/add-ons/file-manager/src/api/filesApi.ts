import { decodeFileText, type SystemHandle, type SystemHttp } from "@imbatranim/ui";
import type { FsEntry } from "../types";

export async function listDirectory(http: SystemHttp, root: string, path: string): Promise<FsEntry[]> {
  const res = await http.get<FsEntry[]>("/files", { params: { root, path } });
  return res.data;
}

/** The text of a file. The server's text has lost the bytes that are not UTF-8, so an old file is read again as bytes. */
export async function readContent(
  { http, fs }: Pick<SystemHandle, "http" | "fs">,
  root: string,
  path: string,
): Promise<{ path: string; content: string }> {
  const res = await http.get<{ path: string; content: string; utf8?: boolean }>("/files/content", {
    params: { root, path },
  });
  const { content, utf8 = true } = res.data;
  if (utf8) return { path: res.data.path, content };
  const bytes = await fs.read(root, path).catch(() => null);
  return { path: res.data.path, content: bytes === null ? content : decodeFileText(bytes).text };
}

export async function createDirectory(http: SystemHttp, root: string, path: string): Promise<FsEntry> {
  const res = await http.post<FsEntry>("/files/directory", { root, path });
  return res.data;
}

export async function moveEntry(http: SystemHttp, root: string, from: string, to: string): Promise<FsEntry> {
  const res = await http.post<FsEntry>("/files/move", { root, from, to });
  return res.data;
}

/** `numbered` takes the first free name from `to` on, such as `notes (2).txt`. */
export async function copyEntry(
  http: SystemHttp,
  root: string,
  from: string,
  to: string,
  numbered = false,
): Promise<FsEntry> {
  const res = await http.post<FsEntry>("/files/copy", { root, from, to, ...(numbered ? { numbered } : {}) });
  return res.data;
}

export async function deleteEntry(http: SystemHttp, root: string, path: string, toTrash = false): Promise<void> {
  await http.delete("/files", {
    params: { root, path, ...(toTrash ? { trash: "1" } : {}) },
  });
}

/** Sends a file. One of that name goes to the Trash, on the home root; it may have appeared since the last listing. */
export async function uploadFile(http: SystemHttp, root: string, path: string, file: File): Promise<FsEntry> {
  const formData = new FormData();
  formData.append("root", root);
  formData.append("path", path);
  formData.append("replaced", "trash");
  formData.append("file", file);
  const res = await http.post<FsEntry>("/files/upload", formData, {
    headers: { "Content-Type": "multipart/form-data" },
  });
  return res.data;
}

export type TrashEntry = {
  id: string;
  name: string;
  originalPath: string;
  deletedAt: string;
  isDirectory: boolean;
  sizeBytes: number;
};

export async function listTrash(http: SystemHttp): Promise<TrashEntry[]> {
  const res = await http.get<TrashEntry[]>("/files/trash");
  return res.data;
}

export async function restoreFromTrash(http: SystemHttp, id: string): Promise<{ path: string }> {
  const res = await http.post<{ path: string }>("/files/trash/restore", { id });
  return res.data;
}

export async function deleteFromTrash(http: SystemHttp, id: string): Promise<void> {
  await http.post("/files/trash/remove", { id });
}

export async function emptyTrash(http: SystemHttp): Promise<{ removed: number }> {
  const res = await http.delete<{ removed: number }>("/files/trash");
  return res.data;
}

export type SearchHit = {
  name: string;
  path: string;
  type: "file" | "directory";
};

export type SearchResponse = {
  items: SearchHit[];
  truncated: boolean;
};

export async function searchFiles(
  http: SystemHttp,
  root: string,
  query: string,
  opts: { path?: string; content?: boolean } = {},
): Promise<SearchResponse> {
  const res = await http.get<SearchResponse>("/files/search", {
    params: {
      root,
      query,
      ...(opts.path ? { path: opts.path } : {}),
      ...(opts.content ? { content: 1 } : {}),
    },
  });
  return res.data;
}
