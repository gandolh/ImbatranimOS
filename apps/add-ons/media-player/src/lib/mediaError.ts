import { extensionOf } from "../api/listDir";

export function describeMediaError(error: MediaError | null): string {
  if (!error) return "This file could not be played.";
  switch (error.code) {
    case MediaError.MEDIA_ERR_ABORTED:
      return "Playback was aborted.";
    case MediaError.MEDIA_ERR_NETWORK:
      return "A network error interrupted playback.";
    case MediaError.MEDIA_ERR_DECODE:
      return "This file is corrupt or uses an encoding this browser can’t decode.";
    case MediaError.MEDIA_ERR_SRC_NOT_SUPPORTED:
      return "This browser can’t play this file format.";
    default:
      return "This file could not be played.";
  }
}

export function codecHint(path: string): string {
  switch (extensionOf(path)) {
    case "mkv":
      return "Matroska can carry any codec; browsers decode only a few of them (VP8/VP9, AV1, and H.264 in some builds).";
    case "mov":
    case "m4v":
    case "mp4":
      return "The container is supported, so it is the codec inside that this browser lacks — H.265/HEVC is the usual one.";
    case "flac":
    case "opus":
    case "oga":
      return "Support for this audio format varies between browser builds.";
    default:
      return "";
  }
}

export function mediaErrorReport(
  error: MediaError | null,
  path: string,
  name: string,
): { message: string; hint: string } {
  const hint = error && error.code !== MediaError.MEDIA_ERR_NETWORK ? codecHint(path) : "";
  return { message: `${name} — ${describeMediaError(error)}`, hint };
}
