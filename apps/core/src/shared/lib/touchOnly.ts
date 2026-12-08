export const TOUCH_ONLY = "(hover: none) and (pointer: coarse)";

/** A phone or a tablet with no mouse. A laptop with a touchscreen has a hover-capable primary pointer, so it is not. */
export function isTouchOnly(): boolean {
  return (
    typeof window !== "undefined" && typeof window.matchMedia === "function" && window.matchMedia(TOUCH_ONLY).matches
  );
}
