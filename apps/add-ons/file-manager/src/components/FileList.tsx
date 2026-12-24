import { memo, useLayoutEffect, useRef, type RefObject } from "react";
import { Folder, Download, Pencil, Copy, Scissors, Trash2, ArrowDown, ArrowUp } from "lucide-react";
import { cn, useSystem } from "@imbatranim/ui";
import { Tooltip } from "@imbatranim/ui";
import { Button } from "@imbatranim/ui";
import type { VirtualList } from "@imbatranim/ui";
import type { FsEntry } from "../types";
import { modeFromEvent, type SelectMode } from "../lib/selectionModel";
import { ariaSort, SORT_LABELS, type SortDir, type SortKey } from "../lib/fileSort";
import { formatSize } from "../lib/entryPresentation";
import { EntryIcon } from "./EntryIcon";
import dayjs from "dayjs";

const SORT_COLUMNS: SortKey[] = ["name", "size", "modified"];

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
  /** Under 600 px: one column, the size and date on a second line under the name. */
  compact: boolean;
  /** On a touch-only screen a tap opens a row; with a mouse a click selects it and a double-click opens it. */
  tapOpens: boolean;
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
  compact,
  tapOpens,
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
    tapOpens,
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
  const columnCount = compact ? 2 : 5;

  if (sorted.length === 0) {
    return (
      <div className="text-on-surface-variant flex flex-col items-center justify-center gap-2 py-12">
        <Folder size={32} strokeWidth={1} />
        <span className="font-ui text-control">Empty folder</span>
      </div>
    );
  }

  return (
    <table
      className={cn(
        "font-ui apricot:mx-(--k-list-inset) apricot:w-[calc(100%-2*var(--k-list-inset))] apricot:border-separate apricot:border-spacing-0 text-control w-full border-collapse",
        compact && "table-fixed",
      )}
    >
      <thead>
        {compact ? (
          <tr className="border-outline-variant bg-surface-container-low text-on-surface-variant border-b">
            <th className="w-10 p-0" />
            <th className="p-0 text-left font-medium">
              <div className="flex items-center">
                {SORT_COLUMNS.map((column) => (
                  <SortButton
                    key={column}
                    column={column}
                    sort={sort}
                    onSortChange={onSortChange}
                    pressed={sort.key === column}
                    className="min-h-target"
                  />
                ))}
              </div>
            </th>
          </tr>
        ) : (
          <tr className="border-outline-variant bg-surface-container-low text-on-surface-variant border-b">
            <th className="w-6 px-2 py-1 text-left font-medium" />
            <SortHeader column="name" sort={sort} onSortChange={onSortChange} align="left" />
            <SortHeader column="size" sort={sort} onSortChange={onSortChange} width="w-20" />
            <SortHeader column="modified" sort={sort} onSortChange={onSortChange} width="w-32" />
            <th className="w-20 px-2 py-1 text-right font-medium" />
          </tr>
        )}
      </thead>
      <tbody>
        {paddingTop > 0 && (
          <tr aria-hidden>
            <td colSpan={columnCount} style={{ height: paddingTop, padding: 0 }} />
          </tr>
        )}
        {virtualRows.map((vr) => {
          const entry = sorted[vr.index];
          const isRenaming = renamingPath === entry.path;
          const Row = compact ? CompactRow : FileRow;
          return (
            <Row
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
            <td colSpan={columnCount} style={{ height: paddingBottom, padding: 0 }} />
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
  | "tapOpens"
  | "onRenameChange"
  | "onRenameCommit"
  | "onRenameCancel"
>;

type RowProps = {
  entry: FsEntry;
  index: number;
  isSelected: boolean;
  isRenaming: boolean;
  renameValue: string;
  measureElement: (el: HTMLElement | null) => void;
  downloadUrl: string | null;
  handlers: RefObject<RowHandlers>;
};

/**
 * A click selects and a double-click opens; on a touch-only screen a tap opens. The second tap of a double tap
 * (`detail` 2) opens nothing: the first one may already have changed the folder under the finger.
 */
function rowPointerEvents(entry: FsEntry, h: RefObject<RowHandlers>) {
  return {
    onClick: (e: React.MouseEvent) => {
      e.stopPropagation();
      if (!h.current.tapOpens) h.current.onSelect(entry.path, modeFromEvent(e));
      else if (e.detail <= 1) h.current.onOpen(entry);
    },
    onDoubleClick: () => {
      if (!h.current.tapOpens) h.current.onOpen(entry);
    },
  };
}

function RenameInput({ value, h }: { value: string; h: RefObject<RowHandlers> }) {
  return (
    <input
      autoFocus
      value={value}
      onChange={(e) => h.current.onRenameChange(e.target.value)}
      onKeyDown={(e) => {
        if (e.key === "Enter") h.current.onRenameCommit();
        if (e.key === "Escape") h.current.onRenameCancel();
      }}
      onBlur={() => h.current.onRenameCommit()}
      onClick={(e) => e.stopPropagation()}
      className="rounded-control border-primary bg-surface-container-lowest font-content text-on-surface focus-visible:ring-primary text-control w-full border px-1 py-0 outline-none focus-visible:ring-2 focus-visible:ring-inset"
    />
  );
}

const FileRow = memo(function FileRow({
  entry,
  index,
  isSelected,
  isRenaming,
  renameValue,
  measureElement,
  downloadUrl,
  handlers: h,
}: RowProps) {
  return (
    <tr
      key={entry.path}
      data-index={index}
      data-entry-path={entry.path}
      ref={measureElement}
      {...rowPointerEvents(entry, h)}
      className={cn(
        "group/row border-outline-variant/30 cursor-pointer border-b transition-colors",
        isSelected ? "bg-primary-container text-on-primary-container" : "hover:bg-surface-container",
        "apricot:bg-transparent apricot:hover:bg-transparent",
      )}
    >
      <td className={cn("px-2 py-1", cellFill(isSelected))}>
        <EntryIcon entry={entry} size={16} onSelectedRow={isSelected} />
      </td>
      <td className={cn("px-2 py-1", cellFill(isSelected))}>
        {isRenaming ? <RenameInput value={renameValue} h={h} /> : <span className="select-none">{entry.name}</span>}
      </td>
      <td className={cn("text-on-surface-variant px-2 py-1 text-right", cellFill(isSelected))}>
        {entry.type === "file" ? formatSize(entry.size) : "—"}
      </td>
      <td className={cn("text-on-surface-variant px-2 py-1 text-right", cellFill(isSelected))}>
        {dayjs(entry.modifiedAt).format("MMM D, YYYY")}
      </td>
      <td className={cn("px-2 py-1", cellFill(isSelected))} onClick={(e) => e.stopPropagation()}>
        {/* Hidden until hover, so a screen that cannot hover must not let a tap land on them either. */}
        <div className="flex items-center justify-end gap-0.5 opacity-0 group-hover:opacity-100 [@media(hover:none)_and_(pointer:coarse)]:invisible [tr:hover_&]:opacity-100">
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

/** A phone's row: the icon, then the name over its size and date. Its verbs are in the long-press menu. */
const CompactRow = memo(function CompactRow({
  entry,
  index,
  isSelected,
  isRenaming,
  renameValue,
  measureElement,
  handlers: h,
}: RowProps) {
  const modified = dayjs(entry.modifiedAt).format("MMM D, YYYY");
  return (
    <tr
      data-index={index}
      data-entry-path={entry.path}
      ref={measureElement}
      {...rowPointerEvents(entry, h)}
      className={cn(
        "group/row border-outline-variant/30 h-target cursor-pointer border-b transition-colors",
        isSelected ? "bg-primary-container text-on-primary-container" : "hover:bg-surface-container",
        "apricot:bg-transparent apricot:hover:bg-transparent",
      )}
    >
      <td className={cn("px-2 py-1", cellFill(isSelected))}>
        <EntryIcon entry={entry} size={20} onSelectedRow={isSelected} />
      </td>
      <td className={cn("py-1 pr-2", cellFill(isSelected))}>
        {isRenaming ? (
          <RenameInput value={renameValue} h={h} />
        ) : (
          <span className="block truncate select-none">{entry.name}</span>
        )}
        <span
          className={cn(
            "text-label block truncate select-none",
            isSelected ? "text-on-primary-container/80" : "text-on-surface-variant",
          )}
        >
          {entry.type === "file" ? `${formatSize(entry.size)} · ${modified}` : modified}
        </span>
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

function SortButton({
  column,
  sort,
  onSortChange,
  pressed,
  className,
}: {
  column: SortKey;
  sort: { key: SortKey; dir: SortDir };
  onSortChange: (key: SortKey) => void;
  pressed?: boolean;
  className?: string;
}) {
  const active = sort.key === column;
  const Arrow = sort.dir === "asc" ? ArrowUp : ArrowDown;
  return (
    <button
      type="button"
      aria-pressed={pressed}
      onClick={() => onSortChange(column)}
      className={cn(
        "hover:bg-surface-container flex items-center gap-1 px-2 py-1",
        "focus-visible:ring-primary outline-none focus-visible:ring-2 focus-visible:ring-inset",
        active && "text-on-surface font-semibold",
        className,
      )}
    >
      {SORT_LABELS[column]}
      <span className="inline-flex w-3 justify-center">{active && <Arrow size={11} aria-hidden />}</span>
    </button>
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
  return (
    <th
      aria-sort={ariaSort(column, sort)}
      className={cn("px-0 py-0 font-medium", width, align === "left" ? "text-left" : "text-right")}
    >
      <SortButton
        column={column}
        sort={sort}
        onSortChange={onSortChange}
        className={cn("w-full", align === "left" ? "justify-start" : "justify-end")}
      />
    </th>
  );
}
