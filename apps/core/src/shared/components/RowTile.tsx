import { cn } from "@imbatranim/ui";
import type { AppConfig } from "../../contract";
import { PACK_TILE, isPackIcon } from "../lib/packIcon";

export const ROW_TILE =
  "rounded-item bg-surface-bright text-on-surface apricot:text-primary flex h-[28px] w-[28px] shrink-0 items-center justify-center shadow-(--k-shadow-tile)";

/**
 * The 28 px tile of a row in Start and in Settings' list of apps. A pack icon is the tile itself; a lucide glyph, or no
 * icon at all, sits on the white tile.
 */
export function RowTile({ icon: Icon, className }: { icon?: AppConfig["icon"]; className?: string }) {
  if (Icon && isPackIcon(Icon)) {
    return (
      <span className={cn(PACK_TILE, className)}>
        <Icon size={28} className="block" />
      </span>
    );
  }
  return <span className={cn(ROW_TILE, className)}>{Icon && <Icon size={16} strokeWidth={1.75} />}</span>;
}
