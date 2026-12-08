import { useSyncExternalStore } from "react";

/** A screen under 600 px wide: the width of the desktop's `PHONE` query and its `phone:` variant. */
export const PHONE = "(max-width: 599px)";

/** A phone or a tablet with no mouse. A laptop with a touchscreen has a hover-capable primary pointer, so it is not. */
export const TOUCH_ONLY = "(hover: none) and (pointer: coarse)";

const canMatch = () => typeof window !== "undefined" && typeof window.matchMedia === "function";

/**
 * Whether a media query matches, redrawing the caller when that changes. False where there is no `matchMedia`.
 * The desktop has the same hook, but an add-on reaches the desktop only through the kit and `system`.
 */
export function useMedia(query: string): boolean {
  return useSyncExternalStore(
    (notify) => {
      if (!canMatch()) return () => {};
      const list = window.matchMedia(query);
      list.addEventListener("change", notify);
      return () => list.removeEventListener("change", notify);
    },
    () => canMatch() && window.matchMedia(query).matches,
    () => false,
  );
}
