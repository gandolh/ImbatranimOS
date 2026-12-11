import { TOUCH_ONLY } from "@imbatranim/ui";

/** Notepad opens files up to this size and sends a larger one back here. */
export const NOTEPAD_MAX_BYTES = 1024 * 1024;

/**
 * A phone: touch only, and under 600 px wide. Read when a file is opened, not subscribed to, so turning the phone
 * past 600 px never opens the window's file a second time.
 */
export function isTouchPhone(): boolean {
  if (typeof window === "undefined" || typeof window.matchMedia !== "function") return false;
  return window.matchMedia(TOUCH_ONLY).matches && window.matchMedia("(max-width: 599px)").matches;
}
