const BRACKET_END = "\x1b[201~";

const STRIPPED = new Set([
  0x00, 0x08, 0x05, 0x04, 0x1b, 0x7f, 0x03, 0x1c, 0x15, 0x1a, 0x11, 0x13, 0x17, 0x16, 0x12, 0x0f,
]);

export interface PasteTarget {
  readonly modes: { readonly bracketedPasteMode: boolean };
  paste(data: string): void;
}

export function isSafePaste(text: string, bracketedPaste: boolean): boolean {
  if (text.includes(BRACKET_END)) return false;
  if (!bracketedPaste && (text.includes("\r") || text.includes("\n"))) return false;
  return true;
}

export function stripPaste(text: string): string {
  let out = "";
  for (const ch of text) out += STRIPPED.has(ch.charCodeAt(0)) ? " " : ch;
  return out;
}

const PREVIEW_LINES = 6;

export function previewPaste(text: string): string {
  const lines = text.split("\n");
  const shown = lines.slice(0, PREVIEW_LINES).map((line) => {
    let out = "";
    for (const ch of line) {
      const code = ch.charCodeAt(0);
      if (ch === "\r") out += "␍";
      else if (ch === "\t") out += ch;
      else if (code < 0x20) out += `^${String.fromCharCode(code + 0x40)}`;
      else if (code === 0x7f) out += "^?";
      else out += ch;
    }
    return out;
  });
  return lines.length > PREVIEW_LINES ? `${shown.join("\n")}\n…` : shown.join("\n");
}

export async function safePaste(
  term: PasteTarget,
  text: string,
  ask: (preview: string) => Promise<boolean>,
): Promise<boolean> {
  if (text === "") return false;
  if (!isSafePaste(text, term.modes.bracketedPasteMode) && !(await ask(previewPaste(text)))) return false;
  term.paste(stripPaste(text));
  return true;
}
