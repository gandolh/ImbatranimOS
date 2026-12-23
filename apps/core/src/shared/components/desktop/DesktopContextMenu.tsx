import { useEffect, useState } from "react";
import { LayoutGrid } from "lucide-react";
import {
  ContextMenu,
  newFileRows,
  newMenuItem,
  opensWithAnApp,
  type ContextMenuItem,
  type NewFileRow,
  type TemplateEntry,
} from "@imbatranim/ui";
import { useWidgetStore } from "../../store/widgetStore";
import { openApp } from "../../intents/openApp";
import { resolveOpener } from "../../registry/associations";
import { clampWidget, freePosition, type Rect } from "./widgetGeometry";
import { useAvailableWidgets } from "./useAvailableWidgets";
import { listTemplates } from "./desktopActions";
import { DESKTOP_DIR, DESKTOP_ROOT } from "./desktopFolder";
import { canFullScreen, enterFullScreen, isFullScreen, leaveFullScreen } from "./fullScreen";
import { notify } from "../../store/notificationStore";

const opens = opensWithAnApp(resolveOpener);

/**
 * The desktop's background right-click menu (kit-backed and always
 * populated since 2026-08-07).
 *
 * It used to render `null` when no widget app was enabled — but the handler
 * had already `preventDefault`-ed, so the click was silently swallowed. There
 * is always at least Change wallpaper now: `settings` is NON_DISABLEABLE, so
 * that item can never dead-end, and Appearance is its first section.
 */
export function DesktopContextMenu({
  x,
  y,
  bounds,
  onNew,
  canPaste,
  onPaste,
  onClose,
}: {
  /** Viewport coordinates — the kit menu positions in viewport space. */
  x: number;
  y: number;
  /** Desktop-layer bounds, used to place a newly added widget. */
  bounds: { width: number; height: number };
  onNew: (row: NewFileRow) => void;
  canPaste: boolean;
  onPaste: () => void;
  onClose: () => void;
}) {
  const available = useAvailableWidgets();
  const placed = useWidgetStore((s) => s.placed);
  const add = useWidgetStore((s) => s.add);
  const remove = useWidgetStore((s) => s.remove);
  const [templates, setTemplates] = useState<TemplateEntry[]>([]);

  useEffect(() => {
    let live = true;
    void listTemplates().then((found) => {
      if (live) setTemplates(found);
    });
    return () => {
      live = false;
    };
  }, []);

  const items: ContextMenuItem[] = [
    newMenuItem(newFileRows(opens, templates), onNew),
    { label: "Paste", disabled: !canPaste, onSelect: onPaste },
    { type: "separator" },
  ];

  if (available.length > 0) {
    items.push({
      type: "custom",
      key: "header",
      children: (
        <div className="text-on-surface-variant text-label flex items-center gap-1.5 px-3 pt-1 pb-1.5 font-semibold">
          <LayoutGrid size={10} />
          Widgets
        </div>
      ),
    });
    const sizes = new Map(available.map((w) => [w.key, w.config.defaultSize]));
    const drawn = placed.flatMap((p): Rect[] => {
      const size = sizes.get(p.key);
      return size ? [{ ...clampWidget(p, size, bounds), ...size }] : [];
    });
    for (const w of available) {
      const isPlaced = placed.some((p) => p.key === w.key);
      items.push({
        label: w.config.name,
        checked: isPlaced,
        onSelect: () => {
          if (isPlaced) remove(w.key);
          else add(w.key, freePosition(w.config.defaultSize, drawn, bounds));
        },
      });
    }
    items.push({ type: "separator" });
  }

  items.push(
    {
      label: "Open in Files",
      onSelect: () => openApp("file-manager", { navigatePath: DESKTOP_DIR, root: DESKTOP_ROOT }),
    },
    { label: "Change wallpaper", onSelect: () => openApp("settings") },
  );

  if (canFullScreen()) {
    const leaving = isFullScreen();
    items.push(
      { type: "separator" },
      {
        label: leaving ? "Leave full screen" : "Full screen",
        onSelect: () => {
          void (leaving ? leaveFullScreen() : enterFullScreen()).catch(() =>
            notify({ title: "The browser did not allow full screen", level: "error" }),
          );
        },
      },
    );
  }

  return <ContextMenu x={x} y={y} items={items} onClose={onClose} label="Desktop menu" />;
}

/**
 * The icon right-click menu. The desktop had no Open verb at all
 * before this — right-clicking an icon opened the *widgets* menu, because the
 * background handler's `[data-desktop-icon]` guard matched nothing.
 */
export function DesktopIconContextMenu({
  x,
  y,
  selection,
  onOpen,
  onHold,
  onRename,
  onTrash,
  onAutoArrange,
  folders,
  onMoveTo,
  onClose,
}: {
  x: number;
  y: number;
  /** Every selected icon — Open acts on the whole set, as a real desktop does. */
  selection: string[];
  onOpen: () => void;
  onHold: (mode: "copy" | "cut") => void;
  onRename: () => void;
  onTrash: () => void;
  /** The desktop's folders, minus any in the selection: the targets of Move to. */
  folders: { key: string; label: string }[];
  onMoveTo: (key: string) => void;
  onAutoArrange: () => void;
  onClose: () => void;
}) {
  const verb = (word: string) => (selection.length > 1 ? `${word} ${selection.length} items` : word);
  const items: ContextMenuItem[] = [
    { label: verb("Open"), onSelect: onOpen },
    { type: "separator" },
    { label: verb("Cut"), onSelect: () => onHold("cut") },
    { label: verb("Copy"), onSelect: () => onHold("copy") },
    { label: "Rename…", disabled: selection.length !== 1, onSelect: onRename },
    {
      label: "Move to",
      disabled: folders.length === 0,
      onSelect: () => {},
      submenu: folders.map((f) => ({ label: f.label, onSelect: () => onMoveTo(f.key) })),
    },
    { label: "Move to Trash", danger: true, onSelect: onTrash },
    { type: "separator" },
    { label: "Auto-arrange icons", onSelect: onAutoArrange },
  ];
  return <ContextMenu x={x} y={y} items={items} onClose={onClose} label="Icon menu" />;
}
