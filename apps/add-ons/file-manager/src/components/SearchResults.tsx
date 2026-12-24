import { SearchX, AlertTriangle, CornerDownLeft } from "lucide-react";
import { cn } from "@imbatranim/ui";
import { ScrollArea } from "@imbatranim/ui";
import type { SearchHit } from "../api/filesApi";
import { EntryIcon } from "./EntryIcon";
import { parentOf, resultCountLabel, scopeLabel, truncationNote } from "../lib/searchPresentation";

type SearchResultsProps = {
  hits: SearchHit[];
  truncated: boolean;
  searching: boolean;
  stale: boolean;
  awaitingRun: boolean;
  error: boolean;
  query: string;
  contentMode: boolean;
  rootLabel: string;
  path: string;
  selectedPath: string | null;
  onSelect: (path: string) => void;
  onOpen: (hit: SearchHit) => void;
  /** On a touch-only screen a tap opens a hit; with a mouse a click selects it and a double-click opens it. */
  tapOpens: boolean;
  onDismiss: () => void;
  containerRef: React.RefObject<HTMLDivElement | null>;
};

export function SearchResults({
  hits,
  truncated,
  searching,
  stale,
  awaitingRun,
  error,
  query,
  contentMode,
  rootLabel,
  path,
  selectedPath,
  onSelect,
  onOpen,
  tapOpens,
  onDismiss,
  containerRef,
}: SearchResultsProps) {
  const scope = scopeLabel(rootLabel, path);

  function step(delta: number) {
    if (hits.length === 0) return;
    const current = hits.findIndex((h) => h.path === selectedPath);
    const next =
      current === -1 ? (delta > 0 ? 0 : hits.length - 1) : Math.min(hits.length - 1, Math.max(0, current + delta));
    onSelect(hits[next].path);
    containerRef.current?.querySelector(`[data-hit-index="${next}"]`)?.scrollIntoView({ block: "nearest" });
  }

  function handleKeyDown(e: React.KeyboardEvent<HTMLDivElement>) {
    if (e.key === "ArrowDown") {
      e.preventDefault();
      step(1);
      return;
    }
    if (e.key === "ArrowUp") {
      e.preventDefault();
      step(-1);
      return;
    }
    if (e.key === "Enter") {
      const hit = hits.find((h) => h.path === selectedPath);
      if (hit) {
        e.preventDefault();
        onOpen(hit);
      }
      return;
    }
    if (e.key === "Escape") {
      e.preventDefault();
      e.stopPropagation();
      onDismiss();
    }
  }

  return (
    <div className="flex min-w-0 flex-1 flex-col overflow-hidden">
      <div className="border-outline-variant bg-surface-container flex items-center gap-2 border-b px-2 py-1">
        <span className="font-ui text-on-surface text-control font-semibold">Results in {scope}</span>
        <span className="font-ui text-on-surface-variant text-label">
          {searching && hits.length === 0 ? "Searching…" : stale ? "Searching…" : resultCountLabel(hits.length)}
        </span>
        {contentMode && <span className="font-ui text-primary text-label">inside file contents</span>}
      </div>

      {truncated && (
        <div className="border-outline-variant bg-surface-container-low flex items-center gap-2 border-b px-2 py-1">
          <AlertTriangle size={12} className="text-tertiary shrink-0" />
          <span className="font-ui text-on-surface-variant text-label">{truncationNote(hits.length)}</span>
        </div>
      )}

      <ScrollArea className="min-h-0 flex-1">
        <div
          ref={containerRef}
          tabIndex={0}
          role="listbox"
          aria-label={`Search results in ${scope}`}
          onKeyDown={handleKeyDown}
          className="focus-visible:ring-primary min-h-full px-(--k-list-inset) outline-none focus-visible:ring-2 focus-visible:ring-inset"
        >
          {error ? (
            <Empty icon={<AlertTriangle size={32} strokeWidth={1} />} label="Search failed." />
          ) : awaitingRun ? (
            <Empty
              icon={<CornerDownLeft size={32} strokeWidth={1} />}
              label="Press Enter to search inside file contents."
            />
          ) : hits.length === 0 && searching ? (
            <Empty icon={<SearchX size={32} strokeWidth={1} />} label="Searching…" />
          ) : hits.length === 0 ? (
            <Empty
              icon={<SearchX size={32} strokeWidth={1} />}
              label={`No matches for “${query.trim()}” in ${scope}.`}
            />
          ) : (
            hits.map((hit, index) => {
              const folder = scopeLabel(rootLabel, parentOf(hit.path));
              const selected = hit.path === selectedPath;
              return (
                <div
                  key={hit.path}
                  data-hit-index={index}
                  role="option"
                  aria-selected={selected}
                  onClick={(e) => {
                    if (!tapOpens) onSelect(hit.path);
                    else if (e.detail <= 1) onOpen(hit);
                  }}
                  onDoubleClick={() => {
                    if (!tapOpens) onOpen(hit);
                  }}
                  className={cn(
                    "rounded-item flex cursor-default items-center gap-2 px-2 py-1 select-none",
                    selected ? "bg-primary-container text-on-primary-container" : "hover:bg-surface-container",
                  )}
                >
                  <span className="shrink-0">
                    <EntryIcon entry={hit} size={14} onSelectedRow={selected} />
                  </span>
                  <span className="font-content text-control truncate">{hit.name}</span>
                  <span
                    className={cn(
                      "font-ui text-label ml-auto shrink-0 truncate pl-2",
                      selected ? "text-on-primary-container/80" : "text-on-surface-variant",
                    )}
                  >
                    {folder}
                  </span>
                </div>
              );
            })
          )}
        </div>
      </ScrollArea>
    </div>
  );
}

function Empty({ icon, label }: { icon: React.ReactNode; label: string }) {
  return (
    <div className="text-on-surface-variant flex flex-col items-center justify-center gap-2 py-12">
      {icon}
      <span className="font-ui text-control px-4 text-center">{label}</span>
    </div>
  );
}
