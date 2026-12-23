/**
 * `name`, then `notes (2).txt`, `notes (3).txt`…: the number goes before the
 * last extension, as Files numbers a new archive's name. A leading dot is a
 * hidden file's name, not an extension (`.bashrc (2)`), and a folder's name has
 * none (`v1.2 (2)`).
 */
export function numberedName(name: string, n: number, folder = false): string {
  if (n === 1) return name;
  const dot = folder ? -1 : name.lastIndexOf(".");
  return dot > 0 ? `${name.slice(0, dot)} (${n})${name.slice(dot)}` : `${name} (${n})`;
}
