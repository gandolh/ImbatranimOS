export type NotepadRoot = "home" | "notes";

export const NOTEPAD_ROOTS: { id: NotepadRoot; label: string }[] = [
  { id: "home", label: "Home" },
  { id: "notes", label: "Notes" },
];

export function defaultRoot(notesHasFiles: boolean | null): NotepadRoot | null {
  if (notesHasFiles === null) return null;
  return notesHasFiles ? "notes" : "home";
}

export const MAX_OPEN_BYTES = 1024 * 1024;

export function isTooLarge(bytes: number): boolean {
  return Number.isFinite(bytes) && bytes > MAX_OPEN_BYTES;
}

export function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes < 0) return "unknown size";
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}
