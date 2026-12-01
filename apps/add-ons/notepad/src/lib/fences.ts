export function hasFencedCode(text: string): boolean {
  return /^ {0,3}(```|~~~)/m.test(text);
}
