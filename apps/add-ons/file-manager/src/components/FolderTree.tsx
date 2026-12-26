import { useEffect, useRef, useState } from "react";
import { ChevronRight, Folder, FolderOpen, HardDrive } from "lucide-react";
import { cn } from "@imbatranim/ui";
import { useDirectoryQuery } from "../queries/filesQueries";
import { folderIconClass } from "../lib/entryPresentation";
import { EntryIcon } from "./EntryIcon";
import type { FsEntry } from "../types";

type FolderTreeProps = {
  root: string;
  rootLabel: string;
  currentPath: string;
  onNavigate: (path: string) => void;
  /** Rows a finger can hit: the tree in the phone's Places sheet. */
  roomy?: boolean;
};

export function FolderTree({ root, rootLabel, currentPath, onNavigate, roomy = false }: FolderTreeProps) {
  return (
    <div className="font-ui text-control flex h-full flex-col gap-0.5 px-(--k-list-inset) py-1">
      <button
        onClick={() => onNavigate("")}
        className={cn(
          "focus-visible:ring-primary rounded-item flex items-center gap-1 px-2 py-0.5 text-left outline-none focus-visible:ring-2 focus-visible:ring-inset",
          roomy && "min-h-target",
          currentPath === ""
            ? "bg-primary-container text-on-primary-container"
            : "text-on-surface hover:bg-surface-container",
        )}
      >
        <HardDrive size={14} strokeWidth={1.5} className="shrink-0" />
        <span className="truncate font-medium">{rootLabel}</span>
      </button>
      <TreeChildren
        root={root}
        parentPath=""
        depth={1}
        currentPath={currentPath}
        onNavigate={onNavigate}
        roomy={roomy}
      />
    </div>
  );
}

type TreeChildrenProps = {
  root: string;
  parentPath: string;
  depth: number;
  currentPath: string;
  onNavigate: (path: string) => void;
  roomy: boolean;
};

function TreeChildren({ root, parentPath, depth, currentPath, onNavigate, roomy }: TreeChildrenProps) {
  // The listing beside the tree reads the folder it shows; one request is enough for both.
  const query = useDirectoryQuery(root, parentPath, { refetchOnMount: parentPath !== currentPath });
  const dirs = (query.data ?? []).filter((e) => e.type === "directory");

  if (query.isLoading) {
    return (
      <div className="text-on-surface-variant px-2 py-0.5" style={{ paddingLeft: depth * 14 }}>
        …
      </div>
    );
  }

  return (
    <>
      {dirs
        .slice()
        .sort((a, b) => a.name.localeCompare(b.name))
        .map((dir) => (
          <TreeNode
            key={dir.path}
            root={root}
            entry={dir}
            depth={depth}
            currentPath={currentPath}
            onNavigate={onNavigate}
            roomy={roomy}
          />
        ))}
    </>
  );
}

type TreeNodeProps = {
  root: string;
  entry: FsEntry;
  depth: number;
  currentPath: string;
  onNavigate: (path: string) => void;
  roomy: boolean;
};

function TreeNode({ root, entry, depth, currentPath, onNavigate, roomy }: TreeNodeProps) {
  const [expanded, setExpanded] = useState(false);
  const isActive = currentPath === entry.path;
  const onActivePath = currentPath === entry.path || currentPath.startsWith(entry.path + "/");
  const open = expanded || onActivePath;
  const rowRef = useRef<HTMLDivElement>(null);

  // In the phone's Places sheet the open folder's row scrolls into view when it appears (instant, so reduced motion holds).
  useEffect(() => {
    if (roomy && isActive) rowRef.current?.scrollIntoView({ block: "nearest" });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <div>
      <div
        ref={rowRef}
        className={cn(
          "rounded-item flex items-center gap-0.5",
          isActive ? "bg-primary-container text-on-primary-container" : "text-on-surface hover:bg-surface-container",
        )}
        style={{ paddingLeft: depth * 14 - 8 }}
      >
        <button
          onClick={(e) => {
            e.stopPropagation();
            setExpanded((v) => !v);
          }}
          className={cn(
            "text-on-surface-variant focus-visible:ring-primary flex shrink-0 items-center justify-center outline-none focus-visible:ring-2 focus-visible:ring-inset",
            roomy ? "size-target" : "h-5 w-4",
          )}
          aria-label={open ? "Collapse" : "Expand"}
        >
          <ChevronRight size={12} strokeWidth={2} className={cn("transition-transform", open && "rotate-90")} />
        </button>
        <button
          onClick={() => onNavigate(entry.path)}
          className={cn(
            "focus-visible:ring-primary flex min-w-0 flex-1 items-center gap-1 py-0.5 text-left outline-none focus-visible:ring-2 focus-visible:ring-inset",
            roomy && "min-h-target",
          )}
        >
          {/* A theme's picture is the folder's own, open or closed: the arrow says which. It has no ground under it on
              the open folder's row, unlike the list's, and stands 2 px further from the name. */}
          <EntryIcon entry={entry} size={16} pictureClassName="mr-[2px]">
            {open ? (
              <FolderOpen size={14} strokeWidth={1.5} className={cn(folderIconClass(isActive), "shrink-0")} />
            ) : (
              <Folder size={14} strokeWidth={1.5} className={cn(folderIconClass(isActive), "shrink-0")} />
            )}
          </EntryIcon>
          <span className="truncate">{entry.name}</span>
        </button>
      </div>
      {open && (
        <TreeChildren
          root={root}
          parentPath={entry.path}
          depth={depth + 1}
          currentPath={currentPath}
          onNavigate={onNavigate}
          roomy={roomy}
        />
      )}
    </div>
  );
}
