import { Folder, FileText, File, FileImage, FileArchive, FileCode, FileSpreadsheet, Presentation } from "lucide-react";
import type { FsEntry } from "../types";

export function formatSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

/** The accent's strong shade; its soft fill is under 2:1 on an Apricot row. A selected row is drawn in that fill, so
 *  there the icon takes the row's text. */
export function folderIconClass(onSelectedRow: boolean): string {
  return onSelectedRow ? "text-on-primary-container" : "text-primary";
}

export function getFileIcon(entry: Pick<FsEntry, "name" | "type">, size = 16, onSelectedRow = false) {
  const props = { size, strokeWidth: 1.5 } as const;
  if (entry.type === "directory") return <Folder {...props} className={folderIconClass(onSelectedRow)} />;
  const ext = entry.name.split(".").pop()?.toLowerCase() ?? "";
  if (["md", "txt", "log"].includes(ext)) return <FileText {...props} className="text-on-surface-variant" />;
  if (ext === "pdf") return <FileText {...props} className="text-error" />;
  if (["xlsx", "xls"].includes(ext)) return <FileSpreadsheet {...props} className="text-primary" />;
  if (ext === "docx") return <FileText {...props} className="text-secondary" />;
  if (["pptx", "ppt"].includes(ext)) return <Presentation {...props} className="text-tertiary" />;
  if (["png", "jpg", "jpeg", "gif", "svg", "webp"].includes(ext))
    return <FileImage {...props} className="text-secondary" />;
  if (["zip", "tar", "gz", "bz2", "7z"].includes(ext)) return <FileArchive {...props} className="text-tertiary" />;
  if (["ts", "tsx", "js", "jsx", "json", "py", "sh", "css", "html"].includes(ext))
    return <FileCode {...props} className="text-on-surface-variant" />;
  return <File {...props} className="text-on-surface-variant" />;
}
