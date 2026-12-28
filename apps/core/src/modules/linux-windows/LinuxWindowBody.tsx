import { useEffect, useRef, type PointerEvent as ReactPointerEvent } from "react";
import { focusIntoNewWindowSoon } from "../../shared/components/window/focusIntoWindow";
import { dragSharedEdge, smallestSize, type SharedEdgeDrag } from "../../shared/components/window/sharedEdge";
import { pressTarget } from "../../shared/store/windowDialogs";
import { taskbarHeight, TITLEBAR_MIN_VISIBLE, useWindowStore } from "../../shared/store/windowStore";
import { isPasteKey, linuxKeys } from "./clipboard";
import { isDesktopShortcut } from "./desktopKeys";
import { evdevCode } from "./keymap";
import { HiddenTextInput } from "./hiddenTextInput";
import { waitedFor } from "./launches";
import { canvasFor, sendToLinuxApps, useLinuxWindowsStore } from "./linuxWindowsStore";
import { StreamStatsOverlay } from "./StreamStatsOverlay";
import { attachPointer } from "./pointerInput";

/** An app hears of one size in this time at most: the host works in steps of it. */
const CONFIGURE_STEP_MS = 33;

type MoveGrab = { kind: "move"; x: number; y: number; posX: number; posY: number };

type Grab =
  | { kind: "shared"; drag: SharedEdgeDrag }
  | MoveGrab
  | {
      kind: "resize";
      edges: string;
      x: number;
      y: number;
      posX: number;
      posY: number;
      width: number;
      height: number;
    };

/**
 * The inside of a Linux window: the toplevel's canvas, one surface coordinate
 * to one CSS pixel (`scale` image pixels to each, see `paintFrame`), shifted
 * so the app's window geometry starts at the top-left and its shadows fall
 * outside. It passes the
 * pointer and keyboard to the app, tells the app its new size when the OS
 * window is resized, and runs the drags an app starts from its own title bar.
 * A touch tap in a text field raises the phone's keyboard through a hidden
 * input (hiddenTextInput.ts).
 */
export function LinuxWindowBody({ windowId }: { windowId: string }) {
  const toplevel = useLinuxWindowsStore((s) => s.byWindow[windowId]?.toplevel);
  const gx = useLinuxWindowsStore((s) => s.byWindow[windowId]?.geometry.x ?? 0);
  const gy = useLinuxWindowsStore((s) => s.byWindow[windowId]?.geometry.y ?? 0);
  const cursor = useLinuxWindowsStore((s) => s.cursor);
  const request = useLinuxWindowsStore((s) => s.request);
  const isMaximized = useWindowStore((s) => s.windows.find((w) => w.id === windowId)?.isMaximized ?? false);
  const fullScreen = useWindowStore((s) => s.windows.find((w) => w.id === windowId)?.fullScreen ?? false);
  const isVisible = useWindowStore((s) => s.windows.find((w) => w.id === windowId)?.isVisible ?? false);
  const scale = useLinuxWindowsStore((s) => s.byWindow[windowId]?.scale ?? 1);
  const holder = useRef<HTMLDivElement>(null);
  const pointer = useRef({ down: false, x: 0, y: 0, grab: null as Grab | null });
  const sent = useRef({ width: 0, height: 0, maximized: false, fullscreen: false, at: -Infinity });

  useEffect(() => {
    const el = holder.current;
    if (!el || toplevel === undefined) return;
    const canvas = canvasFor(toplevel);
    canvas.style.position = "absolute";
    canvas.style.left = "0";
    canvas.style.top = "0";
    el.appendChild(canvas);
    return () => {
      if (canvas.parentElement === el) el.removeChild(canvas);
    };
  }, [toplevel]);

  useEffect(() => (waitedFor(windowId) ? focusIntoNewWindowSoon(windowId) : undefined), [windowId]);

  useEffect(() => {
    if (toplevel === undefined) return;
    canvasFor(toplevel).style.transform = `translate(${-gx}px, ${-gy}px)`;
  }, [toplevel, gx, gy]);

  useEffect(() => {
    const el = holder.current;
    if (!el || toplevel === undefined) return;
    const pressedKeys = new Set<number>();
    const geometry = () => useLinuxWindowsStore.getState().byWindow[windowId]?.geometry ?? { x: 0, y: 0 };
    const field = new HiddenTextInput(el, toplevel, geometry);
    const detachPointer = attachPointer(el, toplevel, () => canvasFor(toplevel), {
      onDown: (e) => {
        if (e.pointerType === "touch") {
          e.preventDefault();
          if (!field.touchDown(e)) el.focus({ preventScroll: true });
        } else {
          el.focus({ preventScroll: true });
        }
        pointer.current.down = true;
      },
      onMove: (e) => {
        const p = pointer.current;
        p.x = e.clientX;
        p.y = e.clientY;
        if (!p.grab) return false;
        runGrab(windowId, p.grab, e.clientX, e.clientY);
        return true;
      },
      onUp: (e) => {
        const { grab } = pointer.current;
        if (grab?.kind === "shared") grab.drag.end();
        pointer.current.down = false;
        pointer.current.grab = null;
        if (e.pointerType === "touch") field.touchUp(e);
      },
    });
    field.update(useLinuxWindowsStore.getState().textInput);
    const unsubscribeText = useLinuxWindowsStore.subscribe((s) => field.update(s.textInput));
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.isComposing || isDesktopShortcut(e)) return;
      const code = evdevCode(e.code);
      if (code === undefined) return;
      e.preventDefault();
      e.stopPropagation();
      if (e.repeat || pressedKeys.has(code)) return;
      pressedKeys.add(code);
      const press = { type: "key", keycode: code, pressed: true };
      if (isPasteKey(e)) linuxKeys.paste(press);
      else linuxKeys.key(press);
    };
    const onKeyUp = (e: KeyboardEvent) => {
      const code = evdevCode(e.code);
      if (code === undefined || !pressedKeys.has(code)) return;
      e.preventDefault();
      e.stopPropagation();
      pressedKeys.delete(code);
      linuxKeys.key({ type: "key", keycode: code, pressed: false });
    };
    const onBlur = () => {
      for (const code of pressedKeys) linuxKeys.key({ type: "key", keycode: code, pressed: false });
      pressedKeys.clear();
    };

    el.addEventListener("keydown", onKeyDown);
    el.addEventListener("keyup", onKeyUp);
    el.addEventListener("blur", onBlur);
    return () => {
      onBlur();
      detachPointer();
      unsubscribeText();
      field.dispose();
      el.removeEventListener("keydown", onKeyDown);
      el.removeEventListener("keyup", onKeyUp);
      el.removeEventListener("blur", onBlur);
    };
  }, [toplevel, windowId]);

  useEffect(() => {
    const el = holder.current;
    if (!el || toplevel === undefined) return;
    let last = "";
    let frame = 0;
    const report = () => {
      frame = 0;
      const r = el.getBoundingClientRect();
      if (r.width === 0) return;
      const x = Math.round(r.left);
      const y = Math.round(r.top);
      const key = `${x},${y}`;
      if (key === last) return;
      last = key;
      sendToLinuxApps({ type: "position", toplevel, x, y });
    };
    const schedule = () => {
      if (!frame) frame = requestAnimationFrame(report);
    };
    const unsubscribe = useWindowStore.subscribe(schedule);
    const observer = new ResizeObserver(schedule);
    observer.observe(el);
    schedule();
    return () => {
      unsubscribe();
      observer.disconnect();
      if (frame) cancelAnimationFrame(frame);
    };
  }, [toplevel]);

  useEffect(() => {
    const el = holder.current;
    if (!el || toplevel === undefined) return;
    let timer = 0;
    let frame = 0;
    const cancel = () => {
      clearTimeout(timer);
      cancelAnimationFrame(frame);
      timer = frame = 0;
    };
    const flush = () => {
      cancel();
      const width = Math.round(el.clientWidth);
      const height = Math.round(el.clientHeight);
      const t = useLinuxWindowsStore.getState().byWindow[windowId];
      if (!t || width < 1 || height < 1) return;
      const last = sent.current;
      const same =
        width === (last.width || t.geometry.width) &&
        height === (last.height || t.geometry.height) &&
        isMaximized === last.maximized &&
        fullScreen === last.fullscreen;
      if (same) return;
      const size = { width, height, maximized: isMaximized, fullscreen: fullScreen };
      sent.current = { ...size, at: performance.now() };
      sendToLinuxApps({ type: "configure", toplevel, ...size });
    };
    const observer = new ResizeObserver(() => {
      if (timer || frame) return;
      const wait = Math.ceil(sent.current.at + CONFIGURE_STEP_MS - performance.now());
      if (wait > 0) timer = window.setTimeout(flush, wait);
      else frame = requestAnimationFrame(flush);
    });
    observer.observe(el);
    // The last size of a drag goes at once, when the drag's own end has laid it out.
    const letGo = () => {
      cancel();
      timer = window.setTimeout(flush, 0);
    };
    window.addEventListener("pointerup", letGo);
    window.addEventListener("pointercancel", letGo);
    flush();
    return () => {
      observer.disconnect();
      window.removeEventListener("pointerup", letGo);
      window.removeEventListener("pointercancel", letGo);
      cancel();
    };
  }, [toplevel, windowId, isMaximized, fullScreen]);

  useEffect(() => {
    if (!request || request.windowId !== windowId || !pointer.current.down) return;
    const win = useWindowStore.getState().windows.find((w) => w.id === windowId);
    if (!win || win.isMaximized || win.fullScreen) return;
    const { x, y } = pointer.current;
    const edges = request.edges ?? "se";
    const shared = request.action === "resize" ? dragSharedEdge(windowId, edges, { x, y }) : null;
    pointer.current.grab = shared
      ? { kind: "shared", drag: shared }
      : request.action === "move"
        ? { kind: "move", x, y, posX: win.position.x, posY: win.position.y }
        : {
            kind: "resize",
            edges,
            x,
            y,
            posX: win.position.x,
            posY: win.position.y,
            width: win.size.width,
            height: win.size.height,
          };
    useWindowStore.getState().focusWindow(windowId);
  }, [request, windowId]);

  return (
    <div className="relative h-full w-full">
      <div
        ref={holder}
        tabIndex={0}
        className="bg-surface relative h-full w-full overflow-hidden outline-none"
        style={{ cursor, touchAction: "none" }}
        data-linux-window=""
        data-linux-toplevel-id={toplevel}
        aria-label="Linux app window"
      >
        {toplevel !== undefined && (
          <StreamStatsOverlay toplevel={toplevel} visible={isVisible} scale={scale} offset={{ x: gx, y: gy }} />
        )}
      </div>
      <DialogCover windowId={windowId} />
    </div>
  );
}

/** How far down a window that draws its own title bar still moves by it under the cover: a GTK header bar is about 46 px high. */
const OWN_TITLE_BAR = 46;
const DRAG_THRESHOLD = 3;

/**
 * Over a window's body while a modal dialog of it is open: a press goes to the window's frame, which brings the dialog
 * forward (`focusWindow`), and nothing reaches the app. The app can't start a drag from a title bar of its own then, so
 * the cover's top does.
 */
function DialogCover({ windowId }: { windowId: string }) {
  const covered = useWindowStore((s) => pressTarget(s.windows, windowId) !== windowId);
  const drag = useRef<{ pointerId: number; started: boolean; grab: MoveGrab } | null>(null);
  if (!covered) return null;

  const onPointerDown = (e: ReactPointerEvent<HTMLDivElement>) => {
    const win = useWindowStore.getState().windows.find((w) => w.id === windowId);
    const ownTitleBar = useLinuxWindowsStore.getState().byWindow[windowId]?.decorations === "client";
    const down = e.clientY - e.currentTarget.getBoundingClientRect().top;
    if (e.button !== 0 || !win || win.isMaximized || win.fullScreen || !ownTitleBar || down > OWN_TITLE_BAR) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    const grab: MoveGrab = { kind: "move", x: e.clientX, y: e.clientY, posX: win.position.x, posY: win.position.y };
    drag.current = { pointerId: e.pointerId, started: false, grab };
  };
  const onPointerMove = (e: ReactPointerEvent<HTMLDivElement>) => {
    const d = drag.current;
    if (!d || d.pointerId !== e.pointerId) return;
    d.started ||= Math.hypot(e.clientX - d.grab.x, e.clientY - d.grab.y) >= DRAG_THRESHOLD;
    if (d.started) runGrab(windowId, d.grab, e.clientX, e.clientY);
  };
  const stop = () => {
    drag.current = null;
  };
  return (
    <div
      data-dialog-cover=""
      className="absolute inset-0 touch-none"
      onMouseDown={(e) => e.preventDefault()}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={stop}
      onPointerCancel={stop}
    />
  );
}

function runGrab(windowId: string, grab: Grab, px: number, py: number): void {
  if (grab.kind === "shared") {
    grab.drag.move({ x: px, y: py });
    return;
  }
  const store = useWindowStore.getState();
  if (store.windows.some((w) => w.id === windowId && w.snapState)) {
    if (grab.kind === "move") store.unsnap(windowId);
    else store.releaseSnap(windowId);
  }
  const win = useWindowStore.getState().windows.find((w) => w.id === windowId);
  if (!win) return;
  const mx = px - grab.x;
  const my = py - grab.y;
  if (grab.kind === "move") {
    const x = Math.max(0, Math.min(grab.posX + mx, window.innerWidth - win.size.width));
    const y = Math.max(0, Math.min(grab.posY + my, window.innerHeight - taskbarHeight() - TITLEBAR_MIN_VISIBLE));
    store.updatePosition(windowId, { x, y });
    return;
  }
  const { width: minW, height: minH } = smallestSize(win);
  let { posX: x, posY: y, width, height } = grab;
  if (grab.edges.includes("e")) {
    width = Math.max(minW, Math.min(window.innerWidth - grab.posX, grab.width + mx));
  }
  if (grab.edges.includes("s")) {
    height = Math.max(minH, Math.min(window.innerHeight - taskbarHeight() - grab.posY, grab.height + my));
  }
  if (grab.edges.includes("w")) {
    const d = Math.min(mx, grab.width - minW);
    width = grab.width - d;
    x = grab.posX + d;
  }
  if (grab.edges.includes("n")) {
    const d = Math.max(Math.min(my, grab.height - minH), -grab.posY);
    height = grab.height - d;
    y = grab.posY + d;
  }
  store.updateSize(windowId, { width, height });
  store.updatePosition(windowId, { x, y });
}
