import type { FsEntry } from "../types";

export type SortKey = "name" | "size" | "modified";
export type SortDir = "asc" | "desc";

export const SORT_KEYS: readonly SortKey[] = ["name", "size", "modified"];

export const SORT_LABELS: Record<SortKey, string> = {
  name: "Name",
  size: "Size",
  modified: "Modified",
};

function compareName(a: FsEntry, b: FsEntry): number {
  return a.name.localeCompare(b.name);
}

function compareSize(a: FsEntry, b: FsEntry): number {
  if (a.type === "directory" && b.type === "directory") return compareName(a, b);
  return a.size - b.size;
}

function compareModified(a: FsEntry, b: FsEntry): number {
  const at = Date.parse(a.modifiedAt);
  const bt = Date.parse(b.modifiedAt);
  const aBad = Number.isNaN(at);
  const bBad = Number.isNaN(bt);
  if (aBad && bBad) return compareName(a, b);
  if (aBad) return 1;
  if (bBad) return -1;
  return at - bt;
}

const COMPARATORS: Record<SortKey, (a: FsEntry, b: FsEntry) => number> = {
  name: compareName,
  size: compareSize,
  modified: compareModified,
};

export function sortEntries(entries: FsEntry[], key: SortKey, dir: SortDir): FsEntry[] {
  const compare = COMPARATORS[key];
  const sign = dir === "desc" ? -1 : 1;
  return [...entries].sort((a, b) => {
    if (a.type !== b.type) return a.type === "directory" ? -1 : 1;
    const primary = compare(a, b) * sign;
    if (primary !== 0) return primary;
    return key === "name" ? 0 : compareName(a, b);
  });
}

export function isHidden(entry: FsEntry): boolean {
  return entry.name.startsWith(".");
}

export function filterHidden(entries: FsEntry[], showHidden: boolean): FsEntry[] {
  if (showHidden) return entries;
  return entries.filter((e) => !isHidden(e));
}

export function nextSort(current: { key: SortKey; dir: SortDir }, clicked: SortKey): { key: SortKey; dir: SortDir } {
  if (current.key === clicked) {
    return { key: clicked, dir: current.dir === "asc" ? "desc" : "asc" };
  }
  return { key: clicked, dir: clicked === "name" ? "asc" : "desc" };
}

export function ariaSort(
  column: SortKey,
  current: { key: SortKey; dir: SortDir },
): "ascending" | "descending" | "none" {
  if (current.key !== column) return "none";
  return current.dir === "asc" ? "ascending" : "descending";
}

export const TILE_WIDTH = 96;
export const TILE_HEIGHT = 92;

export const GRID_PADDING = 8;

// `width` is the listing's width; the grid keeps GRID_PADDING of it (4 px a side) as its own padding, so a row of
// tiles must fit in what is left or the scroller runs sideways.
export function gridColumns(width: number): number {
  if (!Number.isFinite(width) || width <= 0) return 1;
  return Math.max(1, Math.floor((width - GRID_PADDING) / TILE_WIDTH));
}

export function gridRowCount(count: number, columns: number): number {
  if (count <= 0) return 0;
  return Math.ceil(count / Math.max(1, columns));
}
