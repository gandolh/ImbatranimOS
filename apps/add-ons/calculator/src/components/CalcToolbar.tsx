import { Check, Copy, ListOrdered } from "lucide-react";
import { Toggle, cn } from "@imbatranim/ui";

export function CalcToolbar({
  memory,
  onMemoryClear,
  onMemoryRecall,
  onMemoryAdd,
  onMemorySubtract,
  tapeOpen,
  onToggleTape,
  onCopy,
  copied,
  copyTitle,
  copyEnabled,
}: {
  memory: number | null;
  onMemoryClear: () => void;
  onMemoryRecall: () => void;
  onMemoryAdd: () => void;
  onMemorySubtract: () => void;
  tapeOpen: boolean;
  onToggleTape: () => void;
  onCopy: () => void;
  copied: boolean;
  copyTitle: string;
  copyEnabled: boolean;
}) {
  const key =
    "font-ui rounded-control border-outline-variant text-on-surface hover:bg-surface-container-high " +
    "h-6 border px-1.5 text-label font-semibold disabled:opacity-40 outline-none focus-visible:ring-primary focus-visible:ring-2 focus-visible:ring-inset " +
    "[@media(hover:none)_and_(pointer:coarse)]:min-h-target [@media(hover:none)_and_(pointer:coarse)]:min-w-target [@media(hover:none)_and_(pointer:coarse)]:[&>svg:only-child]:mx-auto";

  return (
    <div className="border-outline-variant bg-surface-container-low flex flex-none items-center gap-1 border-b px-2 py-1">
      <button type="button" className={key} onClick={onMemoryClear} disabled={memory === null} title="Clear memory">
        MC
      </button>
      <button type="button" className={key} onClick={onMemoryRecall} disabled={memory === null} title="Recall memory">
        MR
      </button>
      <button type="button" className={key} onClick={onMemoryAdd} title="Add the display to memory">
        M+
      </button>
      <button type="button" className={key} onClick={onMemorySubtract} title="Subtract the display from memory">
        M−
      </button>
      <span
        className={cn(
          "font-ui text-label min-w-0 flex-1 truncate tabular-nums",
          memory === null ? "text-on-surface-variant/40" : "text-primary",
        )}
        title={memory === null ? "Memory is empty" : `Memory holds ${memory}`}
      >
        {memory === null ? "" : `M ${memory}`}
      </span>

      <Toggle
        className={cn(key, tapeOpen && "bg-primary-container text-on-primary-container border-primary")}
        pressed={tapeOpen}
        onPressedChange={onToggleTape}
        aria-label="Tape"
        title="Show recent calculations"
      >
        <ListOrdered size={11} />
      </Toggle>
      <button
        type="button"
        className={key}
        onClick={onCopy}
        disabled={!copyEnabled}
        aria-label="Copy result"
        title={copyEnabled ? `Copy ${copyTitle}` : "Nothing to copy yet"}
      >
        {copied ? <Check size={11} /> : <Copy size={11} />}
      </button>
    </div>
  );
}
