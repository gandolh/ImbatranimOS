import { useEffect, useRef, useState, useCallback } from "react";
import { PaletteDialog } from "@imbatranim/ui";
import { Search } from "lucide-react";
import { cn } from "@imbatranim/ui";
import { searchAllSources, activateItem, type CommandItem } from "../commands/CommandSourcesRegistry";
import { appsFirst } from "../commands/coreSources";

type Props = {
  open: boolean;
  onClose: () => void;
};

export function CommandPalette({ open, onClose }: Props) {
  const [query, setQuery] = useState("");
  const [items, setItems] = useState<CommandItem[]>([]);
  const [selectedIndex, setSelectedIndex] = useState(0);
  const [loading, setLoading] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLUListElement>(null);
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const reqIdRef = useRef(0);
  const keyboardNavRef = useRef(false);

  const [prevOpen, setPrevOpen] = useState(open);
  if (open !== prevOpen) {
    setPrevOpen(open);
    if (open) {
      setQuery("");
      setSelectedIndex(0);
    }
  }

  useEffect(() => {
    if (!open) return;
    const t = setTimeout(() => inputRef.current?.focus(), 30);
    return () => clearTimeout(t);
  }, [open]);

  useEffect(() => {
    if (!open) return;

    if (debounceRef.current) clearTimeout(debounceRef.current);

    debounceRef.current = setTimeout(() => void run(), 80);
    async function run() {
      const reqId = ++reqIdRef.current;
      setLoading(true);
      try {
        const results = await searchAllSources(query);
        if (reqId !== reqIdRef.current) return;
        setItems(appsFirst(results, query));
        setSelectedIndex(0);
      } finally {
        if (reqId === reqIdRef.current) setLoading(false);
      }
    }

    return () => {
      if (debounceRef.current) clearTimeout(debounceRef.current);
    };
  }, [query, open]);

  const handleKeyDown = useCallback(
    (e: React.KeyboardEvent) => {
      if (e.key === "ArrowDown") {
        e.preventDefault();
        keyboardNavRef.current = true;
        setSelectedIndex((i) => Math.min(i + 1, items.length - 1));
      } else if (e.key === "ArrowUp") {
        e.preventDefault();
        keyboardNavRef.current = true;
        setSelectedIndex((i) => Math.max(i - 1, 0));
      } else if (e.key === "Enter") {
        e.preventDefault();
        if (items[selectedIndex]) {
          activateItem(items[selectedIndex]);
          onClose();
        }
      } else if (e.key === "Escape") {
        e.preventDefault();
        onClose();
      }
    },
    [items, selectedIndex, onClose],
  );

  useEffect(() => {
    if (!keyboardNavRef.current) return;
    keyboardNavRef.current = false;
    const el = listRef.current?.querySelector<HTMLElement>('[aria-selected="true"]');
    el?.scrollIntoView({ block: "nearest" });
  }, [selectedIndex]);

  const grouped = items.reduce<Record<string, CommandItem[]>>((acc, item) => {
    (acc[item.group] ??= []).push(item);
    return acc;
  }, {});

  return (
    <PaletteDialog
      open={open}
      onOpenChange={(isOpen) => {
        if (!isOpen) onClose();
      }}
      label="Command palette"
      onKeyDown={handleKeyDown}
    >
      {/* The field fills its band, so a tap anywhere in it lands in the field. */}
      <div className="border-outline-variant bg-surface-container-low flex items-stretch gap-2 border-b-2 px-3">
        <Search size={14} className="text-on-surface-variant shrink-0 self-center" />
        <input
          ref={inputRef}
          type="text"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search apps, files, bookmarks…"
          className={cn(
            "focus-visible:ring-primary min-w-0 flex-1 bg-transparent py-2 outline-none focus-visible:ring-2 focus-visible:ring-inset",
            "touch:min-h-target",
            "text-on-surface font-ui text-body",
            "placeholder:text-on-surface-variant",
          )}
          autoComplete="off"
          spellCheck={false}
        />
        <kbd className="rounded-small border-outline-variant bg-surface-container text-on-surface-variant font-ui text-label self-center border px-1 py-0.5">
          ESC
        </kbd>
      </div>

      <div className="max-h-[360px] overflow-y-auto">
        {loading && items.length === 0 && (
          <div className="text-on-surface-variant font-ui text-control px-3 py-4 text-center">Searching…</div>
        )}

        {!loading && items.length === 0 && (
          <div className="text-on-surface-variant font-ui text-control px-3 py-4 text-center">
            {query ? "No results." : "Type to search."}
          </div>
        )}

        {items.length > 0 && (
          <ul ref={listRef} role="listbox" aria-label="Command palette results">
            {Object.entries(grouped).map(([group, groupItems]) => {
              const groupStartIndex = items.indexOf(groupItems[0]);
              return (
                <li key={group} role="presentation">
                  <div className="border-outline-variant bg-surface-container text-on-surface-variant font-ui text-label border-b px-3 py-1 font-semibold">
                    {group}
                  </div>
                  {groupItems.map((item, localIdx) => {
                    const globalIdx = groupStartIndex + localIdx;
                    const isSelected = globalIdx === selectedIndex;
                    return (
                      <div
                        key={item.id}
                        role="option"
                        aria-selected={isSelected}
                        className={cn(
                          "rounded-item mx-(--k-list-inset) flex cursor-pointer flex-col justify-center px-3 py-1.5",
                          "touch:min-h-target",
                          "border-outline-variant/40 apricot:border-transparent border-b",
                          isSelected
                            ? "bg-primary-container text-on-primary-container"
                            : "text-on-surface hover:bg-surface-container-low",
                        )}
                        onMouseEnter={() => setSelectedIndex(globalIdx)}
                        onClick={() => {
                          activateItem(item);
                          onClose();
                        }}
                      >
                        {/* A long name or path ends in an ellipsis in its row, so the list never scrolls sideways. A tight
                            leading, not none: the ellipsis clips the line box, and a "y" reaches below a line of 1. */}
                        <span className="font-ui text-body truncate leading-tight font-medium">{item.label}</span>
                        {item.subtitle && (
                          <span
                            title={item.subtitle}
                            className={cn(
                              "font-ui text-label truncate leading-tight",
                              isSelected ? "text-on-primary-container/70" : "text-on-surface-variant",
                            )}
                          >
                            {item.subtitle}
                          </span>
                        )}
                      </div>
                    );
                  })}
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </PaletteDialog>
  );
}
