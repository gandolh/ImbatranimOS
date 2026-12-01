import { create } from "zustand";
import type { NotepadRoot } from "../lib/notepadRoot";

export type OpenDoc = {
  root: NotepadRoot;
  path: string;
  isNew?: boolean;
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
