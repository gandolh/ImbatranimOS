import type { SystemHttp } from "@imbatranim/ui";

export const MAX_RANGE_BYTES = 64 * 1024;

export async function readRange(
  http: SystemHttp,
  root: string,
  path: string,
  start: number,
  length: number,
  signal?: AbortSignal,
): Promise<Uint8Array> {
  const count = Math.max(0, Math.min(Math.floor(length), MAX_RANGE_BYTES));
  const from = Math.max(0, Math.floor(start));
  if (count === 0) return new Uint8Array(0);
  const res = await http.get<ArrayBuffer>("/files/download", {
    params: { root, path },
    headers: { Range: `bytes=${from}-${from + count - 1}` },
    responseType: "arraybuffer",
    signal,
  });
  const body = new Uint8Array(res.data);
  const window = res.status === 206 ? body : body.subarray(from, from + count);
  return window.length > count ? window.subarray(0, count) : window;
}
