import type { VideoCodec } from "mediabunny";

/** From this many lines on, Chrome's `<video>` takes a film that names no colours for BT.709. Measured on 2026-12-27. */
const HD_LINES = 720;
/** Drawn as BT.601 by `<video>` at every size when they name no colours. */
const ALWAYS_BT601: readonly VideoCodec[] = ["vp9", "av1"];

/**
 * Names the colours of a film that says nothing about them, as Chrome's `<video>` guesses them. Media Source Extensions
 * take every such film for BT.709, so a small one would come out in slightly wrong colours. A film that names any of the
 * three stays as it is.
 */
export function withColours(config: VideoDecoderConfig, codec: VideoCodec): VideoDecoderConfig {
  const named = config.colorSpace;
  if (named?.primaries || named?.transfer || named?.matrix) return config;
  // The lines it is shown with: pixels that aren't square can make them more than the coded ones.
  const lines = config.displayAspectHeight ?? config.codedHeight ?? 0;
  const guess = lines < HD_LINES || ALWAYS_BT601.includes(codec) ? "smpte170m" : "bt709";
  return { ...config, colorSpace: { ...named, primaries: guess, transfer: guess, matrix: guess } };
}
