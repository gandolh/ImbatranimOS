import { useMutation, useQuery } from "@tanstack/react-query";
import { queryClient, useSystem } from "@imbatranim/ui";
import { createStickyNote, deleteStickyNote, fetchStickyNotes, updateStickyNote } from "../api/stickyNotesApi";
import type { StickyNote, StickyNoteInput, StickyNotePatch } from "../types";
import { dropNoteText, holdNoteText, resumeNoteText } from "../useNoteText";
import { NOTES_KEY } from "./notesKey";
import { reportFailure } from "./reportFailure";

export function useStickyNotesQuery() {
  const system = useSystem();
  return useQuery({ queryKey: NOTES_KEY, queryFn: () => fetchStickyNotes(system.http) });
}

export function useCreateStickyNoteMutation() {
  const system = useSystem();
  return useMutation({
    mutationFn: (input: StickyNoteInput) => createStickyNote(system.http, input),
    onError: () => reportFailure(system, "create that note"),
    onSettled: () => queryClient.invalidateQueries({ queryKey: NOTES_KEY }),
  });
}

// A change that fails takes back only what it changed. Putting the whole list
// back would also undo text saved since.
export function useUpdateStickyNoteMutation() {
  const system = useSystem();
  return useMutation({
    mutationFn: ({ id, patch }: { id: number; patch: StickyNotePatch }) => updateStickyNote(system.http, id, patch),
    onMutate: async ({ id, patch }) => {
      await queryClient.cancelQueries({ queryKey: NOTES_KEY });
      const before = queryClient.getQueryData<StickyNote[]>(NOTES_KEY)?.find((n) => n.id === id);
      queryClient.setQueryData<StickyNote[]>(NOTES_KEY, (old) =>
        old?.map((n) => (n.id === id ? applyPatch(n, patch) : n)),
      );
      return { before };
    },
    onError: (_err, { id, patch }, ctx) => {
      const before = ctx?.before;
      if (before) {
        const changed = Object.keys(patch) as (keyof StickyNotePatch)[];
        const back: StickyNotePatch = Object.fromEntries(changed.map((key) => [key, before[key]]));
        queryClient.setQueryData<StickyNote[]>(NOTES_KEY, (old) =>
          old?.map((n) => (n.id === id ? applyPatch(n, back) : n)),
        );
      }
      reportFailure(system, "save that note");
    },
    onSettled: () => queryClient.invalidateQueries({ queryKey: NOTES_KEY }),
  });
}

export function useDeleteStickyNoteMutation() {
  const system = useSystem();
  return useMutation({
    mutationFn: (id: number) => deleteStickyNote(system.http, id),
    onMutate: async (id) => {
      holdNoteText(id);
      await queryClient.cancelQueries({ queryKey: NOTES_KEY });
      const list = queryClient.getQueryData<StickyNote[]>(NOTES_KEY) ?? [];
      const at = list.findIndex((n) => n.id === id);
      queryClient.setQueryData<StickyNote[]>(NOTES_KEY, (old) => old?.filter((n) => n.id !== id));
      return { note: list[at], at };
    },
    onSuccess: (_data, id) => dropNoteText(id),
    onError: (_err, id, ctx) => {
      if (ctx?.note) {
        queryClient.setQueryData<StickyNote[]>(NOTES_KEY, (old) => old?.toSpliced(ctx.at, 0, ctx.note));
      }
      resumeNoteText(id);
      reportFailure(system, "delete that note");
    },
    onSettled: () => queryClient.invalidateQueries({ queryKey: NOTES_KEY }),
  });
}

function applyPatch(note: StickyNote, patch: StickyNotePatch): StickyNote {
  return {
    ...note,
    ...(patch.content !== undefined ? { content: patch.content } : {}),
    ...(patch.x !== undefined ? { x: patch.x } : {}),
    ...(patch.y !== undefined ? { y: patch.y } : {}),
    ...(patch.width !== undefined ? { width: patch.width } : {}),
    ...(patch.height !== undefined ? { height: patch.height } : {}),
    ...(patch.color !== undefined ? { color: patch.color } : {}),
    ...(patch.onDesktop !== undefined ? { onDesktop: patch.onDesktop } : {}),
  };
}
