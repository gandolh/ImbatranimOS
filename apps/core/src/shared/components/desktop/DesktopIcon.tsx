import { Fragment, useMemo } from "react";
import { m } from "framer-motion";
import { cn, useLongPress } from "@imbatranim/ui";
import type { AppConfig } from "../../../contract";
import { isTouchOnly } from "../../lib/touchOnly";
import { GLYPH_TILE, GLYPH_TILE_SELECTED, PACK_TILE, isPackIcon } from "../../lib/packIcon";
import { ICON_HEIGHT, ICON_WIDTH, clampToDesktop } from "./layoutIcons";

type DesktopIconProps = {
  label: string;
  icon: AppConfig["icon"];
  onOpen: () => void;
  position: { x: number; y: number };
  onPositionChange: (pos: { x: number; y: number }) => void;
  /**
   * The desktop's measured size. Drag limits are numbers derived from it, not
   * a ref to the desktop element: with a ref, framer-motion listens for window
   * resizes (and observes the element) and on each one stops the icon's
   * running animation and moves it to the same fraction of the new bounds. A
   * resize therefore froze every icon part way to its new grid cell, squeezed
   * together, until a reload. Numeric limits have no such listener.
   */
  bounds: { width: number; height: number };
  /**
   * Selection is owned by Desktop — it is a set across icons now
   * (marquee, Ctrl+click), which no per-icon `useState` can express. It is also
   * deliberately ephemeral: the desktop store persists to a dotfile, and a
   * selection surviving a reload would be a bug, not a feature.
   */
  selected: boolean;
  onSelect: (e: React.MouseEvent) => void;
  onContextMenu: (at: { clientX: number; clientY: number }) => void;
  /** A folder's tile while a drag hovers it. */
  dropTarget?: boolean;
  onDragOver?: (pagePoint: { x: number; y: number }) => void;
  /** True when the drop landed on a folder, so the icon does not pin where it was let go. */
  onDropOn?: (pagePoint: { x: number; y: number }) => boolean;
};

const RAISED =
  "border-transparent shadow-(--k-shadow-tile) [[data-os-theme=classic]_&]:border-outline-variant [[data-os-theme=classic]_&]:shadow-none";

/**
 * A pack icon is the tile, drawn at the tile's size in its own colour, with Classic's outline around it as a ring.
 * A selection draws the accent edge outside it. A lucide glyph keeps the white tile, which turns to the accent
 * container when selected. An icon theme's picture of a file or folder has neither, and is selected as a pack icon is.
 */
function tileLook(packIcon: boolean, selected: boolean): string {
  if (packIcon) {
    return cn(
      PACK_TILE,
      "[[data-os-theme=classic]_&]:ring-outline-variant [[data-os-theme=classic]_&]:ring-1",
      selected && "outline-primary outline-2 outline-offset-2",
    );
  }
  const tile = cn("rounded-tile items-center justify-center border", GLYPH_TILE);
  if (selected) return cn(tile, GLYPH_TILE_SELECTED, "border-primary bg-primary-container text-on-primary-container");
  return cn(
    tile,
    RAISED,
    "bg-surface-bright text-primary [[data-os-theme=classic]_&]:bg-surface-container-low [[data-os-theme=classic]_&]:text-on-surface",
  );
}

export function DesktopIcon({
  label,
  icon: Icon,
  onOpen,
  position,
  onPositionChange,
  bounds,
  selected,
  onSelect,
  onContextMenu,
  dropTarget = false,
  onDragOver,
  onDropOn,
}: DesktopIconProps) {
  const touchOnly = isTouchOnly();
  const longPress = useLongPress<HTMLDivElement>(onContextMenu);
  const dragConstraints = useMemo(
    () => ({
      left: 0,
      top: 0,
      right: Math.max(0, bounds.width - ICON_WIDTH),
      bottom: Math.max(0, bounds.height - ICON_HEIGHT),
    }),
    [bounds.width, bounds.height],
  );

  return (
    <m.div
      drag={!touchOnly}
      dragConstraints={dragConstraints}
      dragMomentum={false}
      dragElastic={0}
      onDrag={(_, info) => onDragOver?.(info.point)}
      onDragEnd={(_, info) => {
        if (onDropOn?.(info.point)) return;
        onPositionChange(clampToDesktop({ x: position.x + info.offset.x, y: position.y + info.offset.y }, bounds));
      }}
      initial={false}
      animate={{ x: position.x, y: position.y }}
      whileDrag={{ scale: 1.05, zIndex: 10 }}
      className={cn(
        "pt-base gap-half absolute top-0 left-0 flex w-[80px] cursor-default flex-col items-center select-none",
        "rounded-item focus-visible:ring-primary outline-none focus-visible:ring-2",
        "[-webkit-touch-callout:none]",
        touchOnly && "touch-pan-y",
      )}
      role="button"
      aria-label={label}
      aria-pressed={selected}
      tabIndex={0}
      onPointerDown={(e) => {
        e.stopPropagation();
        longPress.onPointerDown(e);
      }}
      onPointerMove={longPress.onPointerMove}
      onPointerUp={longPress.onPointerUp}
      onPointerCancel={longPress.onPointerCancel}
      onClick={(e) => {
        e.stopPropagation();
        if (isTouchOnly()) onOpen();
        else onSelect(e);
      }}
      onDoubleClick={onOpen}
      onContextMenu={(e) => {
        e.stopPropagation();
        longPress.onContextMenu(e);
      }}
      onKeyDown={(e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          onOpen();
        }
      }}
    >
      <div
        className={cn(
          "flex h-[40px] w-[40px] shrink-0",
          dropTarget && "ring-primary ring-2",
          tileLook(isPackIcon(Icon), selected),
        )}
      >
        {isPackIcon(Icon) ? (
          <Icon size={40} className="block" />
        ) : (
          <Icon size={20} strokeWidth={1.75} className="text-current" />
        )}
      </div>

      <span className="relative max-w-[80px]">
        {!selected && (
          <span
            aria-hidden
            className="bg-surface-container-low absolute inset-0 rounded-[6px]"
            style={{ opacity: "calc(var(--k-wall-star-opacity, 0) * 0.91)" }}
          />
        )}
        <span
          className={cn(
            "font-ui text-label relative line-clamp-2 block rounded-[6px] px-[3px] py-[2px] text-center",
            selected
              ? "bg-primary-container text-on-primary-container"
              : "text-on-surface [text-shadow:0_1px_2px_rgba(0,0,0,0.6)]",
          )}
        >
          {label.split(/\s+/).map((word, i) => (
            // Each word is its own box that ends in an ellipsis when it is wider than the 80 px cell, so no word
            // breaks in the middle; the real spaces between the boxes keep the lines wrapping between words.
            <Fragment key={i}>
              {i > 0 && " "}
              <span className="inline-block max-w-full truncate align-top">{word}</span>
            </Fragment>
          ))}
        </span>
      </span>
    </m.div>
  );
}
