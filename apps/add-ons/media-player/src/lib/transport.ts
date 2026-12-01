export const SKIP_SECONDS = 5;

export const ARROW_SKIP_SECONDS = 10;
export const COARSE_SKIP_SECONDS = 60;

export const VOLUME_STEP = 0.05;

export type Loudness = { volume: number; muted: boolean };

export function elementLoudness(player: Loudness, os: Loudness): Loudness {
  const volume = Math.min(1, Math.max(0, player.volume * os.volume));
  return { volume, muted: player.muted || os.muted };
}

export const PLAYBACK_RATES = [0.25, 0.5, 0.75, 1, 1.25, 1.5, 2, 4] as const;

export function clampSeek(target: number, duration: number): number | null {
  if (!Number.isFinite(duration) || duration <= 0) return null;
  if (!Number.isFinite(target)) return null;
  return Math.min(duration, Math.max(0, target));
}

export function bufferedRanges(el: { buffered: TimeRanges }): [number, number][] {
  const out: [number, number][] = [];
  for (let i = 0; i < el.buffered.length; i++) {
    out.push([el.buffered.start(i), el.buffered.end(i)]);
  }
  return out;
}
