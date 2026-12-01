export type NoteColor = "blue" | "green" | "amber" | "red" | "purple" | "slate";

export type StickyNote = {
  id: number;
  content: string;
  x: number;
  y: number;
  width: number;
  height: number;
  color: NoteColor | null;
  onDesktop: boolean;
  createdAt: string;
  updatedAt: string;
};

export type StickyNoteInput = {
  content?: string;
  x?: number;
  y?: number;
  width?: number;
  height?: number;
  color?: NoteColor | null;
  onDesktop?: boolean;
};

export type StickyNotePatch = StickyNoteInput;
