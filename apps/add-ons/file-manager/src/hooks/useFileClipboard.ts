import { useCallback, useState } from "react";
import type { FsEntry } from "../types";
import type { useCopyEntriesMutation, useMoveEntriesMutation } from "../queries/filesQueries";
import { isNoOpPaste, pasteFailureMessage, pasteMoves } from "../lib/pasteBatch";

export type ClipboardContents = {
  entries: FsEntry[];
  mode: "copy" | "cut";
};

type UseFileClipboardArgs = {
  path: string;
  copyMutation: ReturnType<typeof useCopyEntriesMutation>;
  moveMutation: ReturnType<typeof useMoveEntriesMutation>;
  onError: (message: string) => void;
};

export function useFileClipboard({ path, copyMutation, moveMutation, onError }: UseFileClipboardArgs) {
  const [clipboard, setClipboard] = useState<ClipboardContents | null>(null);

  const copy = useCallback((entries: FsEntry[]) => {
    if (entries.length > 0) setClipboard({ entries, mode: "copy" });
  }, []);
  const cut = useCallback((entries: FsEntry[]) => {
    if (entries.length > 0) setClipboard({ entries, mode: "cut" });
  }, []);
  const clear = useCallback(() => setClipboard(null), []);

  const paste = useCallback(async () => {
    if (!clipboard) return;
    const moves = pasteMoves(clipboard.entries, path);
    const real = moves.filter((m) => !isNoOpPaste(m));
    if (real.length === 0) {
      onError(clipboard.entries.length === 1 ? `“${moves[0].name}” is already here.` : "Those items are already here.");
      return;
    }

    const mutate = clipboard.mode === "copy" ? copyMutation : moveMutation;
    const results = await mutate.mutateAsync(real.map((m) => ({ from: m.from, to: m.to })));
    const failed = real.filter((_, i) => results[i].status === "rejected");

    if (clipboard.mode === "cut") {
      if (failed.length === 0) setClipboard(null);
      else {
        const failedPaths = new Set(failed.map((m) => m.from));
        setClipboard({
          mode: "cut",
          entries: clipboard.entries.filter((e) => failedPaths.has(e.path)),
        });
      }
    }

    const message = pasteFailureMessage(clipboard.mode, failed, real.length);
    if (message) onError(message);
  }, [clipboard, path, copyMutation, moveMutation, onError]);

  return { clipboard, copy, cut, clear, paste };
}
