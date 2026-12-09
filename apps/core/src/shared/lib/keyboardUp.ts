import { useSyncExternalStore } from "react";
import { isTouchOnly } from "./touchOnly";

/** How much shorter than the tallest height seen at this width the screen must get before it counts as a keyboard. */
const KEYBOARD_MIN_DROP = 150;

const NOT_TEXT_INPUT = new Set(["button", "checkbox", "radio", "range", "color", "file", "image", "reset", "submit"]);

let tallest = { width: 0, height: 0 };
let up = false;
const listeners = new Set<() => void>();

function editableFocused(): boolean {
  const el = document.activeElement;
  if (!(el instanceof HTMLElement)) return false;
  if (el instanceof HTMLTextAreaElement) return true;
  if (el instanceof HTMLInputElement) return !NOT_TEXT_INPUT.has(el.type);
  return el.isContentEditable === true;
}

function evaluate(): void {
  const { innerWidth: width, innerHeight: height } = window;
  if (width !== tallest.width) tallest = { width, height };
  else if (height > tallest.height) tallest.height = height;
  const next = isTouchOnly() && editableFocused() && tallest.height - height > KEYBOARD_MIN_DROP;
  if (next === up) return;
  up = next;
  for (const notify of [...listeners]) notify();
}

/** Whether the phone's on-screen keyboard is up: a touch-only screen, a field in focus, and the height well below the
 *  tallest seen at this width. */
export function keyboardUp(): boolean {
  return up;
}

export function subscribeKeyboard(notify: () => void): () => void {
  listeners.add(notify);
  return () => listeners.delete(notify);
}

export function useKeyboardUp(): boolean {
  return useSyncExternalStore(subscribeKeyboard, keyboardUp, () => false);
}

/** Starts following focus and the viewport's height. Returns the function that stops it. */
export function startKeyboardWatch(): () => void {
  tallest = { width: 0, height: 0 };
  up = false;
  // The focused element is only the new one after the event, so read it on the next turn: moving from one field to
  // another then never flickers the keyboard off.
  let pending: ReturnType<typeof setTimeout> | undefined;
  const onFocusChange = () => {
    if (pending !== undefined) clearTimeout(pending);
    pending = setTimeout(() => {
      pending = undefined;
      evaluate();
    }, 0);
  };
  evaluate();
  window.addEventListener("resize", evaluate);
  document.addEventListener("focusin", onFocusChange);
  document.addEventListener("focusout", onFocusChange);
  return () => {
    if (pending !== undefined) clearTimeout(pending);
    window.removeEventListener("resize", evaluate);
    document.removeEventListener("focusin", onFocusChange);
    document.removeEventListener("focusout", onFocusChange);
    up = false;
  };
}
