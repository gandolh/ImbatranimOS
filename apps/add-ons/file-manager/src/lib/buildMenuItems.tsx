import {
  FileDiff,
  FolderPlus,
  Palette,
  Clipboard,
  Upload,
  Trash2,
  RefreshCw,
  Pencil,
  Copy,
  Scissors,
  Download,
  AppWindow,
  FolderOpen,
  FileSpreadsheet,
  FileText,
  FileArchive,
  Package,
  FilePlus,
  Info,
  SquareTerminal,
} from "lucide-react";
import type { ContextMenuItem } from "@imbatranim/ui";
import type { FsEntry } from "../types";
import { resolveOpenApp, openAppLabel, type Associations } from "./openWith";
import { newFileOpener, type NewFileKind } from "./newFileTemplates";
import { archiveKind } from "./archiveView";

export type BuildMenuItemsCtx = {
  entry: FsEntry | null;
  root: string;
  assoc: Associations;
  hasClipboard: boolean;
  verbCount?: number;
  onOpen: (entry: FsEntry) => void;
  onDownload: (entry: FsEntry) => void;
  onRename: (entry: FsEntry) => void;
  onCopy: (entry: FsEntry) => void;
  onCut: (entry: FsEntry) => void;
  onDelete: (entry: FsEntry) => void;
  onNewFile: () => void;
  onNewFolder: () => void;
  onProperties: (entry: FsEntry) => void;
  onNewOfficeFile: (kind: NewFileKind) => void;
  onUpload: () => void;
  onPaste: () => void;
  onRefresh: () => void;
  onOpenWith: (entry: FsEntry) => void;
  onExtract: (entry: FsEntry) => void;
  onCompress: (entry: FsEntry) => void;
  inArchive?: boolean;
  onExtractAll?: () => void;
  onCompare: (() => void) | null;
  onEditInPaint: (entry: FsEntry) => void;
  onOpenInTerminal: (entry: FsEntry | null) => void;
};

const PAINTABLE_RE = /\.(png|jpe?g|gif|webp|bmp)$/i;

export function buildMenuItems(ctx: BuildMenuItemsCtx): ContextMenuItem[] {
  const {
    entry,
    root,
    hasClipboard,
    onOpen,
    onDownload,
    onRename,
    onCopy,
    onCut,
    verbCount = 1,
    onDelete,
    onNewFile,
    onNewFolder,
    onProperties,
    onNewOfficeFile,
    onUpload,
    onPaste,
    onRefresh,
    onOpenWith,
    onExtract,
    onCompare,
    onEditInPaint,
    onCompress,
    inArchive = false,
    onExtractAll,
    onOpenInTerminal,
  } = ctx;
  const openInTerminal = (target: FsEntry | null): ContextMenuItem => ({
    label: "Open in Terminal",
    icon: <SquareTerminal size={13} />,
    onSelect: () => onOpenInTerminal(target),
  });

  if (inArchive) {
    const extractAll: ContextMenuItem = {
      label: "Extract all…",
      icon: <FileArchive size={13} />,
      onSelect: () => onExtractAll?.(),
    };
    if (!entry) {
      return [
        extractAll,
        { type: "separator" },
        { label: "Refresh", icon: <RefreshCw size={13} />, onSelect: onRefresh },
      ];
    }
    return [
      ...(entry.type === "directory"
        ? [
            {
              label: "Open",
              icon: <FolderOpen size={13} />,
              onSelect: () => onOpen(entry),
            } as ContextMenuItem,
          ]
        : []),
      {
        label: verbCount > 1 ? `Extract ${verbCount} items…` : "Extract…",
        icon: <FileArchive size={13} />,
        onSelect: () => onExtract(entry),
      },
      extractAll,
    ];
  }

  if (!entry) {
    return [
      {
        label: "New File…",
        icon: <FilePlus size={13} />,
        onSelect: onNewFile,
      },
      {
        label: "New Folder",
        icon: <FolderPlus size={13} />,
        onSelect: onNewFolder,
      },
      ...(newFileOpener(ctx.assoc, "spreadsheet")
        ? [
            {
              label: "New Spreadsheet",
              icon: <FileSpreadsheet size={13} />,
              onSelect: () => onNewOfficeFile("spreadsheet"),
            },
          ]
        : []),
      ...(newFileOpener(ctx.assoc, "document")
        ? [
            {
              label: "New Document",
              icon: <FileText size={13} />,
              onSelect: () => onNewOfficeFile("document"),
            },
          ]
        : []),
      {
        label: "Upload…",
        icon: <Upload size={13} />,
        onSelect: onUpload,
      },
      {
        label: "Paste",
        icon: <Clipboard size={13} />,
        disabled: !hasClipboard,
        onSelect: onPaste,
      },
      openInTerminal(null),
      { type: "separator" },
      {
        label: "Refresh",
        icon: <RefreshCw size={13} />,
        onSelect: onRefresh,
      },
    ];
  }

  return [
    {
      label: entry.type === "directory" ? "Open" : openAppLabel(ctx.assoc, resolveOpenApp(ctx.assoc, root, entry.name)),
      icon: <FolderOpen size={13} />,
      onSelect: () => onOpen(entry),
    },
    ...(entry.type === "directory" ? [openInTerminal(entry)] : []),
    ...(entry.type === "file"
      ? [
          {
            label: "Open with…",
            icon: <AppWindow size={13} />,
            onSelect: () => onOpenWith(entry),
          } as ContextMenuItem,
        ]
      : []),
    ...(entry.type === "file"
      ? [
          {
            label: "Download",
            icon: <Download size={13} />,
            onSelect: () => onDownload(entry),
          } as ContextMenuItem,
        ]
      : []),
    ...(entry.type === "file" && PAINTABLE_RE.test(entry.name)
      ? [
          {
            label: "Edit in Paint",
            icon: <Palette size={13} />,
            onSelect: () => onEditInPaint(entry),
          } as ContextMenuItem,
        ]
      : []),
    ...(entry.type === "file" && onCompare
      ? [
          {
            label: "Compare",
            icon: <FileDiff size={13} />,
            onSelect: onCompare,
          } as ContextMenuItem,
        ]
      : []),
    ...(entry.type === "file" && archiveKind(entry.name) !== null
      ? [
          {
            label: "Extract…",
            icon: <FileArchive size={13} />,
            onSelect: () => onExtract(entry),
          } as ContextMenuItem,
        ]
      : []),
    {
      label: "Compress to .zip",
      icon: <Package size={13} />,
      onSelect: () => onCompress(entry),
    },
    { type: "separator" },
    {
      label: "Rename",
      icon: <Pencil size={13} />,
      onSelect: () => onRename(entry),
    },
    {
      label: verbCount > 1 ? `Copy ${verbCount} items` : "Copy",
      icon: <Copy size={13} />,
      onSelect: () => onCopy(entry),
    },
    {
      label: verbCount > 1 ? `Cut ${verbCount} items` : "Cut",
      icon: <Scissors size={13} />,
      onSelect: () => onCut(entry),
    },
    { type: "separator" },
    {
      label: "Properties",
      icon: <Info size={13} />,
      onSelect: () => onProperties(entry),
    },
    { type: "separator" },
    {
      label: "Delete",
      icon: <Trash2 size={13} />,
      danger: true,
      onSelect: () => onDelete(entry),
    },
  ];
}
