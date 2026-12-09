import { useSyncExternalStore } from "react";

/** A phone or a tablet with no mouse. A laptop with a touchscreen has a hover-capable primary pointer, so it is not. */
const TOUCH_ONLY = "(hover: none) and (pointer: coarse)";

const canMatch = () => typeof window !== "undefined" && typeof window.matchMedia === "function";

function subscribe(notify: () => void): () => void {
  if (!canMatch()) return () => {};
  const list = window.matchMedia(TOUCH_ONLY);
  list.addEventListener("change", notify);
  return () => list.removeEventListener("change", notify);
}

const touchOnlyNow = () => canMatch() && window.matchMedia(TOUCH_ONLY).matches;

/**
 * Whether the screen is touch-only, redrawing the caller when that changes. The desktop and the File Manager have the
 * same query, but an add-on reaches the desktop only through the kit and `system`.
 */
export function useTouchOnly(): boolean {
  return useSyncExternalStore(subscribe, touchOnlyNow, () => false);
}
