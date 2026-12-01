export type FileVerb =
  "rename" | "trash" | "delete-permanently" | "copy" | "cut" | "paste" | "select-all" | "context-menu";

export type VerbKeyEvent = {
  key: string;
  ctrlKey: boolean;
  metaKey: boolean;
  shiftKey: boolean;
  altKey: boolean;
  targetTag: string;
  targetEditable: boolean;
};

export type VerbKeyContext = {
  renaming: boolean;
  modalOpen: boolean;
  menuOpen: boolean;
};

const TEXT_ENTRY_TAGS = new Set(["INPUT", "TEXTAREA", "SELECT"]);

export function classifyVerbKey(e: VerbKeyEvent, ctx: VerbKeyContext): FileVerb | null {
  if (ctx.renaming || ctx.modalOpen || ctx.menuOpen) return null;
  if (TEXT_ENTRY_TAGS.has(e.targetTag) || e.targetEditable) return null;
  if (e.altKey) return null;

  if (e.key === "F2" && !e.ctrlKey && !e.metaKey && !e.shiftKey) return "rename";
  if (e.key === "Delete" && !e.ctrlKey && !e.metaKey) {
    return e.shiftKey ? "delete-permanently" : "trash";
  }
  if (e.key === "ContextMenu") return "context-menu";
  if (e.key === "F10" && e.shiftKey && !e.ctrlKey && !e.metaKey) return "context-menu";

  if (e.ctrlKey || e.metaKey) {
    if (e.shiftKey) return null;
    switch (e.key.toLowerCase()) {
      case "c":
        return "copy";
      case "x":
        return "cut";
      case "v":
        return "paste";
      case "a":
        return "select-all";
      default:
        return null;
    }
  }
  return null;
}
