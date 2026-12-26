import {
  File,
  FileArchive,
  FileCode,
  FileImage,
  FileSpreadsheet,
  FileText,
  Folder,
  Presentation,
  type LucideIcon,
} from "lucide-react";
import { fileIconNames } from "@imbatranim/ui";
import type { AppConfig } from "../../../contract";
import { themedIcon } from "../../../modules/linux-windows/themeIcon";

const BY_EXTENSION: [readonly string[], LucideIcon][] = [
  [["md", "txt", "log", "pdf", "docx"], FileText],
  [["xlsx", "xls"], FileSpreadsheet],
  [["pptx", "ppt"], Presentation],
  [["png", "jpg", "jpeg", "gif", "svg", "webp"], FileImage],
  [["zip", "tar", "gz", "bz2", "7z"], FileArchive],
  [["ts", "tsx", "js", "jsx", "json", "py", "sh", "css", "html"], FileCode],
];

/** The desktop's tile. A theme's picture is drawn at its full size, as a built-in app's is. */
const TILE = 40;

/** One icon for each list of names and size, so a redraw keeps the picture it has. */
const icons = new Map<string, AppConfig["icon"]>();

/**
 * The icon of a file or folder on the desktop and in Start's search: the theme's under an icon theme, drawn at `size`,
 * and a line icon with our own set.
 */
export function entryGlyph(kind: "folder" | "file", path: string, size = TILE): AppConfig["icon"] {
  const names = fileIconNames(kind === "folder" ? "directory" : "file", path);
  const glyph = lineIcon(kind, path.slice(path.lastIndexOf("/") + 1));
  const key = `${glyph.displayName} ${names.join()} ${size}`;
  const icon = icons.get(key) ?? themedIcon(glyph, names, size);
  icons.set(key, icon);
  return icon;
}

function lineIcon(kind: "folder" | "file", name: string): LucideIcon {
  if (kind === "folder") return Folder;
  const ext = name.split(".").pop()?.toLowerCase() ?? "";
  return BY_EXTENSION.find(([exts]) => exts.includes(ext))?.[1] ?? File;
}
