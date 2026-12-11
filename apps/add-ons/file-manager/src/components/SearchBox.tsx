import { Search, X, FileSearch, Loader2 } from "lucide-react";
import { cn } from "@imbatranim/ui";
import { Toggle, Tooltip } from "@imbatranim/ui";
import { scopeLabel } from "../lib/searchPresentation";
import { TOUCH_ONLY, useMedia } from "../hooks/useMedia";

type SearchBoxProps = {
  value: string;
  onChange: (value: string) => void;
  rootLabel: string;
  path: string;
  contentMode: boolean;
  onToggleContentMode: () => void;
  onRun: () => void;
  onClear: () => void;
  onStepIntoResults: () => void;
  searching: boolean;
  inputRef: React.RefObject<HTMLInputElement | null>;
};

export function SearchBox({
  value,
  onChange,
  rootLabel,
  path,
  contentMode,
  onToggleContentMode,
  onRun,
  onClear,
  onStepIntoResults,
  searching,
  inputRef,
}: SearchBoxProps) {
  const touch = useMedia(TOUCH_ONLY);
  const scope = scopeLabel(rootLabel, path);
  return (
    <div className="flex items-center gap-1">
      <div
        className={cn(
          "rounded-control border-outline-variant bg-surface-container-lowest flex items-center gap-1 border px-1.5",
          "focus-within:border-primary",
        )}
      >
        {searching ? (
          <Loader2
            size={12}
            role="img"
            aria-label="Searching"
            className="text-primary shrink-0 motion-safe:animate-spin"
          />
        ) : (
          <Search size={12} className="text-on-surface-variant shrink-0" />
        )}
        <input
          ref={inputRef}
          type="search"
          value={value}
          aria-label="Search this folder"
          placeholder={`Search ${scope}`}
          onChange={(e) => onChange(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Escape") {
              e.preventDefault();
              e.stopPropagation();
              onClear();
              return;
            }
            if (e.key === "Enter") {
              e.preventDefault();
              onRun();
              return;
            }
            if (e.key === "ArrowDown") {
              e.preventDefault();
              onStepIntoResults();
            }
          }}
          className={cn(
            "focus-visible:ring-primary font-content text-on-surface text-control w-44 bg-transparent py-0.5 outline-none focus-visible:ring-2 focus-visible:ring-inset",
            "placeholder:text-on-surface-variant",
            touch && "min-h-target",
            "[&::-webkit-search-cancel-button]:hidden",
          )}
        />
        {value && (
          <button
            type="button"
            aria-label="Clear search"
            onClick={onClear}
            className="text-on-surface-variant hover:text-on-surface focus-visible:ring-primary shrink-0 outline-none focus-visible:ring-2 focus-visible:ring-inset"
          >
            <X size={11} />
          </button>
        )}
      </div>

      <Tooltip
        content={
          contentMode
            ? "Searching inside files. Press Enter to run"
            : "Also search inside file contents (runs on Enter)"
        }
      >
        <Toggle
          aria-label="Search inside files"
          pressed={contentMode}
          onPressedChange={onToggleContentMode}
          className={cn(
            "focus-visible:ring-primary rounded-control flex shrink-0 items-center justify-center border focus-visible:ring-2 focus-visible:ring-inset",
            touch ? "size-target" : "h-[22px] w-[22px]",
            contentMode
              ? "border-primary bg-primary-container text-on-primary-container"
              : "border-outline-variant text-on-surface-variant hover:text-on-surface",
          )}
        >
          <FileSearch size={12} />
        </Toggle>
      </Tooltip>
    </div>
  );
}
