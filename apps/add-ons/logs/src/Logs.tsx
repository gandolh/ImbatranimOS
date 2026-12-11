import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { AlertTriangle, ChevronDown, ChevronRight, RefreshCw, ScrollText, Search, X } from "lucide-react";
import { Button, Toggle, ToggleGroup, cn, useSystem, useVirtualList, useWindowVisible } from "@imbatranim/ui";
import { eventLabel, formatWhen, summarise, type LogEntry, type LogLevel } from "./lib/logFormat";
import { errorMessage, fetchLogs } from "./lib/logsApi";
import { APP_NAME } from "./appName";

const FOLLOW_MS = 3000;
const ROW_HEIGHT = 30;

const LEVELS: { id: LogLevel; label: string }[] = [
  { id: "info", label: "Info" },
  { id: "warn", label: "Warnings" },
  { id: "error", label: "Errors" },
];

export function Logs() {
  const system = useSystem();
  const [level, setLevel] = useState<LogLevel | null>(null);
  const [query, setQuery] = useState("");
  const [follow, setFollow] = useState(false);
  const [entries, setEntries] = useState<LogEntry[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [expanded, setExpanded] = useState<number | null>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  const notifiedRef = useRef(false);

  const load = useCallback(
    async (quiet: boolean) => {
      if (!quiet) setLoading(true);
      try {
        const page = await fetchLogs(system.http, {
          level: level ?? undefined,
          q: query.trim() || undefined,
        });
        setEntries(page.entries);
        setError(null);
      } catch (err) {
        const message = errorMessage(err);
        setError(message);
        if (!notifiedRef.current) {
          notifiedRef.current = true;
          system.notify({ title: "Cannot read the log", body: message, level: "error" });
        }
      } finally {
        setLoading(false);
      }
    },
    [level, query, system],
  );

  useEffect(() => {
    const id = window.setTimeout(() => void load(false), 250);
    return () => window.clearTimeout(id);
  }, [load]);

  const visible = useWindowVisible();
  const hiddenWhileFollowing = useRef(false);
  useEffect(() => {
    if (!follow) return;
    if (!visible) {
      hiddenWhileFollowing.current = true;
      return;
    }
    if (hiddenWhileFollowing.current) {
      hiddenWhileFollowing.current = false;
      void load(true);
    }
    const id = window.setInterval(() => void load(true), FOLLOW_MS);
    return () => window.clearInterval(id);
  }, [follow, visible, load]);

  const rows = useVirtualList({
    count: entries.length,
    getScrollElement: () => scrollRef.current,
    estimateSize: () => ROW_HEIGHT,
  });

  const counts = useMemo(() => {
    const out = { info: 0, warn: 0, error: 0 };
    for (const e of entries) out[e.level]++;
    return out;
  }, [entries]);

  return (
    <div className="bg-surface text-on-surface flex h-full flex-col">
      <div className="border-outline-variant bg-surface-container-low flex flex-wrap items-center gap-1.5 border-b px-2 py-1.5">
        <ScrollText size={14} strokeWidth={1.75} className="text-primary shrink-0" />
        <span className="text-control font-bold tracking-tight">{APP_NAME}</span>

        <div className="rounded-control border-outline-variant bg-surface-container-lowest flex min-w-[140px] flex-1 items-center gap-1 border px-1.5">
          <Search size={11} className="text-on-surface-variant shrink-0" />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Escape") setQuery("");
            }}
            placeholder="Filter the log…"
            aria-label="Filter the log"
            className="font-content text-on-surface placeholder:text-on-surface-variant focus-visible:ring-primary text-control min-w-0 flex-1 bg-transparent py-1 outline-none focus-visible:ring-2 focus-visible:ring-inset"
          />
          {query !== "" && (
            <Button variant="ghost" size="sm" aria-label="Clear filter" onClick={() => setQuery("")}>
              <X size={11} />
            </Button>
          )}
        </div>

        <ToggleGroup
          aria-label="Level"
          value={level ? [level] : []}
          onValueChange={(next) => setLevel((next[0] as LogLevel | undefined) ?? null)}
          className="contents"
        >
          {LEVELS.map((l) => (
            <Toggle
              key={l.id}
              value={l.id}
              className={({ pressed }) =>
                cn(
                  "focus-visible:ring-primary border-outline-variant rounded-control text-label border px-2 py-1 transition-colors focus-visible:ring-2 focus-visible:ring-inset",
                  pressed
                    ? "bg-primary-container text-on-primary-container border-primary"
                    : "hover:bg-surface-container-high",
                )
              }
            >
              {l.label}
            </Toggle>
          ))}
        </ToggleGroup>

        <Toggle
          pressed={follow}
          onPressedChange={setFollow}
          title="Re-read the newest entries every few seconds"
          className={cn(
            "focus-visible:ring-primary border-outline-variant rounded-control text-label border px-2 py-1 transition-colors focus-visible:ring-2 focus-visible:ring-inset",
            follow
              ? "bg-primary-container text-on-primary-container border-primary"
              : "hover:bg-surface-container-high",
          )}
        >
          Follow
        </Toggle>
        <Button
          variant="ghost"
          size="sm"
          aria-label={loading ? "Refreshing" : "Refresh"}
          aria-busy={loading}
          onClick={() => void load(false)}
        >
          <RefreshCw size={12} className={cn(loading && "text-primary motion-safe:animate-spin")} />
        </Button>
      </div>

      {error && (
        <div className="bg-error-container text-on-error-container text-label flex items-start gap-1.5 px-2 py-1">
          <AlertTriangle size={12} className="mt-px shrink-0" />
          <span>{error}</span>
        </div>
      )}

      <div ref={scrollRef} className="custom-scrollbar min-h-0 flex-1 overflow-auto">
        {entries.length === 0 ? (
          <div className="text-on-surface-variant text-control px-3 py-4">
            {loading
              ? "Reading the log…"
              : query || level
                ? "Nothing in the log matches that."
                : "The log is empty. Events appear here as the machine does things."}
          </div>
        ) : (
          <div style={{ height: rows.getTotalSize(), position: "relative" }}>
            {rows.getVirtualItems().map((row) => {
              const entry = entries[row.index];
              return (
                <div
                  key={row.key}
                  ref={rows.measureElement}
                  data-index={row.index}
                  style={{
                    position: "absolute",
                    top: 0,
                    left: 0,
                    width: "100%",
                    transform: `translateY(${row.start}px)`,
                  }}
                >
                  <Row
                    entry={entry}
                    open={expanded === row.index}
                    onToggle={() => setExpanded((current) => (current === row.index ? null : row.index))}
                  />
                </div>
              );
            })}
          </div>
        )}
      </div>

      <div className="border-outline-variant text-on-surface-variant font-ui text-label flex items-center gap-3 border-t px-2 py-1">
        <span>{entries.length} entries</span>
        {counts.warn > 0 && <span>{counts.warn} warnings</span>}
        {counts.error > 0 && <span className="text-error">{counts.error} errors</span>}
        <span className="flex-1" />
        <span>Newest first</span>
      </div>
    </div>
  );
}

function Row({ entry, open, onToggle }: { entry: LogEntry; open: boolean; onToggle: () => void }) {
  const when = formatWhen(entry.t);
  return (
    <div className="border-outline-variant/50 border-b">
      <button
        onClick={onToggle}
        aria-expanded={open}
        className="hover:bg-surface-container-low focus-visible:ring-primary text-label [@media(hover:none)_and_(pointer:coarse)]:min-h-target flex w-full items-center gap-2 px-2 py-1 text-left outline-none focus-visible:ring-2 focus-visible:ring-inset"
      >
        {open ? (
          <ChevronDown size={11} className="text-on-surface-variant shrink-0" />
        ) : (
          <ChevronRight size={11} className="text-on-surface-variant shrink-0" />
        )}
        <span
          className={cn(
            "w-1 shrink-0 self-stretch",
            entry.level === "error" ? "bg-error" : entry.level === "warn" ? "bg-primary" : "bg-outline-variant",
          )}
        />
        <span
          className="text-on-surface-variant w-[92px] shrink-0 tabular-nums"
          title={`${when.clock} · ${when.relative}`}
        >
          {when.clock}
        </span>
        <span className="w-[130px] shrink-0 truncate font-semibold">{eventLabel(entry.event)}</span>
        <span className="min-w-0 flex-1 truncate">{summarise(entry)}</span>
        {entry.source === "client" && (
          <span
            className="text-on-surface-variant text-label shrink-0"
            title="Reported by the browser, not observed by the server"
          >
            browser
          </span>
        )}
        <span className="text-on-surface-variant text-label shrink-0 tabular-nums">{when.relative}</span>
      </button>
      {open && (
        <pre className="bg-surface-container-lowest text-on-surface-variant text-label overflow-auto px-3 py-1.5 font-mono whitespace-pre-wrap">
          {JSON.stringify(entry, null, 2)}
        </pre>
      )}
    </div>
  );
}
