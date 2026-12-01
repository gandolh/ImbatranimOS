import { memo, useLayoutEffect, useRef, type RefObject } from "react";
import { Folder, Download, Pencil, Copy, Scissors, Trash2, ArrowDown, ArrowUp } from "lucide-react";
import { cn, useSystem } from "@imbatranim/ui";
import { Tooltip } from "@imbatranim/ui";
import { Button } from "@imbatranim/ui";
import type { VirtualList } from "@imbatranim/ui";
import type { FsEntry } from "../types";
import { modeFromEvent, type SelectMode } from "../lib/selectionModel";
import { ariaSort, SORT_LABELS, type SortDir, type SortKey } from "../lib/fileSort";
import { formatSize, getFileIcon } from "../lib/entryPresentation";
import dayjs from "dayjs";

type FileListProps = {
  entries: FsEntry[];
  sort: { key: SortKey; dir: SortDir };
  onSortChange: (key: SortKey) => void;
  virtualizer: VirtualList<HTMLElement>;
  root: string;
  selected: Set<string>;
  onSelect: (path: string, mode: SelectMode) => void;
  onOpen: (entry: FsEntry) => void;
  onRename: (entry: FsEntry) => void;
  onCopy: (entry: FsEntry) => void;
  onCut: (entry: FsEntry) => void;
  onDelete: (entry: FsEntry) => void;
  onContextMenu?: (entry: FsEntry, e: React.MouseEvent) => void;
  renamingPath: string | null;
  renameValue: string;
  onRenameChange: (val: string) => void;
  onRenameCommit: () => void;
  onRenameCancel: () => void;
};

export function FileList({
  entries,
  sort,
  onSortChange,
  virtualizer,
  root,
  selected,
  onSelect,
  onOpen,
  onRename,
  onCopy,
  onCut,
  onDelete,
  onContextMenu,
  renamingPath,
  renameValue,
  onRenameChange,
  onRenameCommit,
  onRenameCancel,
}: FileListProps) {
  const { fs } = useSystem();
  const sorted = entries;
  const latest: RowHandlers = {
    onSelect,
    onOpen,
    onRename,
    onCopy,
    onCut,
    onDelete,
    onContextMenu,
    onRenameChange,
    onRenameCommit,
    onRenameCancel,
  };
  const handlers = useRef(latest);
  useLayoutEffect(() => {
    handlers.current = latest;
  });

  const virtualRows = virtualizer.getVirtualItems();
  const scrollMargin = virtualizer.options.scrollMargin;
  const paddingTop = virtualRows.length > 0 ? virtualRows[0].start - scrollMargin : 0;
  const paddingBottom =
    virtualRows.length > 0 ? virtualizer.getTotalSize() - (virtualRows[virtualRows.length - 1].end - scrollMargin) : 0;

  if (sorted.length === 0) {
    return (
      <div className="text-on-surface-variant flex flex-col items-center justify-center gap-2 py-12">
        <Folder size={32} strokeWidth={1} />
        <span className="font-ui text-control">Empty folder</span>
      </div>
    );
  }

  return (
    <table className="font-ui apricot:mx-(--k-list-inset) apricot:w-[calc(100%-2*var(--k-list-inset))] apricot:border-separate apricot:border-spacing-0 text-control w-full border-collapse">
      <thead>
        <tr className="border-outline-variant bg-surface-container-low text-on-surface-variant border-b">
          <th className="w-6 px-2 py-1 text-left font-medium" />
          <SortHeader column="name" sort={sort} onSortChange={onSortChange} align="left" />
          <SortHeader column="size" sort={sort} onSortChange={onSortChange} width="w-20" />
          <SortHeader column="modified" sort={sort} onSortChange={onSortChange} width="w-32" />
          <th className="w-20 px-2 py-1 text-right font-medium" />
        </tr>
      </thead>
      <tbody>
        {paddingTop > 0 && (
          <tr aria-hidden>
            <td colSpan={5} style={{ height: paddingTop, padding: 0 }} />
          </tr>
        )}
        {virtualRows.map((vr) => {
          const entry = sorted[vr.index];
          const isRenaming = renamingPath === entry.path;
          return (
            <FileRow
              key={entry.path}
              entry={entry}
              index={vr.index}
              isSelected={selected.has(entry.path)}
              isRenaming={isRenaming}
              renameValue={isRenaming ? renameValue : ""}
              measureElement={virtualizer.measureElement}
              downloadUrl={entry.type === "file" ? fs.downloadUrl(root, entry.path) : null}
              handlers={handlers}
            />
          );
        })}
        {paddingBottom > 0 && (
          <tr aria-hidden>
            <td colSpan={5} style={{ height: paddingBottom, padding: 0 }} />
          </tr>
        )}
      </tbody>
    </table>
  );
}

type RowHandlers = Pick<
  FileListProps,
  | "onSelect"
  | "onOpen"
  | "onRename"
  | "onCopy"
  | "onCut"
  | "onDelete"
  | "onContextMenu"
  | "onRenameChange"
  | "onRenameCommit"
  | "onRenameCancel"
>;

const FileRow = memo(function FileRow({
  entry,
  index,
  isSelected,
  isRenaming,
  renameValue,
  measureElement,
  downloadUrl,
  handlers: h,
}: {
  entry: FsEntry;
  index: number;
  isSelected: boolean;
  isRenaming: boolean;
  renameValue: string;
  measureElement: (el: HTMLElement | null) => void;
  downloadUrl: string | null;
  handlers: RefObject<RowHandlers>;
}) {
  return (
    <tr
      key={entry.path}
      data-index={index}
      data-entry-path={entry.path}
      ref={measureElement}
      onClick={(e) => {
        e.stopPropagation();
        h.current.onSelect(entry.path, modeFromEvent(e));
      }}
      onDoubleClick={() => h.current.onOpen(entry)}
      onContextMenu={(e) => {
        const { onContextMenu, onSelect } = h.current;
        if (!onContextMenu) return;
        e.preventDefault();
        e.stopPropagation();
        if (!isSelected) onSelect(entry.path, "replace");
        onContextMenu(entry, e);
      }}
      className={cn(
        "group/row border-outline-variant/30 cursor-pointer border-b transition-colors",
        isSelected ? "bg-primary-container text-on-primary-container" : "hover:bg-surface-container",
        "apricot:bg-transparent apricot:hover:bg-transparent",
      )}
    >
      <td className={cn("px-2 py-1", cellFill(isSelected))}>{getFileIcon(entry)}</td>
      <td className={cn("px-2 py-1", cellFill(isSelected))}>
        {isRenaming ? (
          <input
            autoFocus
            value={renameValue}
            onChange={(e) => h.current.onRenameChange(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") h.current.onRenameCommit();
              if (e.key === "Escape") h.current.onRenameCancel();
            }}
            onBlur={() => h.current.onRenameCommit()}
            onClick={(e) => e.stopPropagation()}
            className="rounded-control border-primary bg-surface-container-lowest font-content text-on-surface focus-visible:ring-primary text-control w-full border px-1 py-0 outline-none focus-visible:ring-2 focus-visible:ring-inset"
          />
        ) : (
          <span className="select-none">{entry.name}</span>
        )}
      </td>
      <td className={cn("text-on-surface-variant px-2 py-1 text-right", cellFill(isSelected))}>
        {entry.type === "file" ? formatSize(entry.size) : "—"}
      </td>
      <td className={cn("text-on-surface-variant px-2 py-1 text-right", cellFill(isSelected))}>
        {dayjs(entry.modifiedAt).format("MMM D, YYYY")}
      </td>
      <td className={cn("px-2 py-1", cellFill(isSelected))} onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-end gap-0.5 opacity-0 group-hover:opacity-100 [tr:hover_&]:opacity-100">
          <Tooltip content="Rename">
            <Button variant="ghost" size="sm" className="h-5 w-5 p-0" onClick={() => h.current.onRename(entry)}>
              <Pencil size={11} />
            </Button>
          </Tooltip>
          <Tooltip content="Copy">
            <Button variant="ghost" size="sm" className="h-5 w-5 p-0" onClick={() => h.current.onCopy(entry)}>
              <Copy size={11} />
            </Button>
          </Tooltip>
          <Tooltip content="Cut">
            <Button variant="ghost" size="sm" className="h-5 w-5 p-0" onClick={() => h.current.onCut(entry)}>
              <Scissors size={11} />
            </Button>
          </Tooltip>
          {downloadUrl !== null && (
            <Tooltip content="Download">
              <a
                href={downloadUrl}
                download={entry.name}
                className="rounded-control text-on-surface hover:border-outline-variant hover:bg-surface-container focus-visible:ring-primary inline-flex h-5 w-5 cursor-pointer items-center justify-center border border-transparent outline-none focus-visible:ring-2 focus-visible:ring-inset"
              >
                <Download size={11} />
              </a>
            </Tooltip>
          )}
          <Tooltip content="Delete">
            <Button
              variant="ghost"
              size="sm"
              className="text-error hover:bg-error-container h-5 w-5 p-0"
              onClick={() => h.current.onDelete(entry)}
            >
              <Trash2 size={11} />
            </Button>
          </Tooltip>
        </div>
      </td>
    </tr>
  );
});

function cellFill(isSelected: boolean): string {
  return cn(
    "apricot:first:rounded-l-item apricot:last:rounded-r-item",
    isSelected ? "apricot:bg-primary-container" : "apricot:group-hover/row:bg-surface-container",
  );
}

function SortHeader({
  column,
  sort,
  onSortChange,
  align = "right",
  width,
}: {
  column: SortKey;
  sort: { key: SortKey; dir: SortDir };
  onSortChange: (key: SortKey) => void;
  align?: "left" | "right";
  width?: string;
}) {
  const active = sort.key === column;
  const Arrow = sort.dir === "asc" ? ArrowUp : ArrowDown;
  return (
    <th
      aria-sort={ariaSort(column, sort)}
      className={cn("px-0 py-0 font-medium", width, align === "left" ? "text-left" : "text-right")}
    >
      <button
        type="button"
        onClick={() => onSortChange(column)}
        className={cn(
          "hover:bg-surface-container flex w-full items-center gap-1 px-2 py-1",
          "focus-visible:ring-primary outline-none focus-visible:ring-2 focus-visible:ring-inset",
          align === "left" ? "justify-start" : "justify-end",
          active && "text-on-surface font-semibold",
        )}
      >
        {SORT_LABELS[column]}
        <span className="inline-flex w-3 justify-center">{active && <Arrow size={11} aria-hidden />}</span>
      </button>
    </th>
  );
}
