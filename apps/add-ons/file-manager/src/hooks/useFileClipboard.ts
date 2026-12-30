import { useCallback } from "react";
import { canPasteInto, fileClipboard, useHeldFiles } from "@imbatranim/ui";
import type { FsEntry } from "../types";
import type { useCopyEntriesMutation, useMoveEntriesMutation } from "../queries/filesQueries";
import { isNoOpPaste, pasteFailureMessage, pasteMoves } from "../lib/pasteBatch";
import { errorMessage } from "../api/archiveApi";

type UseFileClipboardArgs = {
  root: string;
  path: string;
  copyMutation: ReturnType<typeof useCopyEntriesMutation>;
  moveMutation: ReturnType<typeof useMoveEntriesMutation>;
  onError: (message: string) => void;
};

function firstReason(results: readonly PromiseSettledResult<unknown>[]): string | undefined {
  const rejected = results.find((result) => result.status === "rejected");
  return rejected && errorMessage(rejected.reason);
}

/** Files' side of the clipboard that all its windows and the desktop share. */
export function useFileClipboard({ root, path, copyMutation, moveMutation, onError }: UseFileClipboardArgs) {
  const clipboard = useHeldFiles();

  const copy = useCallback((entries: FsEntry[]) => fileClipboard.hold(root, "copy", entries), [root]);
  const cut = useCallback((entries: FsEntry[]) => fileClipboard.hold(root, "cut", entries), [root]);

  const paste = useCallback(async () => {
    const held = fileClipboard.get();
    if (!canPasteInto(held, root)) return;
    const moves = pasteMoves(held.entries, path);

    if (held.mode === "copy") {
      const results = await copyMutation.mutateAsync(
        moves.map((m) => ({ from: m.from, to: m.to, numbered: isNoOpPaste(m) })),
      );
      const failed = moves.filter((_, i) => results[i].status === "rejected");
      const message = pasteFailureMessage("copy", failed, moves.length, firstReason(results));
      if (message) onError(message);
      return;
    }

    const real = moves.filter((m) => !isNoOpPaste(m));
    if (real.length === 0) {
      onError(moves.length === 1 ? `“${moves[0].name}” is already here.` : "Those items are already here.");
      return;
    }
    const endMove = fileClipboard.startMove(held);
    const results = await moveMutation.mutateAsync(real.map((m) => ({ from: m.from, to: m.to })));
    const failed = real.filter((_, i) => results[i].status === "rejected");
    endMove(new Set(failed.map((m) => m.from)));
    const message = pasteFailureMessage("cut", failed, real.length, firstReason(results));
    if (message) onError(message);
  }, [root, path, copyMutation, moveMutation, onError]);

  return { clipboard, canPaste: canPasteInto(clipboard, root), copy, cut, clear: fileClipboard.clear, paste };
}
