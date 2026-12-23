import { useSyncExternalStore } from "react";

/** Files that were copied or cut, by their paths under one root. `moving` while a paste is moving them. */
export type HeldFiles = {
  root: string;
  mode: "copy" | "cut";
  entries: readonly { name: string; path: string }[];
  moving?: boolean;
};

let held: HeldFiles | null = null;
const listeners = new Set<() => void>();

function put(next: HeldFiles | null): void {
  held = next;
  for (const tell of [...listeners]) tell();
}

/** One for the whole page: every window of Files and the desktop share it. A reload empties it. */
export const fileClipboard = {
  get: (): HeldFiles | null => held,

  hold(root: string, mode: HeldFiles["mode"], entries: HeldFiles["entries"]): void {
    if (entries.length > 0) put({ root, mode, entries: entries.map(({ name, path }) => ({ name, path })) });
  },

  clear: (): void => put(null),

  /**
   * Says that `cut` is on its way, so that no second paste takes it too. Call what it returns when the move has
   * ended, with the paths that could not be moved: only those stay, unless something else was copied meanwhile.
   */
  startMove(cut: HeldFiles): (failed: ReadonlySet<string>) => void {
    const onItsWay = { ...cut, moving: true };
    put(onItsWay);
    return (failed) => {
      if (held !== onItsWay) return;
      const left = cut.entries.filter((e) => failed.has(e.path));
      put(left.length > 0 ? { ...cut, entries: left } : null);
    };
  },

  subscribe(listener: () => void): () => void {
    listeners.add(listener);
    return () => listeners.delete(listener);
  },
};

export function useHeldFiles(): HeldFiles | null {
  return useSyncExternalStore(fileClipboard.subscribe, fileClipboard.get);
}

/** Whether a paste works in `root`: a copy can't cross to another one. */
export function canPasteInto(files: HeldFiles | null, root: string): files is HeldFiles {
  return files !== null && files.root === root && files.moving !== true;
}
