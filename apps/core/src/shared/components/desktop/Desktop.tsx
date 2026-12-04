import { Suspense, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { DesktopIcon } from "./DesktopIcon";
import { useEnabledApps } from "../../registry/enabledApps";
import { taskbarHeight } from "../../store/windowStore";
import { useDesktopStore } from "../../store/desktopStore";
import { openApp } from "../../intents/openApp";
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
import { useElementSize, useLongPress } from "@imbatranim/ui";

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

  const desktopApps = useMemo(() => enabledApps.filter((app) => app.id !== "settings"), [enabledApps]);

  const desktopLayers = useMemo(
    () =>
      enabledApps.flatMap((app) =>
        app.desktopLayer === undefined ? [] : [{ id: app.id, name: app.name, Layer: app.desktopLayer }],
      ),
    [enabledApps],
  );
  const appIdsKey = desktopApps.map((a) => a.id).join(",");

  const boundsWidth = desktopSize.width || window.innerWidth;
  const boundsHeight = desktopSize.height || window.innerHeight - taskbarHeight();
  const bounds = useMemo(() => ({ width: boundsWidth, height: boundsHeight }), [boundsWidth, boundsHeight]);

  const place = useCallback(() => {
    const current = useDesktopStore.getState().iconPositions;
    const pinned: Record<string, { x: number; y: number }> = {};
    for (const [id, pos] of Object.entries(current)) {
      if (pos.pinned) pinned[id] = { x: pos.x, y: pos.y };
    }
    setAutoPositions(layoutIcons(appIdsKey ? appIdsKey.split(",") : [], pinned, bounds));
  }, [appIdsKey, setAutoPositions, bounds]);

  useEffect(() => {
    place();
  }, [place]);

  const drawnPositions = useMemo(() => {
    const out: Record<string, { x: number; y: number }> = {};
    for (const [id, pos] of Object.entries(iconPositions)) {
      out[id] = pos.pinned ? clampToDesktop(pos, bounds) : { x: pos.x, y: pos.y };
    }
    return out;
  }, [iconPositions, bounds]);

  function handleOpen(appId: string) {
    openApp(appId);
  }

  const openSelection = useCallback(
    (fallbackId?: string) => {
      const ids = selected.size > 0 ? [...selected] : fallbackId ? [fallbackId] : [];
      for (const id of ids) openApp(id);
      setSelected(new Set());
    },
    [selected],
  );

  const handleAutoArrange = useCallback(() => {
    clearPins();
    place();
  }, [clearPins, place]);

  const desktopAppIds = useMemo(() => desktopApps.map((a) => a.id), [desktopApps]);

  useEffect(() => {
    if (selected.size === 0) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.target !== document.body || isTextEntry(e.target as HTMLElement)) return;
      if (e.key === "Escape") {
        setSelected(new Set());
      } else if (e.key === "Enter") {
        e.preventDefault();
        openSelection();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [selected, openSelection]);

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
    const hits = iconsInRect(drawnPositions, normalizeRect(next), desktopAppIds);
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
        {desktopApps.map((app) => {
          const pos = drawnPositions[app.id];
          if (!pos) return null;
          return (
            <DesktopIcon
              key={app.id}
              app={app}
              onOpen={() => handleOpen(app.id)}
              position={pos}
              onPositionChange={(newPos) => updateIconPosition(app.id, newPos)}
              bounds={bounds}
              selected={selected.has(app.id)}
              onSelect={(e) => {
                setSelected((prev) => {
                  if (!(e.ctrlKey || e.metaKey)) return new Set([app.id]);
                  const next = new Set(prev);
                  if (next.has(app.id)) next.delete(app.id);
                  else next.add(app.id);
                  return next;
                });
              }}
              onContextMenu={(e) => {
                setSelected((prev) => (prev.has(app.id) ? prev : new Set([app.id])));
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

      {menuAt && <DesktopContextMenu x={menuAt.x} y={menuAt.y} bounds={bounds} onClose={() => setMenuAt(null)} />}

      {iconMenuAt && (
        <DesktopIconContextMenu
          x={iconMenuAt.x}
          y={iconMenuAt.y}
          selection={[...selected]}
          onOpen={() => openSelection()}
          onAutoArrange={handleAutoArrange}
          onClose={() => setIconMenuAt(null)}
        />
      )}

      <WindowContainer />
    </div>
  );
}
