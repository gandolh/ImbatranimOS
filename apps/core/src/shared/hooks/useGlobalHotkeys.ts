import { useEffect, useRef } from "react";
import { isTextEntry } from "./shortcutRegistry";
import { isShellSuspended } from "../../modules/auth/store/authStore";

type HotkeyBinding = Record<string, () => void>;

function isMac(): boolean {
  return typeof navigator !== "undefined" && /mac/i.test(navigator.platform);
}

interface ParsedKey {
  mod: boolean;
  alt: boolean;
  shift: boolean;
  ctrl: boolean;
  key: string;
}

export function parseBinding(binding: string): ParsedKey {
  const parts = binding.toLowerCase().split("+");
  const key = parts[parts.length - 1];
  const mod = parts.includes("mod");
  const alt = parts.includes("alt");
  const shift = parts.includes("shift");
  const ctrl = parts.includes("ctrl");
  return { mod, alt, shift, ctrl, key };
}

/** Exported for the spec — the matcher is where the modifier subtleties live. */
export function eventMatchesBinding(e: KeyboardEvent, parsed: ParsedKey): boolean {
  const mac = isMac();

  const modPressed = mac ? e.metaKey : e.ctrlKey;
  if (parsed.mod && !modPressed) return false;
  if (!parsed.mod && !parsed.ctrl && modPressed) return false;

  if (parsed.ctrl && !e.ctrlKey) return false;
  if (!parsed.ctrl && !parsed.mod && e.ctrlKey) return false;

  if (parsed.alt !== e.altKey) return false;
  if (parsed.shift !== e.shiftKey) return false;

  const evKey = e.key.toLowerCase();

  const keyMap: Record<string, string> = {
    escape: "esc",
    " ": "space",
    arrowup: "up",
    arrowdown: "down",
    arrowleft: "left",
    arrowright: "right",
    tab: "tab",
    enter: "enter",
    backspace: "backspace",
    delete: "delete",
    poweroff: "power",
  };

  const normalized = keyMap[evKey] ?? evKey;
  if (normalized === parsed.key) return true;

  if (/^[0-9]$/.test(parsed.key) && e.code === `Digit${parsed.key}`) return true;
  // A power key that a system ever passes on may carry only its code (`key` "Unidentified").
  if (parsed.key === "power" && e.code === "Power") return true;

  return false;
}

/**
 * useGlobalHotkeys — registers global keydown listeners for the given bindings.
 *
 * @param bindings Record<string, () => void>
 *   Keys use the syntax: "mod+k" | "esc" | "alt+tab" | "mod+`" | "mod+w" | "mod+m" | etc.
 *   "mod" means Cmd on Mac, Ctrl elsewhere.
 *
 * Example:
 *   useGlobalHotkeys({ 'mod+k': () => openPalette(), 'esc': () => closePalette() })
 */
export function useGlobalHotkeys(bindings: HotkeyBinding): void {
  const bindingsRef = useRef(bindings);
  useEffect(() => {
    bindingsRef.current = bindings;
  });

  useEffect(() => {
    function handleKeyDown(e: KeyboardEvent) {
      if (isShellSuspended()) return;
      for (const [bindingStr, handler] of Object.entries(bindingsRef.current)) {
        const parsed = parseBinding(bindingStr);
        if (!eventMatchesBinding(e, parsed)) continue;
        const bare = !parsed.mod && !parsed.ctrl && !parsed.alt;
        if (bare && isTextEntry(e.target)) continue;
        e.preventDefault();
        handler();
        return;
      }
    }
    window.addEventListener("keydown", handleKeyDown);
    return () => {
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, []);
}
