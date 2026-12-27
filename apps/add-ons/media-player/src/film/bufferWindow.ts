/** How much of a film is held around the playhead, in seconds of film and in bytes: whichever comes first. */
const AHEAD_S = 60;
const BEHIND_S = 30;
/** 60 s of a 40 Mbit/s film is 300 MB, twice what Chrome takes. */
const AHEAD_BYTES = 64 * 2 ** 20;
const BEHIND_BYTES = 32 * 2 ** 20;
/** Let go of at once, so a film isn't trimmed on every tick. */
const TRIM_STEP_S = 5;
/** This close to the playhead the bytes don't count, and a seek waits for what is on its way. */
const NEAR_S = 5;
const ROUNDING_S = 0.05;

/** Whether the film's second `time` may be read while `now` plays. */
export function fitsAhead(time: number, now: number, bytesAhead: number): boolean {
  if (time > now + AHEAD_S) return false;
  return time < now + NEAR_S || bytesAhead < AHEAD_BYTES;
}

/**
 * The second before which nothing is kept, or null while everything may stay. `starts` are the seconds at which the held
 * pieces begin. A removal runs on to the next key frame, so it ends just before the start of a piece, and never after the
 * start of the one that is playing.
 */
export function letGoBefore(now: number, starts: readonly number[], bytesBehind: number): number | null {
  const isHeavy = bytesBehind > BEHIND_BYTES;
  const limit = now - (isHeavy ? NEAR_S : BEHIND_S);
  const playing = starts.findLast((start) => start <= now);
  if (playing === undefined || starts[0] >= limit) return null;
  const goal = isHeavy ? limit : limit + TRIM_STEP_S;
  const cut = Math.min(starts.find((start) => start >= goal) ?? playing, playing);
  return cut > starts[0] ? cut - ROUNDING_S : null;
}

/** Whether a seek to `time` is answered by what is held, or by what a conversion from `from` is about to bring. */
export function isWithinReach(
  time: number,
  held: readonly [number, number][],
  coming: { from: number; readTo: number } | null,
): boolean {
  if (held.some(([start, end]) => time >= start - ROUNDING_S && time < end - ROUNDING_S)) return true;
  const last = held.at(-1)?.[1] ?? -Infinity;
  return coming !== null && time >= coming.from && time >= last - ROUNDING_S && time <= coming.readTo + NEAR_S;
}
