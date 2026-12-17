import { lazy } from "react";
import { FileManagerIcon } from "@imbatranim/ui";
import type { AddonManifest } from "@imbatranim/core";

export const manifest: AddonManifest = {
  id: "file-manager",
  name: "File Manager",
  description: "Browse and manage files",
  meta: ["files", "explorer", "browser", "folder", "upload"],
  icon: FileManagerIcon,
  component: lazy(() => import("./FileManager").then((m) => ({ default: m.FileManager }))),
  opens: ["zip", "tar", "gz", "tgz", "bz2", "tbz2", "tbz", "xz", "txz"],
  multiInstance: true,
  defaultSize: { width: 680, height: 500 },
  minSize: { width: 480, height: 320 },
};
