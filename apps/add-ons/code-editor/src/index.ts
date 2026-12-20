import { lazy } from "react";
import { CodeEditorIcon, DiffIcon } from "@imbatranim/ui";
import type { AddonManifest } from "@imbatranim/core";

export const manifest: AddonManifest = {
  id: "code-editor",
  name: "Code Editor",
  description: "Edit source files with syntax highlighting, tabs, and find/replace",
  meta: ["code", "editor", "monaco", "source", "syntax", "ide", "develop", "programming"],
  icon: CodeEditorIcon,
  component: lazy(() => import("./CodeEditor").then((m) => ({ default: m.CodeEditor }))),
  opens: [
    "json",
    "ts",
    "tsx",
    "js",
    "jsx",
    "css",
    "html",
    "sh",
    "py",
    "c",
    "cpp",
    "h",
    "hpp",
    "go",
    "rs",
    "java",
    "rb",
    "php",
    "yaml",
    "yml",
    "toml",
    "xml",
    "sql",
  ],
  multiInstance: true,
  defaultSize: { width: 960, height: 620 },
  minSize: { width: 560, height: 320 },
};

export const diffManifest: AddonManifest = {
  id: "diff",
  name: "Diff",
  description: "Compare two files side by side, edit and save the right one",
  meta: ["diff", "compare", "merge", "changes", "delta", "side by side"],
  icon: DiffIcon,
  component: lazy(() => import("./DiffTool").then((m) => ({ default: m.DiffTool }))),
  multiInstance: true,
  defaultSize: { width: 960, height: 620 },
  minSize: { width: 640, height: 320 },
};
