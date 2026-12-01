import { useCallback, useEffect, useSyncExternalStore } from "react";
import { useSystem } from "../systemContext";
import type { FileChoice, PickDirectoryOptions, PickOpenOptions, PickSaveOptions } from "../system";

export type OpenedFile = FileChoice;

type OpenPayload = { openPath?: string; root?: string };

const fileMap = new Map<string, OpenedFile>();
const listeners = new Set<() => void>();

function latch(windowId: string, file: OpenedFile): void {
  const prev = fileMap.get(windowId);
  if (prev && prev.root === file.root && prev.path === file.path) return;
  fileMap.set(windowId, file);
  listeners.forEach((l) => l());
}

function subscribe(l: () => void): () => void {
  listeners.add(l);
  return () => listeners.delete(l);
}

export function resetOpenedFilesForTest(): void {
  fileMap.clear();
  listeners.forEach((l) => l());
}

export function useOpenIntent(): OpenedFile | null {
  const system = useSystem();
  const windowId = system.windowId;

  useEffect(() => {
    if (windowId === null) return;
    return system.intents.onIntent((payload) => {
      const p = payload as OpenPayload | undefined;
      if (p && typeof p.openPath === "string" && typeof p.root === "string") {
        latch(windowId, { root: p.root, path: p.openPath });
      }
    });
  }, [system, windowId]);

  return useSyncExternalStore(subscribe, () => (windowId === null ? null : (fileMap.get(windowId) ?? null)));
}

export function useFileDialog() {
  const system = useSystem();

  const openFile = useCallback(
    async (opts: PickOpenOptions = {}): Promise<FileChoice | null> => {
      const choice = await system.fs.pickOpen(opts);
      if (choice && system.windowId !== null) latch(system.windowId, choice);
      if (choice) system.fs.recordRecent(choice.root, choice.path);
      return choice;
    },
    [system],
  );

  const saveFile = useCallback(
    async (opts: PickSaveOptions = {}): Promise<FileChoice | null> => {
      const choice = await system.fs.pickSave(opts);
      if (choice) system.fs.recordRecent(choice.root, choice.path);
      return choice;
    },
    [system],
  );

  const pickDirectory = useCallback((opts: PickDirectoryOptions = {}) => system.fs.pickDirectory(opts), [system]);

  return { openFile, saveFile, pickDirectory };
}
