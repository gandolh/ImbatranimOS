import { Columns2, Eye, Pencil } from "lucide-react";
import type { ComponentType } from "react";

export type ViewMode = "edit" | "split" | "preview";

export type ViewModeOption = {
  mode: ViewMode;
  label: string;
  icon: ComponentType<{ size?: number; strokeWidth?: number; className?: string }>;
};

export const VIEW_MODE_OPTIONS: ViewModeOption[] = [
  { mode: "edit", label: "Edit", icon: Pencil },
  { mode: "split", label: "Split view", icon: Columns2 },
  { mode: "preview", label: "Preview as Markdown", icon: Eye },
];

const MARKDOWN_FILE = /\.(md|markdown)$/i;

export function isMarkdownFile(path: string): boolean {
  return MARKDOWN_FILE.test(path);
}

export function defaultViewMode(path: string): ViewMode {
  return isMarkdownFile(path) ? "split" : "edit";
}
