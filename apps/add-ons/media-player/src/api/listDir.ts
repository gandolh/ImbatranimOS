import type { SystemHttp } from "@imbatranim/ui";

type FsEntry = {
  name: string;
  path: string;
  type: "file" | "directory";
  size: number;
  modifiedAt: string;
};

export type MediaKind = "audio" | "video";

export type Track = {
  path: string;
  name: string;
  kind: MediaKind;
};

export const AUDIO_EXTENSIONS = ["mp3", "wav", "ogg", "oga", "flac", "m4a", "aac", "opus"];
export const VIDEO_EXTENSIONS = ["mp4", "webm", "ogv", "mov", "m4v", "mkv"];

export const MEDIA_EXTENSIONS = [...AUDIO_EXTENSIONS, ...VIDEO_EXTENSIONS];

export function extensionOf(path: string): string {
  const name = path.split("/").pop() ?? "";
  const dot = name.lastIndexOf(".");
  return dot === -1 ? "" : name.slice(dot + 1).toLowerCase();
}

export function mediaKind(path: string): MediaKind | null {
  const ext = extensionOf(path);
  if (AUDIO_EXTENSIONS.includes(ext)) return "audio";
  if (VIDEO_EXTENSIONS.includes(ext)) return "video";
  return null;
}

export function parentDir(path: string): string {
  const parts = path.split("/").filter(Boolean);
  parts.pop();
  return parts.join("/");
}

export type FolderContents = {
  tracks: Track[];
  siblings: string[];
};

export async function listFolder(http: SystemHttp, root: string, path: string): Promise<FolderContents> {
  const folder = parentDir(path);
  const res = await http.get<FsEntry[]>("/files", { params: { root, path: folder } });
  const tracks: Track[] = [];
  const siblings: string[] = [];
  for (const entry of res.data) {
    if (entry.type !== "file") continue;
    const kind = mediaKind(entry.path);
    if (kind) tracks.push({ path: entry.path, name: entry.name, kind });
    else siblings.push(entry.path);
  }
  tracks.sort((a, b) => a.name.localeCompare(b.name));
  return { tracks, siblings };
}
