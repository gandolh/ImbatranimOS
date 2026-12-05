import { useCallback, useState } from "react";
import type { FsEntry } from "../types";
import type { useDeleteEntriesMutation, useDeleteEntryMutation } from "../queries/filesQueries";

export type DeleteRequest = { kind: "single"; target: FsEntry } | { kind: "batch" } | null;

type UseDeleteFlowArgs = {
  selected: Set<string>;
  setSelected: React.Dispatch<React.SetStateAction<Set<string>>>;
  deleteMutation: ReturnType<typeof useDeleteEntryMutation>;
  deleteManyMutation: ReturnType<typeof useDeleteEntriesMutation>;
  onError: (message: string) => void;
  trashEnabled: boolean;
  onTrashed: (label: string, count: number) => void;
};

export function useDeleteFlow({
  selected,
  setSelected,
  deleteMutation,
  deleteManyMutation,
  onError,
  trashEnabled,
  onTrashed,
}: UseDeleteFlowArgs) {
  const [request, setRequest] = useState<DeleteRequest>(null);
  const [permanent, setPermanent] = useState(false);

  const requestSingle = useCallback((entry: FsEntry, forcePermanent = false) => {
    setPermanent(forcePermanent);
    setRequest({ kind: "single", target: entry });
  }, []);

  const requestBatch = useCallback(
    (forcePermanent = false) => {
      if (selected.size === 0) return;
      setPermanent(forcePermanent);
      setRequest({ kind: "batch" });
    },
    [selected],
  );

  const cancel = useCallback(() => setRequest(null), []);

  const confirm = useCallback(async () => {
    if (request?.kind === "batch") {
      const paths = Array.from(selected);
      const toTrash = trashEnabled && !permanent;
      const results = await deleteManyMutation.mutateAsync({ paths, toTrash });
      const failedPaths = paths.filter((_, i) => results[i].status === "rejected");
      setSelected(new Set(failedPaths));
      if (failedPaths.length > 0) {
        onError(`Could not delete ${failedPaths.length} item${failedPaths.length !== 1 ? "s" : ""}.`);
      }
      const moved = paths.length - failedPaths.length;
      if (moved > 0 && toTrash) onTrashed(`${moved} items`, moved);
    } else if (request?.kind === "single") {
      const target = request.target;
      const toTrash = trashEnabled && !permanent;
      try {
        await deleteMutation.mutateAsync({ path: target.path, toTrash });
        setSelected((prev) => {
          const next = new Set(prev);
          next.delete(target.path);
          return next;
        });
        if (toTrash) onTrashed(target.name, 1);
      } catch {
        onError(`Could not delete "${target.name}".`);
      }
    }
    setRequest(null);
  }, [request, selected, deleteMutation, deleteManyMutation, setSelected, onError, trashEnabled, permanent, onTrashed]);

  const dialogOpen = request !== null;
  const deleteCount = request?.kind === "batch" ? selected.size : 1;
  const deleteLabel =
    request?.kind === "batch"
      ? `${selected.size} item${selected.size !== 1 ? "s" : ""}`
      : request?.kind === "single"
        ? request.target.name
        : undefined;

  return {
    willTrash: trashEnabled && !permanent,
    requestSingle,
    requestBatch,
    cancel,
    confirm,
    dialogOpen,
    deleteCount,
    deleteLabel,
    isPending: deleteMutation.isPending || deleteManyMutation.isPending,
  };
}
