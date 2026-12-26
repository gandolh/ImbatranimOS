export function caretLineOf(text: string, caret: number): number {
  const clamped = Math.max(0, Math.min(text.length, Number.isFinite(caret) ? caret : 0));
  let line = 1;
  for (let i = 0; i < clamped; i++) {
    if (text[i] === "\n") line++;
  }
  return line;
}

/** Where a line starts, counted from 1; the last line's start when the text has fewer. */
export function startOfLine(text: string, line: number): number {
  let at = 0;
  for (let n = 1; n < line; n++) {
    const end = text.indexOf("\n", at);
    if (end === -1) break;
    at = end + 1;
  }
  return at;
}

export const IMAGE_EXTENSIONS = ["png", "jpg", "jpeg", "gif", "webp", "avif", "bmp", "svg"] as const;
