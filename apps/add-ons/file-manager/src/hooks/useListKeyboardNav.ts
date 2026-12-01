import { useCallback } from "react";
import type { FsEntry } from "../types";

type UseListKeyboardNavArgs = {
  orderedEntries: FsEntry[];
  selectedEntries: FsEntry[];
  renamingPath: string | null;
  onOpen: (entry: FsEntry) => void;
  setSelected: React.Dispatch<React.SetStateAction<Set<string>>>;
  selectRange: (orderedPaths: string[], toPath: string) => void;
  setAnchor: (entryPath: string | null) => void;
  getCursor: () => string | null;
  scrollToIndex: (index: number) => void;
  columns?: number;
};

export function useListKeyboardNav({
  orderedEntries,
  selectedEntries,
  renamingPath,
  onOpen,
  setSelected,
  selectRange,
  setAnchor,
  getCursor,
  scrollToIndex,
  columns = 1,
}: UseListKeyboardNavArgs) {
  const handleListKeyDown = useCallback(
    (e: React.KeyboardEvent) => {
      const horizontal = e.key === "ArrowLeft" || e.key === "ArrowRight";
      const vertical = e.key === "ArrowDown" || e.key === "ArrowUp";
      if (!vertical && e.key !== "Enter" && !(horizontal && columns > 1)) return;
      if (orderedEntries.length === 0) return;
      if (renamingPath) return;

      if (e.key === "Enter") {
        if (selectedEntries.length === 1) {
          e.preventDefault();
          onOpen(selectedEntries[0]);
        }
        return;
      }

      e.preventDefault();
      const forwardKey = e.key === "ArrowDown" || e.key === "ArrowRight";
      const cursor = getCursor();
      const currentPath =
        cursor !== null && orderedEntries.some((en) => en.path === cursor)
          ? cursor
          : selectedEntries.length === 1
            ? selectedEntries[0].path
            : null;
      const currentIndex = currentPath ? orderedEntries.findIndex((en) => en.path === currentPath) : -1;
      const last = orderedEntries.length - 1;
      const step = vertical ? columns : 1;
      const forward = forwardKey;
      let nextIndex: number;
      if (currentIndex === -1) {
        nextIndex = forward ? 0 : last;
      } else {
        nextIndex = Math.min(last, Math.max(0, currentIndex + (forward ? step : -step)));
      }
      const next = orderedEntries[nextIndex];
      if (e.shiftKey) {
        selectRange(
          orderedEntries.map((en) => en.path),
          next.path,
        );
      } else {
        setSelected(new Set([next.path]));
        setAnchor(next.path);
      }
      scrollToIndex(nextIndex);
    },
    [
      orderedEntries,
      selectedEntries,
      renamingPath,
      onOpen,
      setSelected,
      selectRange,
      setAnchor,
      getCursor,
      scrollToIndex,
      columns,
    ],
  );

  return { handleListKeyDown };
}
