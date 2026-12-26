import { useCallback, useSyncExternalStore, type ReactNode } from "react";
import { ThemeIcon, cn, fileIconNames, useSystem } from "@imbatranim/ui";
import type { FsEntry } from "../types";
import { getFileIcon } from "../lib/entryPresentation";

/** Out of the browser's own selection, as the names are: a Shift+click makes one, and Chrome paints its blue over a picture. */
const PICTURE = "max-w-none shrink-0 select-none";

/**
 * A theme's picture has colours of its own, and the accent under a selected row can be one of them: Fluent's red
 * document on Apricot's dark brown, its orange slides on apricot. There it keeps the list's own ground under it, so it
 * is as clear as on any other row. The ring is outside the picture and moves nothing. It adds its 2 px to the corner,
 * which is the theme's small one there; a rounder corner on the picture itself cuts a folder's edges off.
 */
const ON_SELECTED_ROW =
  "rounded-[calc(var(--k-radius-small)/2)] bg-surface-container-lowest ring-surface-container-lowest ring-2";

type EntryIconProps = {
  entry: Pick<FsEntry, "name" | "path" | "type">;
  size: number;
  onSelectedRow?: boolean;
  /** For the theme's picture alone: the line icon keeps the place it has. */
  pictureClassName?: string;
  /** The line icon, where it isn't the list's own. */
  children?: ReactNode;
};

/**
 * The icon of a file or folder: the picture of the icon theme chosen in Settings, or a line icon with the desktop's own
 * set, while the picture loads, and when the theme has none.
 */
export function EntryIcon({ entry, size, onSelectedRow = false, pictureClassName, children }: EntryIconProps) {
  const system = useSystem();
  const names = fileIconNames(entry.type, entry.path);
  const url = useSyncExternalStore(
    useCallback((onChange) => system.on("appearance-changed", onChange), [system]),
    () => system.appearance.fileIconUrl?.(names, size) ?? null,
  );
  return (
    <ThemeIcon
      url={url}
      id={`${names.join()},${size}`}
      size={size}
      className={cn(PICTURE, onSelectedRow && ON_SELECTED_ROW, pictureClassName)}
    >
      {children ?? getFileIcon(entry, size, onSelectedRow)}
    </ThemeIcon>
  );
}
