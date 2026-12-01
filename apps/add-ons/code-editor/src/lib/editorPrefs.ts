import { create } from "zustand";
import { persist } from "zustand/middleware";

export const FONT_SIZES = [11, 12, 13, 14, 16, 18] as const;

export type EditorPrefs = {
  minimap: boolean;
  wordWrap: boolean;
  fontSize: number;
  formatOnSave: boolean;
};

type EditorPrefsStore = EditorPrefs & {
  set: <K extends keyof EditorPrefs>(key: K, value: EditorPrefs[K]) => void;
};

export const useEditorPrefs = create<EditorPrefsStore>()(
  persist(
    (set) => ({
      minimap: false,
      wordWrap: false,
      fontSize: 13,
      formatOnSave: false,
      set: (key, value) => set({ [key]: value } as Partial<EditorPrefs>),
    }),
    { name: "imbatranimos:code-editor:prefs" },
  ),
);
