import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useSystem } from "@imbatranim/ui";
import {
  copyEntry,
  createDirectory,
  deleteEntry,
  listTrash,
  restoreFromTrash,
  deleteFromTrash,
  emptyTrash,
  listDirectory,
  moveEntry,
  readContent,
  searchFiles,
  uploadFile,
} from "../api/filesApi";
import { listArchive } from "../api/archiveApi";
import { settleEach } from "../lib/settleEach";

export function fsListKey(root: string, path: string) {
  return ["fs-list", root, path] as const;
}

function dirOf(p: string): string {
  const i = p.lastIndexOf("/");
  return i === -1 ? "" : p.slice(0, i);
}

export function useDirectoryQuery(root: string, path: string, { refetchOnMount = true } = {}) {
  const { http } = useSystem();
  return useQuery({
    queryKey: fsListKey(root, path),
    queryFn: () => listDirectory(http, root, path),
    // The Terminal and the other apps change folders too: the kept list shows at once, and is read again behind that.
    staleTime: 0,
    refetchOnMount,
  });
}

export function useArchiveListingQuery(root: string, path: string | null) {
  const { http } = useSystem();
  return useQuery({
    queryKey: ["archive-list", root, path] as const,
    queryFn: () => listArchive(http, root, path as string),
    enabled: path !== null,
    staleTime: 60_000,
  });
}

export function fsPreviewContentKey(root: string, path: string) {
  return ["fs-preview-content", root, path] as const;
}

export function usePreviewContentQuery(root: string, path: string | null, enabled: boolean) {
  const system = useSystem();
  return useQuery({
    queryKey: fsPreviewContentKey(root, path ?? ""),
    queryFn: () => readContent(system, root, path as string),
    enabled: enabled && path !== null,
    staleTime: 30_000,
  });
}

export function fsSearchKey(root: string, path: string, query: string, content: boolean) {
  return ["fs-search", root, path, query, content] as const;
}

export function useSearchQuery(root: string, path: string, query: string, content: boolean, enabled: boolean) {
  const { http } = useSystem();
  return useQuery({
    queryKey: fsSearchKey(root, path, query, content),
    queryFn: () => searchFiles(http, root, query, { path, content }),
    enabled: enabled && query.length > 0,
    placeholderData: keepPreviousData,
    staleTime: 5_000,
  });
}

export function useCreateDirectoryMutation(root: string, path: string) {
  const { http } = useSystem();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (folderName: string) => {
      const fullPath = path ? `${path}/${folderName}` : folderName;
      return createDirectory(http, root, fullPath);
    },
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: fsListKey(root, path) });
    },
  });
}

export function useDeleteEntryMutation(root: string, currentPath: string) {
  const { http } = useSystem();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ path, toTrash }: { path: string; toTrash: boolean }) => deleteEntry(http, root, path, toTrash),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: fsListKey(root, currentPath) });
      void qc.invalidateQueries({ queryKey: ["trash"] });
    },
  });
}

export const trashKey = ["trash"] as const;

export function useTrashQuery(enabled: boolean) {
  const { http } = useSystem();
  return useQuery({ queryKey: trashKey, queryFn: () => listTrash(http), enabled });
}

export function useRestoreTrashMutation(root: string, currentPath: string) {
  const { http } = useSystem();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => restoreFromTrash(http, id),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: trashKey });
      void qc.invalidateQueries({ queryKey: fsListKey(root, currentPath) });
    },
  });
}

export function useDeleteFromTrashMutation() {
  const { http } = useSystem();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => deleteFromTrash(http, id),
    onSuccess: () => qc.invalidateQueries({ queryKey: trashKey }),
  });
}

export function useEmptyTrashMutation() {
  const { http } = useSystem();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: () => emptyTrash(http),
    onSuccess: () => qc.invalidateQueries({ queryKey: trashKey }),
  });
}

export function useMoveEntryMutation(root: string, currentPath: string) {
  const { http } = useSystem();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ from, to }: { from: string; to: string }) => moveEntry(http, root, from, to),
    onSuccess: (_data, { from, to }) => {
      void qc.invalidateQueries({ queryKey: fsListKey(root, currentPath) });
      void qc.invalidateQueries({ queryKey: fsListKey(root, dirOf(from)) });
      void qc.invalidateQueries({ queryKey: fsListKey(root, dirOf(to)) });
    },
  });
}

const BATCH_AT_ONCE = 6;

function foldersOf(steps: readonly { from: string; to: string }[], currentPath: string): Set<string> {
  return new Set([currentPath, ...steps.flatMap(({ from, to }) => [dirOf(from), dirOf(to)])]);
}

export function useUploadFilesMutation(root: string, currentPath: string) {
  const { http } = useSystem();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (items: { path: string; file: File }[]) =>
      settleEach(items, BATCH_AT_ONCE, ({ path, file }) => uploadFile(http, root, path, file)),
    onSettled: () => {
      void qc.invalidateQueries({ queryKey: fsListKey(root, currentPath) });
      void qc.invalidateQueries({ queryKey: trashKey });
    },
  });
}

export function useDeleteEntriesMutation(root: string, currentPath: string) {
  const { http } = useSystem();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ paths, toTrash }: { paths: string[]; toTrash: boolean }) =>
      settleEach(paths, BATCH_AT_ONCE, (p) => deleteEntry(http, root, p, toTrash)),
    onSettled: () => {
      void qc.invalidateQueries({ queryKey: fsListKey(root, currentPath) });
      void qc.invalidateQueries({ queryKey: trashKey });
    },
  });
}

export function useCopyEntriesMutation(root: string, currentPath: string) {
  const { http } = useSystem();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (copies: { from: string; to: string; numbered?: boolean }[]) =>
      settleEach(copies, BATCH_AT_ONCE, ({ from, to, numbered }) => copyEntry(http, root, from, to, numbered)),
    onSettled: (_data, _error, copies) => {
      for (const dir of foldersOf(copies, currentPath)) {
        void qc.invalidateQueries({ queryKey: fsListKey(root, dir) });
      }
    },
  });
}

export function useMoveEntriesMutation(root: string, currentPath: string) {
  const { http } = useSystem();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (moves: { from: string; to: string }[]) =>
      settleEach(moves, BATCH_AT_ONCE, ({ from, to }) => moveEntry(http, root, from, to)),
    onSettled: (_data, _error, moves) => {
      for (const dir of foldersOf(moves, currentPath)) {
        void qc.invalidateQueries({ queryKey: fsListKey(root, dir) });
      }
    },
  });
}

export function useUploadFileMutation(root: string, currentPath: string) {
  const { http } = useSystem();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ path, file }: { path: string; file: File }) => uploadFile(http, root, path, file),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: fsListKey(root, currentPath) });
      void qc.invalidateQueries({ queryKey: trashKey });
    },
  });
}
