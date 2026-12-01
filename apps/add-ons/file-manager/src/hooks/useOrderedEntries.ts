import { useMemo } from "react";
import type { FsEntry } from "../types";
import { filterHidden, sortEntries, type SortDir, type SortKey } from "../lib/fileSort";

export function useOrderedEntries(
  entries: FsEntry[],
  showHidden: boolean,
  sortKey: SortKey,
  sortDir: SortDir,
  selected: ReadonlySet<string>,
): { visibleEntries: FsEntry[]; orderedEntries: FsEntry[]; selectedEntries: FsEntry[] } {
  const visibleEntries = useMemo(() => filterHidden(entries, showHidden), [entries, showHidden]);
  const orderedEntries = useMemo(
    () => sortEntries(visibleEntries, sortKey, sortDir),
    [visibleEntries, sortKey, sortDir],
  );
  const selectedEntries = useMemo(() => orderedEntries.filter((e) => selected.has(e.path)), [orderedEntries, selected]);
  return { visibleEntries, orderedEntries, selectedEntries };
}
