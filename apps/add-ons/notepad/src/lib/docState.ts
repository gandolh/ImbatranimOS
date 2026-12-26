import { lineFrom, placeFrom } from "@imbatranim/ui";
import type { OpenDoc } from "../store/notepadStore";

const DRAFT_ID = /^[0-9a-f]{32}$/;

/** What a Notepad window keeps across a reload: the note and the cursor's line. */
export function keptDoc(doc: OpenDoc, line: number): object {
  const { root, path } = doc;
  return doc.isNew ? { root, path, line, draft: doc.draftId } : { root, path, line };
}

/** The note a kept state names, or null for a window that had none, or whose state isn't ours. */
export function docFrom(kept: Record<string, unknown> | null): OpenDoc | null {
  const place = placeFrom(kept?.root, kept?.path);
  if (!kept || !place || place.path === "") return null;
  const doc: OpenDoc = { root: place.root === "notes" ? "notes" : "home", path: place.path, line: lineFrom(kept.line) };
  if (kept.draft === undefined) return doc;
  return typeof kept.draft === "string" && DRAFT_ID.test(kept.draft)
    ? { ...doc, isNew: true, draftId: kept.draft }
    : null;
}
