/** A key of the row a touch screen shows under the Terminal, besides Ctrl, Alt and Paste. */
export type ExtraKey = "escape" | "tab" | "left" | "up" | "down" | "right";

/** The modifiers armed for the next key, typed or tapped. */
export type Modifiers = { readonly ctrl: boolean; readonly alt: boolean };

export const NO_MODIFIERS: Modifiers = { ctrl: false, alt: false };

const ARROW_FINAL = { up: "A", down: "B", right: "C", left: "D" } as const;

/** The bytes a keyboard's key sends with nothing held: the arrows in their application form when the program set it. */
export function keySequence(key: ExtraKey, applicationCursor: boolean): string {
  if (key === "escape") return "\x1b";
  if (key === "tab") return "\t";
  return (applicationCursor ? "\x1bO" : "\x1b[") + ARROW_FINAL[key];
}

/** The final letter of an unmodified arrow, in either form (`ESC [ A` or `ESC O A`), or null. */
function arrowFinal(data: string): string | null {
  if (data.length !== 3 || data[0] !== "\x1b" || (data[1] !== "[" && data[1] !== "O")) return null;
  const final = data.charAt(2);
  return "ABCD".includes(final) ? final : null;
}

/** Ctrl with one character, as xterm's own keyboard maps it; a character with no control form stays as it is. */
function withCtrl(ch: string): string {
  const code = ch.charCodeAt(0);
  if ((code >= 0x40 && code <= 0x5f) || (code >= 0x61 && code <= 0x7a)) return String.fromCharCode(code & 0x1f);
  if (ch === " ") return "\x00";
  if (ch === "?") return "\x7f";
  if (ch === "\x7f") return "\b";
  return ch;
}

/**
 * What one key's bytes become with Ctrl and Alt held: Ctrl's control character, Esc in front for Alt, and the
 * modified form of an arrow (`ESC [ 1 ; m X`). Null when the bytes are not one key, such as a word from the phone's
 * keyboard or the terminal's own reply to a program: those pass untouched and the modifiers stay armed.
 */
export function withModifiers(data: string, mods: Modifiers): string | null {
  if (!mods.ctrl && !mods.alt) return data;
  const arrow = arrowFinal(data);
  if (arrow) return `\x1b[1;${1 + (mods.alt ? 2 : 0) + (mods.ctrl ? 4 : 0)}${arrow}`;
  if ([...data].length !== 1) return null;
  const ch = mods.ctrl ? withCtrl(data) : data;
  return mods.alt ? `\x1b${ch}` : ch;
}
