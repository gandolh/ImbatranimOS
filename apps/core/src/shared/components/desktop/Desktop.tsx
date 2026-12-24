import { Suspense, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { DesktopIcon } from "./DesktopIcon";
import { useEnabledApps } from "../../registry/enabledApps";
import { taskbarHeight, topVisibleWindowId, useWindowStore } from "../../store/windowStore";
import { useDesktopStore } from "../../store/desktopStore";
import { openApp } from "../../intents/openApp";
import { resolveOpener } from "../../registry/associations";
import { clampToDesktop, layoutIcons } from "./layoutIcons";
import { iconsInRect, isDrag, normalizeRect, type DragRect } from "./marquee";
import { isTextEntry } from "../../hooks/shortcutRegistry";
import type { Wallpaper } from "../../store/wallpaperStore";
import { wallpaperById } from "./wallpapers";
import { WindowContainer } from "../window/WindowContainer";
import { WidgetLayer } from "./WidgetLayer";
import { DesktopLayerBoundary } from "./DesktopLayerBoundary";
import { WindowlessSystemProvider } from "../../../system/WindowlessSystemProvider";
import { DesktopContextMenu, DesktopIconContextMenu } from "./DesktopContextMenu";
import {
  askNewItem,
  canPasteInto,
  fileClipboard,
  nameStem,
  useElementSize,
  useHeldFiles,
  useLongPress,
  usePrompt,
  type NewFileRow,
} from "@imbatranim/ui";
import {
  DESKTOP_DIR,
  DESKTOP_ROOT,
  desktopItems,
  dragSet,
  folderUnder,
  refreshDesktop,
  type DesktopItem,
} from "./desktopFolder";
import { useDesktopFolder } from "./useDesktopFolder";
import { entryGlyph } from "./entryGlyph";
import {
  createOnDesktop,
  desktopNames,
  moveIntoFolder,
  pasteOnDesktop,
  renameOnDesktop,
  trashOnDesktop,
  untilMenuReturnsFocus,
} from "./desktopActions";
import { notify } from "../../store/notificationStore";

const KEY_SEPARATOR = "/";

function openItem(item: DesktopItem): void {
  if (item.kind === "launcher") {
    openApp(item.app.id);
  } else if (item.kind === "folder") {
    openApp("file-manager", { navigatePath: item.path, root: DESKTOP_ROOT });
  } else {
    const { appId } = resolveOpener(item.key);
    if (appId) openApp(appId, { openPath: item.path, root: DESKTOP_ROOT });
    else openApp("file-manager", { navigatePath: DESKTOP_DIR, root: DESKTOP_ROOT });
  }
}

function failed(title: string): void {
  notify({ title, level: "error" });
}

type DesktopProps = {
  wallpaper: Wallpaper;
};

export function Desktop({ wallpaper }: DesktopProps) {
  const paper = wallpaperById(wallpaper);
  const Scene = paper.scene;
  const enabledApps = useEnabledApps();
  const iconPositions = useDesktopStore((s) => s.iconPositions);
  const updateIconPosition = useDesktopStore((s) => s.updateIconPosition);
  const setAutoPositions = useDesktopStore((s) => s.setAutoPositions);
  const clearPins = useDesktopStore((s) => s.clearPins);
  const iconLayerRef = useRef<HTMLDivElement>(null);
  const [desktopSize, sizeRef] = useElementSize();
  const [menuAt, setMenuAt] = useState<{ x: number; y: number } | null>(null);
  const [iconMenuAt, setIconMenuAt] = useState<{ x: number; y: number } | null>(null);
  const [selected, setSelected] = useState<Set<string>>(() => new Set());
  const [band, setBand] = useState<DragRect | null>(null);
  const dragRef = useRef<DragRect | null>(null);
  const additiveRef = useRef(false);
  const baseSelectionRef = useRef<Set<string>>(new Set());
  const { prompt, promptDialog } = usePrompt();
  const canPaste = canPasteInto(useHeldFiles(), DESKTOP_ROOT);
  const pressedOnDesktopRef = useRef(false);
  /** The windows there were when the desktop got the keyboard. A new one in front has it now, focused or not. */
  const windowsThenRef = useRef<ReadonlySet<string>>(new Set());
  const [hoverFolder, setHoverFolder] = useState<string | null>(null);
  const [snapped, setSnapped] = useState<Record<string, number>>({});

  const desktopApps = useMemo(() => enabledApps.filter((app) => app.id !== "settings"), [enabledApps]);
  const { entries, launchers } = useDesktopFolder(desktopApps);
  const items = useMemo(() => desktopItems(entries ?? [], launchers, enabledApps), [entries, launchers, enabledApps]);

  const desktopLayers = useMemo(
    () =>
      enabledApps.flatMap((app) =>
        app.desktopLayer === undefined ? [] : [{ id: app.id, name: app.name, Layer: app.desktopLayer }],
      ),
    [enabledApps],
  );
  const itemKeysKey = items.map((item) => item.key).join(KEY_SEPARATOR);

  const boundsWidth = desktopSize.width || window.innerWidth;
  const boundsHeight = desktopSize.height || window.innerHeight - taskbarHeight();
  const bounds = useMemo(() => ({ width: boundsWidth, height: boundsHeight }), [boundsWidth, boundsHeight]);

  const pinnedKey = useDesktopStore((s) =>
    Object.entries(s.iconPositions)
      .filter(([, pos]) => pos.pinned)
      .map(([key, pos]) => `${key}@${pos.x},${pos.y}`)
      .join(KEY_SEPARATOR),
  );

  const place = useCallback(() => {
    const current = useDesktopStore.getState().iconPositions;
    const pinned: Record<string, { x: number; y: number }> = {};
    for (const [key, pos] of Object.entries(current)) {
      if (pos.pinned) pinned[key] = { x: pos.x, y: pos.y };
    }
    setAutoPositions(layoutIcons(itemKeysKey ? itemKeysKey.split(KEY_SEPARATOR) : [], pinned, bounds));
  }, [itemKeysKey, setAutoPositions, bounds]);

  useEffect(() => {
    place();
  }, [place, pinnedKey]);

  const drawnPositions = useMemo(() => {
    const out: Record<string, { x: number; y: number }> = {};
    for (const [id, pos] of Object.entries(iconPositions)) {
      out[id] = pos.pinned ? clampToDesktop(pos, bounds) : { x: pos.x, y: pos.y };
    }
    return out;
  }, [iconPositions, bounds]);

  const openSelection = useCallback(() => {
    for (const item of items) if (selected.has(item.key)) openItem(item);
    setSelected(new Set());
  }, [selected, items]);

  const handleAutoArrange = useCallback(() => {
    clearPins();
    place();
  }, [clearPins, place]);

  const itemKeys = useMemo(() => (itemKeysKey ? itemKeysKey.split(KEY_SEPARATOR) : []), [itemKeysKey]);

  const createNew = useCallback(
    async (row: NewFileRow) => {
      try {
        const plan = await askNewItem(row, { prompt, names: desktopNames, fail: failed });
        if (!plan) return;
        const path = await createOnDesktop(plan);
        if (plan.kind !== "folder") openItem({ kind: "file", key: plan.name, path, label: plan.name });
      } catch {
        failed("Could not create that on the desktop.");
      }
    },
    [prompt],
  );

  const renameSelected = useCallback(async () => {
    const item = items.find((i) => selected.has(i.key));
    if (!item || selected.size !== 1) return;
    const current = item.kind === "launcher" ? item.label : item.key;
    const answer = await prompt({
      title: "Rename",
      initialValue: current,
      confirmLabel: "Rename",
      select: nameStem(current, item.kind !== "file"),
    });
    if (answer === null) return;
    try {
      const problem = await renameOnDesktop(item, answer);
      if (problem) failed(problem);
    } catch {
      failed(`Could not rename "${item.label}".`);
    }
  }, [items, selected, prompt]);

  const moveTo = useCallback(
    async (folderKey: string, keys: readonly string[]) => {
      const folder = items.find((i) => i.key === folderKey && i.kind === "folder");
      const chosen = items.filter((i) => keys.includes(i.key) && i.key !== folderKey);
      if (!folder || chosen.length === 0) return;
      await untilMenuReturnsFocus();
      setSelected(new Set());
      try {
        await moveIntoFolder(chosen, folder);
      } catch {
        failed("Could not move that.");
      }
    },
    [items],
  );

  const dropFolderAt = (item: DesktopItem, page: { x: number; y: number }): DesktopItem | null => {
    const rect = iconLayerRef.current?.getBoundingClientRect();
    if (!rect) return null;
    const point = { x: page.x - rect.left, y: page.y - rect.top };
    return folderUnder(point, items, drawnPositions, new Set(dragSet(item.key, selected)));
  };

  const trashSelected = useCallback(() => {
    const chosen = items.filter((i) => selected.has(i.key));
    if (chosen.length === 0) return;
    setSelected(new Set());
    void trashOnDesktop(chosen);
  }, [items, selected]);

  const holdSelected = useCallback(
    (mode: "copy" | "cut") => {
      const chosen = items.filter((i) => selected.has(i.key));
      fileClipboard.hold(
        DESKTOP_ROOT,
        mode,
        chosen.map((i) => ({ name: i.key, path: i.path })),
      );
    },
    [items, selected],
  );

  // An icon that was cut leaves the desktop when the move ends, whichever window it was pasted in.
  useEffect(() => {
    let before = fileClipboard.get();
    return fileClipboard.subscribe(() => {
      const wasMoving = before?.moving === true;
      before = fileClipboard.get();
      if (wasMoving) void refreshDesktop();
    });
  }, []);

  useEffect(() => {
    const onDesktop = (e: Event) => e.target instanceof Node && iconLayerRef.current?.contains(e.target) === true;
    const noteWindows = () => {
      windowsThenRef.current = new Set(useWindowStore.getState().windows.map((w) => w.id));
    };
    const onPress = (e: PointerEvent) => {
      pressedOnDesktopRef.current = onDesktop(e);
      if (pressedOnDesktopRef.current) noteWindows();
    };
    const onFocus = (e: FocusEvent) => {
      if (onDesktop(e)) noteWindows();
    };
    window.addEventListener("pointerdown", onPress, true);
    window.addEventListener("focusin", onFocus);
    return () => {
      window.removeEventListener("pointerdown", onPress, true);
      window.removeEventListener("focusin", onFocus);
    };
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const target = e.target instanceof HTMLElement ? e.target : null;
      if (target && isTextEntry(target)) return;
      const onIcon = target !== null && iconLayerRef.current?.contains(target) === true;
      const front = topVisibleWindowId();
      const covered = front !== null && !windowsThenRef.current.has(front);
      const forDesktop = !covered && (onIcon || (target === document.body && pressedOnDesktopRef.current));
      const held = forDesktop && (e.ctrlKey || e.metaKey) && !e.shiftKey && !e.altKey ? e.key.toLowerCase() : "";
      if (held === "v") {
        e.preventDefault();
        void pasteOnDesktop();
        return;
      }
      if (selected.size === 0) return;
      if (held === "c" || held === "x") {
        e.preventDefault();
        holdSelected(held === "x" ? "cut" : "copy");
        return;
      }
      if (e.key === "F2" && forDesktop) {
        e.preventDefault();
        void renameSelected();
        return;
      }
      if (e.key === "Delete" && !e.shiftKey && forDesktop) {
        e.preventDefault();
        trashSelected();
        return;
      }
      if (target !== document.body) return;
      if (e.key === "Escape") {
        setSelected(new Set());
      } else if (e.key === "Enter") {
        e.preventDefault();
        openSelection();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [selected, openSelection, renameSelected, trashSelected, holdSelected]);

  const onLayerPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0) return;
    if (e.target !== e.currentTarget) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const start = { x: e.clientX - rect.left, y: e.clientY - rect.top };
    dragRef.current = { x1: start.x, y1: start.y, x2: start.x, y2: start.y };
    additiveRef.current = e.ctrlKey || e.metaKey;
    baseSelectionRef.current = additiveRef.current ? new Set(selected) : new Set();
    e.currentTarget.setPointerCapture(e.pointerId);
  };

  const onLayerPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const drag = dragRef.current;
    if (!drag) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const next: DragRect = { ...drag, x2: e.clientX - rect.left, y2: e.clientY - rect.top };
    dragRef.current = next;
    if (!isDrag(next)) return;
    setBand(next);
    const hits = iconsInRect(drawnPositions, normalizeRect(next), itemKeys);
    setSelected(new Set([...baseSelectionRef.current, ...hits]));
  };

  const endMarquee = (e: React.PointerEvent<HTMLDivElement>) => {
    const drag = dragRef.current;
    dragRef.current = null;
    setBand(null);
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
    if (drag && !isDrag(drag) && !additiveRef.current) setSelected(new Set());
  };

  const longPress = useLongPress<HTMLDivElement>(
    (at) => {
      setIconMenuAt(null);
      setMenuAt({ x: at.clientX, y: at.clientY });
    },
    { ignore: (t) => t instanceof Element && t.closest("[data-window-id]") !== null },
  );

  return (
    <>
      <div
        ref={sizeRef}
        style={paper.background}
        className="phone:bottom-[56px] absolute top-0 right-0 bottom-[44px] left-0 w-full overflow-hidden [-webkit-touch-callout:none]"
        {...longPress}
      >
        {Scene && <Scene />}

        <div
          ref={iconLayerRef}
          className="phone:overflow-y-auto absolute inset-0"
          onPointerDown={onLayerPointerDown}
          onPointerMove={onLayerPointerMove}
          onPointerUp={endMarquee}
          onPointerCancel={endMarquee}
        >
          {items.map((item) => {
            const pos = drawnPositions[item.key];
            if (!pos) return null;
            return (
              <DesktopIcon
                key={`${item.key}\u0000${snapped[item.key] ?? 0}`}
                dropTarget={hoverFolder === item.key}
                onDragOver={(page) => {
                  const over = dropFolderAt(item, page)?.key ?? null;
                  setHoverFolder((prev) => (prev === over ? prev : over));
                }}
                onDropOn={(page) => {
                  const folder = dropFolderAt(item, page);
                  setHoverFolder(null);
                  if (!folder) return false;
                  setSnapped((prev) => ({ ...prev, [item.key]: (prev[item.key] ?? 0) + 1 }));
                  void moveTo(folder.key, dragSet(item.key, selected));
                  return true;
                }}
                label={item.label}
                icon={item.kind === "launcher" ? item.app.icon : entryGlyph(item.kind, item.path)}
                onOpen={() => openItem(item)}
                position={pos}
                onPositionChange={(newPos) => updateIconPosition(item.key, newPos)}
                bounds={bounds}
                selected={selected.has(item.key)}
                onSelect={(e) => {
                  setSelected((prev) => {
                    if (!(e.ctrlKey || e.metaKey)) return new Set([item.key]);
                    const next = new Set(prev);
                    if (next.has(item.key)) next.delete(item.key);
                    else next.add(item.key);
                    return next;
                  });
                }}
                onContextMenu={(e) => {
                  setSelected((prev) => (prev.has(item.key) ? prev : new Set([item.key])));
                  setMenuAt(null);
                  setIconMenuAt({ x: e.clientX, y: e.clientY });
                }}
              />
            );
          })}

          {band && isDrag(band) && (
            <div
              data-testid="desktop-marquee"
              className="border-primary bg-primary/10 pointer-events-none absolute border"
              style={{
                left: normalizeRect(band).left,
                top: normalizeRect(band).top,
                width: normalizeRect(band).right - normalizeRect(band).left,
                height: normalizeRect(band).bottom - normalizeRect(band).top,
              }}
            />
          )}
        </div>

        <div className="pointer-events-none absolute inset-0">
          {desktopLayers.map(({ id, name, Layer }) => (
            <DesktopLayerBoundary key={id} appId={id} appName={name}>
              <Suspense fallback={null}>
                <WindowlessSystemProvider appId={id}>
                  <Layer />
                </WindowlessSystemProvider>
              </Suspense>
            </DesktopLayerBoundary>
          ))}
        </div>

        <div className="pointer-events-none absolute inset-0">
          <WidgetLayer bounds={bounds} />
        </div>

        {menuAt && (
          <DesktopContextMenu
            x={menuAt.x}
            y={menuAt.y}
            bounds={bounds}
            onNew={(row) => void createNew(row)}
            canPaste={canPaste}
            onPaste={() => void pasteOnDesktop()}
            onClose={() => setMenuAt(null)}
          />
        )}

        {iconMenuAt && (
          <DesktopIconContextMenu
            x={iconMenuAt.x}
            y={iconMenuAt.y}
            selection={[...selected]}
            onOpen={() => openSelection()}
            onHold={holdSelected}
            onRename={() => void renameSelected()}
            onTrash={trashSelected}
            folders={items
              .filter((i) => i.kind === "folder" && !selected.has(i.key))
              .map((i) => ({ key: i.key, label: i.label }))}
            onMoveTo={(key) => void moveTo(key, [...selected])}
            onAutoArrange={handleAutoArrange}
            onClose={() => setIconMenuAt(null)}
          />
        )}

        <WindowContainer />
      </div>
      {promptDialog}
    </>
  );
}
