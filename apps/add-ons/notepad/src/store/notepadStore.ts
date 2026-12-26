import { create } from "zustand";
import type { NotepadRoot } from "../lib/notepadRoot";

export type OpenDoc = {
  root: NotepadRoot;
  path: string;
  isNew?: boolean;
  /** The id of a new note's draft: it has no file to name it by. */
  draftId?: string;
  /** The line the cursor was on when the window was last here. */
  line?: number;
};

type NotepadState = {
  editorMap: Record<string, OpenDoc>;
  setEditor: (windowId: string, doc: OpenDoc) => void;
  clearEditor: (windowId: string) => void;
};

export const useNotepadStore = create<NotepadState>((set) => ({
  editorMap: {},
  setEditor: (windowId, doc) =>
    set((state) => ({
      editorMap: { ...state.editorMap, [windowId]: doc },
    })),
  clearEditor: (windowId) =>
    set((state) => {
      const { [windowId]: _, ...rest } = state.editorMap;
      return { editorMap: rest };
    }),
}));
