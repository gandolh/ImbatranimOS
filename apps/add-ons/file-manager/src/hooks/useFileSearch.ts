import { useCallback, useState } from "react";
import { useSearchQuery } from "../queries/filesQueries";
import type { SearchHit } from "../api/filesApi";
import { useDebouncedValue } from "../lib/useDebouncedValue";

export type FileSearchState = {
  hits: SearchHit[];
  truncated: boolean;
  searching: boolean;
  stale: boolean;
  awaitingRun: boolean;
  error: boolean;
  run: () => void;
};

const NAME_DEBOUNCE_MS = 300;

export function useFileSearch(root: string, path: string, query: string, contentMode: boolean): FileSearchState {
  const trimmed = query.trim();
  const debounced = useDebouncedValue(trimmed, NAME_DEBOUNCE_MS);
  const [latched, setLatched] = useState("");

  const run = useCallback(() => setLatched(trimmed), [trimmed]);

  const effective = contentMode ? (latched !== "" && latched === trimmed ? latched : "") : debounced;

  const q = useSearchQuery(root, path, effective, contentMode, trimmed.length > 0);

  const idle = effective === "";
  const debouncePending = !contentMode && trimmed !== debounced;

  return {
    hits: idle ? [] : (q.data?.items ?? []),
    truncated: idle ? false : Boolean(q.data?.truncated),
    searching: trimmed.length > 0 && (debouncePending || (!idle && q.isFetching)),
    stale: !idle && q.isPlaceholderData,
    awaitingRun: contentMode && trimmed.length > 0 && idle,
    error: !idle && q.isError,
    run,
  };
}
