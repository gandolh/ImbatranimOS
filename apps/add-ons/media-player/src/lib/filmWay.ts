import { extensionOf, type MediaKind } from "../api/listDir";

/** Safari on an iPhone has no Media Source Extensions: every file stays with the browser's own player there. */
function canRewrap(): boolean {
  return typeof MediaSource !== "undefined";
}

/**
 * Whether a file is rewrapped in the tab without asking the browser's own player. Only an MKV is: a browser opens one and
 * then plays it without its sound or its picture, and reports no error.
 */
export function isRewrappedFirst(path: string, kind: MediaKind): boolean {
  return kind === "video" && extensionOf(path) === "mkv" && canRewrap();
}

/** Whether a file that the browser's own player gave up on is tried the other way. A cut connection is no reason to. */
export function isRewrappedAfter(error: Pick<MediaError, "code"> | null, kind: MediaKind): boolean {
  return kind === "video" && error?.code === MediaError.MEDIA_ERR_SRC_NOT_SUPPORTED && canRewrap();
}
