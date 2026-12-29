import { useEffect, useRef, useState, useCallback } from "react";
import { PaletteDialog } from "@imbatranim/ui";
import { Search } from "lucide-react";
import { cn } from "@imbatranim/ui";
import { searchAllSources, activateItem, type CommandItem } from "../commands/CommandSourcesRegistry";
import { appsFirst } from "../commands/coreSources";

/** A search under way. `found` is null when a later one took its place. */
type Search = { text: string; found: Promise<CommandItem[] | null> };

type Props = {
  open: boolean;
  onClose: () => void;
};

export function CommandPalette({ open, onClose }: Props) {
  const [query, setQuery] = useState("");
  // The list, and the text it was found for: null until the first one is there.
  const [list, setList] = useState<{ for: string | null; items: CommandItem[] }>({ for: null, items: [] });
  const { items } = list;
  const [selectedIndex, setSelectedIndex] = useState(0);
  const [loading, setLoading] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLUListElement>(null);
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const searchRef = useRef<Search | null>(null);
  const keyboardNavRef = useRef(false);
  /** An Enter came before the list for its text, which opens its first result when it is there. */
  const enterWaitsRef = useRef(false);

  const close = useCallback(() => {
    enterWaitsRef.current = false;
    onClose();
  }, [onClose]);

  const search = useCallback((text: string) => {
    if (debounceRef.current) clearTimeout(debounceRef.current);
    if (searchRef.current?.text === text) return searchRef.current.found;
    setLoading(true);
    const mine: Search = {
      text,
      found: searchAllSources(text).then((results) => {
        if (searchRef.current !== mine) return null;
        searchRef.current = null;
        const found = appsFirst(results, text);
        setLoading(false);
        setList({ for: text, items: found });
        setSelectedIndex(0);
        return found;
      }),
    };
    searchRef.current = mine;
    return mine.found;
  }, []);

  const openFirst = useCallback(
    async (text: string) => {
      if (enterWaitsRef.current) return;
      enterWaitsRef.current = true;
      const found = await search(text);
      if (!found || !enterWaitsRef.current) return;
      enterWaitsRef.current = false;
      if (found.length === 0) return;
      activateItem(found[0]);
      close();
    },
    [search, close],
  );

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
    debounceRef.current = setTimeout(() => void search(query), 80);
    return () => {
      if (debounceRef.current) clearTimeout(debounceRef.current);
      // Another letter, or a close from outside, takes a waiting Enter back.
      enterWaitsRef.current = false;
    };
  }, [query, open, search]);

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
        if (list.for !== query) {
          void openFirst(query);
        } else if (items[selectedIndex]) {
          activateItem(items[selectedIndex]);
          close();
        }
      } else if (e.key === "Escape") {
        e.preventDefault();
        close();
      }
    },
    [list.for, items, query, selectedIndex, openFirst, close],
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
        if (!isOpen) close();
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
                          close();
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
