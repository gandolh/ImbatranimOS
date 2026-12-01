import type { SystemHttp } from "@imbatranim/ui";
import type { FsEntry } from "./types";

export async function listDir(http: SystemHttp, root: string, path: string): Promise<FsEntry[]> {
  const res = await http.get<FsEntry[]>("/files", { params: { root, path } });
  return res.data;
}
