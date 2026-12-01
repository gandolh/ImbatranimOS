import { Folder } from "lucide-react";
import { cn } from "@imbatranim/ui";
import type { VirtualList } from "@imbatranim/ui";
import type { FsEntry } from "../types";
import { modeFromEvent, type SelectMode } from "../lib/selectionModel";
import { TILE_HEIGHT, TILE_WIDTH } from "../lib/fileSort";
import { getFileIcon } from "../lib/entryPresentation";

type FileGridProps = {
  entries: FsEntry[];
  virtualizer: VirtualList<HTMLElement>;
  columns: number;
  selected: Set<string>;
  onSelect: (path: string, mode: SelectMode) => void;
  onOpen: (entry: FsEntry) => void;
  onContextMenu?: (entry: FsEntry, e: React.MouseEvent) => void;
  renamingPath: string | null;
  renameValue: string;
  onRenameChange: (val: string) => void;
  onRenameCommit: () => void;
  onRenameCancel: () => void;
};

export function FileGrid({
  entries,
  virtualizer,
  columns,
  selected,
  onSelect,
  onOpen,
  onContextMenu,
  renamingPath,
  renameValue,
  onRenameChange,
  onRenameCommit,
  onRenameCancel,
}: FileGridProps) {
  const virtualRows = virtualizer.getVirtualItems();
  const paddingTop = virtualRows.length > 0 ? virtualRows[0].start : 0;
  const paddingBottom =
    virtualRows.length > 0 ? virtualizer.getTotalSize() - virtualRows[virtualRows.length - 1].end : 0;

  if (entries.length === 0) {
    return (
      <div className="text-on-surface-variant flex flex-col items-center justify-center gap-2 py-12">
        <Folder size={32} strokeWidth={1} />
        <span className="font-ui text-control">Empty folder</span>
      </div>
    );
  }

  return (
    <div className="font-ui text-control p-1">
      {paddingTop > 0 && <div aria-hidden style={{ height: paddingTop }} />}
      {virtualRows.map((vr) => {
        const first = vr.index * columns;
        const row = entries.slice(first, first + columns);
        return (
          <div key={vr.index} data-index={vr.index} ref={virtualizer.measureElement} className="flex items-start">
            {row.map((entry, col) => {
              const isSelected = selected.has(entry.path);
              const isRenaming = renamingPath === entry.path;
              return (
                <div
                  key={entry.path}
                  data-entry-path={entry.path}
                  style={{ width: TILE_WIDTH, height: TILE_HEIGHT }}
                  onClick={(e) => {
                    e.stopPropagation();
                    onSelect(entry.path, modeFromEvent(e));
                  }}
                  onDoubleClick={() => onOpen(entry)}
                  onContextMenu={(e) => {
                    if (!onContextMenu) return;
                    e.preventDefault();
                    e.stopPropagation();
                    if (!selected.has(entry.path)) onSelect(entry.path, "replace");
                    onContextMenu(entry, e);
                  }}
                  className={cn(
                    "rounded-item flex cursor-pointer flex-col items-center gap-1 px-1 py-2 text-center transition-colors",
                    isSelected ? "bg-primary-container text-on-primary-container" : "hover:bg-surface-container",
                  )}
                  data-col={col}
                >
                  {getFileIcon(entry, 32)}
                  {isRenaming ? (
                    <input
                      autoFocus
                      value={renameValue}
                      onChange={(e) => onRenameChange(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === "Enter") onRenameCommit();
                        if (e.key === "Escape") onRenameCancel();
                      }}
                      onBlur={onRenameCommit}
                      onClick={(e) => e.stopPropagation()}
                      className="rounded-control border-primary bg-surface-container-lowest font-content text-on-surface focus-visible:ring-primary text-label w-full border px-1 py-0 text-center outline-none focus-visible:ring-2 focus-visible:ring-inset"
                    />
                  ) : (
                    <span title={entry.name} className="line-clamp-2 leading-tight break-all select-none">
                      {entry.name}
                    </span>
                  )}
                </div>
              );
            })}
          </div>
        );
      })}
      {paddingBottom > 0 && <div aria-hidden style={{ height: paddingBottom }} />}
    </div>
  );
}
