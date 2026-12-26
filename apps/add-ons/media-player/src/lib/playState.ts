import { placeFrom } from "@imbatranim/ui";
import { mediaKind } from "../api/listDir";

/** What a Media Player window keeps across a reload: the track, and the second it was at. */
export type PlayState = { root: string; path: string; second: number };

/** The state a window kept, checked; null when it names no track. */
export function playStateFrom(kept: Record<string, unknown> | null): PlayState | null {
  const place = placeFrom(kept?.root, kept?.path);
  if (!place || mediaKind(place.path) === null) return null;
  const second = kept?.second;
  return { ...place, second: typeof second === "number" && Number.isSafeInteger(second) && second > 0 ? second : 0 };
}
