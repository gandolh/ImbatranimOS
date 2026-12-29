import { extensionOf } from "../api/listDir";

type MediaFault = Pick<MediaError, "code">;

export function describeMediaError(error: MediaFault | null): string {
  if (!error) return "This file could not be played.";
  switch (error.code) {
    case MediaError.MEDIA_ERR_ABORTED:
      return "Playback was aborted.";
    case MediaError.MEDIA_ERR_NETWORK:
      return "A network error interrupted playback.";
    case MediaError.MEDIA_ERR_DECODE:
      return "This file is corrupt or uses an encoding this browser can't decode.";
    case MediaError.MEDIA_ERR_SRC_NOT_SUPPORTED:
      return "This browser can't play this file format.";
    default:
      return "This file could not be played.";
  }
}

const CODEC_INSIDE =
  "The container is supported, so it is the codec inside that this browser lacks. H.265/HEVC is the usual one.";

export function codecHint(path: string): string {
  switch (extensionOf(path)) {
    case "mkv":
      return "Matroska can carry any codec; browsers decode only a few of them (VP8/VP9, AV1, and H.264 in some builds).";
    case "mov":
    case "m4v":
    case "mp4":
      return CODEC_INSIDE;
    case "flac":
    case "opus":
    case "oga":
      return "Support for this audio format varies between browser builds.";
    default:
      return "";
  }
}

export type MediaReport = { message: string; hint: string };

export function mediaErrorReport(error: MediaFault | null, path: string, name: string): MediaReport {
  const hint = error && error.code !== MediaError.MEDIA_ERR_NETWORK ? codecHint(path) : "";
  return { message: `${name}. ${describeMediaError(error)}`, hint };
}

/** A film whose picture is HEVC, on a device that can't decode it, whatever container it came in. */
export function lacksHevcReport(name: string): MediaReport {
  return {
    message: `${name}. ${describeMediaError({ code: MediaError.MEDIA_ERR_SRC_NOT_SUPPORTED })}`,
    hint: CODEC_INSIDE,
  };
}
