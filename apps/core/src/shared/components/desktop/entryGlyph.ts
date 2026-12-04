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

const BY_EXTENSION: [readonly string[], LucideIcon][] = [
  [["md", "txt", "log", "pdf", "docx"], FileText],
  [["xlsx", "xls"], FileSpreadsheet],
  [["pptx", "ppt"], Presentation],
  [["png", "jpg", "jpeg", "gif", "svg", "webp"], FileImage],
  [["zip", "tar", "gz", "bz2", "7z"], FileArchive],
  [["ts", "tsx", "js", "jsx", "json", "py", "sh", "css", "html"], FileCode],
];

export function entryGlyph(kind: "folder" | "file", name: string): LucideIcon {
  if (kind === "folder") return Folder;
  const ext = name.split(".").pop()?.toLowerCase() ?? "";
  return BY_EXTENSION.find(([exts]) => exts.includes(ext))?.[1] ?? File;
}
