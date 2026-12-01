export function caretLineOf(text: string, caret: number): number {
  const clamped = Math.max(0, Math.min(text.length, Number.isFinite(caret) ? caret : 0));
  let line = 1;
  for (let i = 0; i < clamped; i++) {
    if (text[i] === "\n") line++;
  }
  return line;
}

export const IMAGE_EXTENSIONS = ["png", "jpg", "jpeg", "gif", "webp", "avif", "bmp", "svg"] as const;
