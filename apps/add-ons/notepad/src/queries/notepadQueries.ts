import { useMutation, useQuery } from "@tanstack/react-query";
import { queryClient, useSystem, type FileEncoding } from "@imbatranim/ui";
import { createDirectory, notesRootHasFiles, readFile, updateFile } from "../api/notepadApi";
import type { NotepadRoot } from "../lib/notepadRoot";
import type { LineEnding } from "../lib/lineEndings";

export function useNoteFileQuery(root: NotepadRoot, path: string | undefined) {
  const system = useSystem();
  return useQuery({
    queryKey: ["notes", "file", root, path],
    queryFn: () => {
      if (path === undefined) throw new Error("there is no note to read");
      return readFile(system, root, path);
    },
    enabled: !!path,
    staleTime: 0,
  });
}

export function useNotesRootHasFilesQuery() {
  const system = useSystem();
  return useQuery({
    queryKey: ["notes", "legacy-root-populated"],
    queryFn: () => notesRootHasFiles(system.http),
    staleTime: Infinity,
  });
}

export function useUpdateFileMutation() {
  const system = useSystem();
  return useMutation({
    mutationFn: ({
      root,
      path,
      content,
      eol,
      bom,
      encoding,
      expected,
    }: {
      root: NotepadRoot;
      path: string;
      content: string;
      eol: LineEnding;
      bom: boolean;
      encoding: FileEncoding;
      expected?: string;
    }) => updateFile(system, root, path, content, eol, bom, encoding, expected),
    onSuccess: (data, variables) => {
      queryClient.setQueryData(["notes", "file", variables.root, data.path], data);
    },
  });
}

export function useCreateDirectoryMutation() {
  const system = useSystem();
  return useMutation({
    mutationFn: ({ root, path }: { root: NotepadRoot; path: string }) => createDirectory(system.http, root, path),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["notes", "list"] });
    },
  });
}
