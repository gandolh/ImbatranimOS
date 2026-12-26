export type SelectMode = "replace" | "toggle" | "range";

export function modeFromEvent(e: { ctrlKey: boolean; metaKey: boolean; shiftKey: boolean }): SelectMode {
  if (e.shiftKey) return "range";
  if (e.ctrlKey || e.metaKey) return "toggle";
  return "replace";
}

export function rangeBetween(orderedPaths: string[], from: string, to: string): string[] {
  const b = orderedPaths.indexOf(to);
  if (b === -1) return [];
  const a = orderedPaths.indexOf(from);
  if (a === -1) return [to];
  const [lo, hi] = a <= b ? [a, b] : [b, a];
  return orderedPaths.slice(lo, hi + 1);
}

export function applySelect(
  prev: ReadonlySet<string>,
  mode: SelectMode,
  path: string,
  orderedPaths: string[],
  anchor: string | null,
): Set<string> {
  if (mode === "range") {
    return new Set(rangeBetween(orderedPaths, anchor ?? path, path));
  }
  const next = new Set(prev);
  if (mode === "toggle") {
    if (next.has(path)) next.delete(path);
    else next.add(path);
    return next;
  }
  if (next.size === 1 && next.has(path)) return new Set();
  return new Set([path]);
}

export function nextAnchor(mode: SelectMode, path: string, anchor: string | null): string | null {
  return mode === "range" ? (anchor ?? path) : path;
}
