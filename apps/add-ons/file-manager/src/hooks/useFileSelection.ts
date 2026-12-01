import { useCallback, useRef, useState } from "react";
import { applySelect, nextAnchor, rangeBetween, type SelectMode } from "../lib/selectionModel";

export function useFileSelection() {
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const anchorRef = useRef<string | null>(null);
  const cursorRef = useRef<string | null>(null);

  const select = useCallback((entryPath: string, mode: SelectMode, orderedPaths: string[] = []) => {
    setSelected((prev) => applySelect(prev, mode, entryPath, orderedPaths, anchorRef.current));
    anchorRef.current = nextAnchor(mode, entryPath, anchorRef.current);
    cursorRef.current = entryPath;
  }, []);

  const selectRange = useCallback((orderedPaths: string[], toPath: string) => {
    const from = anchorRef.current ?? toPath;
    anchorRef.current = from;
    cursorRef.current = toPath;
    setSelected(new Set(rangeBetween(orderedPaths, from, toPath)));
  }, []);

  const selectAll = useCallback((orderedPaths: string[]) => {
    if (orderedPaths.length === 0) return;
    anchorRef.current = orderedPaths[0];
    cursorRef.current = orderedPaths[orderedPaths.length - 1];
    setSelected(new Set(orderedPaths));
  }, []);

  const setAnchor = useCallback((entryPath: string | null) => {
    anchorRef.current = entryPath;
    cursorRef.current = entryPath;
  }, []);

  const getCursor = useCallback(() => cursorRef.current, []);

  const clear = useCallback(() => {
    anchorRef.current = null;
    cursorRef.current = null;
    setSelected(new Set());
  }, []);

  return { selected, setSelected, select, selectRange, selectAll, setAnchor, getCursor, clear };
}
