import type { FsEntry } from "../api/types";

/** A file this small is quicker to show than to shrink. */
const MIN_BYTES = 64 * 1024;

/** Where the machine's small version of a picture is, given its download address; null for one that is shown itself. */
export function thumbnailUrl(downloadUrl: string, entry: FsEntry): string | null {
  if (entry.size < MIN_BYTES || /\.(svg|gif)$/i.test(entry.name)) return null;
  const [api, file] = downloadUrl.split("/files/download?");
  return file === undefined ? null : `${api}/thumbnails?${file}`;
}
