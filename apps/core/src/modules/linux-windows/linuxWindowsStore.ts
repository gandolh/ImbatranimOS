import { create } from "zustand";

export type Geometry = { x: number; y: number; width: number; height: number };

/** A Linux app's toplevel window and the OS window showing it. */
export type LinuxToplevel = {
  toplevel: number;
  windowId: string;
  title: string;
  appId: string;
  /** The app's image, in CSS pixels. */
  width: number;
  height: number;
  /** Image pixels per CSS pixel: 2 when the app draws for a scale-2 screen. */
  scale: number;
  /** The part of the image that is the window; the rest is shadow. */
  geometry: Geometry;
  /** `server`: the OS title bar. `client`: the app draws its own. */
  decorations: "server" | "client";
  /** The app's limits on its window size; 0 means none. */
  min: { width: number; height: number };
  max: { width: number; height: number };
};

/**
 * A menu, dropdown or tooltip a Linux app opened: drawn above its parent,
 * where the host placed it. Its id shares the toplevels' id space.
 */
export type LinuxPopup = {
  popup: number;
  /** The toplevel or popup it opened from. */
  parent: number;
  /** Its window geometry's top-left, relative to the parent's. */
  x: number;
  y: number;
  /** The image, in CSS pixels. */
  width: number;
  height: number;
  /** Image pixels per CSS pixel. */
  scale: number;
  /** The part of the image that is the popup; the rest is shadow. */
  geometry: Geometry;
  /** It holds an explicit grab: the host sends it the keys. */
  grab: boolean;
};

/**
 * The Linux app's text field with text-input focus, as its app last said (the
 * host's `text_input`). Offsets are UTF-8 bytes in `text`; `rect` is the
 * cursor in the toplevel's surface coordinates (CSS pixels). The text stays
 * in this tab.
 */
export type LinuxTextInput = {
  toplevel: number;
  enabled: boolean;
  purpose: string;
  hints: string[];
  /** The text around the cursor, or null when the app doesn't say. */
  text: string | null;
  cursor: number;
  anchor: number;
  rect: { x: number; y: number; width: number; height: number } | null;
  cause: "input_method" | "other";
};

/** A move or resize the app started from its own title bar or edge. */
export type LinuxRequest = { windowId: string; action: string; edges?: string; seq: number };

type LinuxWindowsState = {
  /** Keyed by the OS window's id. */
  byWindow: Record<string, LinuxToplevel>;
  /** The cursor the session's apps asked for, as a CSS cursor. */
  cursor: string;
  /** The latest drag the app asked for; the window body starts it. */
  request: LinuxRequest | null;
  /** Open popups, by id. */
  popups: Record<number, LinuxPopup>;
  /** The text field with text-input focus, enabled or just left; null when none was. */
  textInput: LinuxTextInput | null;
  /**
   * The OS windows being dragged by their title bar, ours or a Linux one. The
   * frame follows the pointer and the window manager learns the place at the
   * drop, so until then such a window covers nothing.
   */
  dragged: readonly string[];
  add: (t: LinuxToplevel) => void;
  update: (windowId: string, patch: Partial<LinuxToplevel>) => void;
  remove: (windowId: string) => void;
  clear: () => void;
  setCursor: (cursor: string) => void;
  setRequest: (r: Omit<LinuxRequest, "seq">) => void;
  setPopup: (p: LinuxPopup) => void;
  removePopup: (popup: number) => void;
  setTextInput: (t: LinuxTextInput | null) => void;
  setDragged: (windowId: string, dragged: boolean) => void;
};

let requestSeq = 0;

export const useLinuxWindowsStore = create<LinuxWindowsState>()((set) => ({
  byWindow: {},
  cursor: "default",
  request: null,
  popups: {},
  textInput: null,
  dragged: [],
  add: (t) => set((s) => ({ byWindow: { ...s.byWindow, [t.windowId]: t } })),
  update: (windowId, patch) =>
    set((s) => {
      const t = s.byWindow[windowId];
      return t ? { byWindow: { ...s.byWindow, [windowId]: { ...t, ...patch } } } : s;
    }),
  remove: (windowId) =>
    set((s) => {
      if (!(windowId in s.byWindow)) return s;
      const next = { ...s.byWindow };
      delete next[windowId];
      return { byWindow: next };
    }),
  clear: () => set({ byWindow: {}, request: null, cursor: "default", popups: {}, textInput: null }),
  setCursor: (cursor) => set({ cursor }),
  setRequest: (r) => set({ request: { ...r, seq: ++requestSeq } }),
  setPopup: (p) => set((s) => ({ popups: { ...s.popups, [p.popup]: p } })),
  removePopup: (popup) =>
    set((s) => {
      if (!(popup in s.popups)) return s;
      const next = { ...s.popups };
      delete next[popup];
      return { popups: next };
    }),
  setTextInput: (textInput) => set({ textInput }),
  setDragged: (windowId, dragged) =>
    set((s) => {
      if (s.dragged.includes(windowId) === dragged) return s;
      return { dragged: dragged ? [...s.dragged, windowId] : s.dragged.filter((id) => id !== windowId) };
    }),
}));

export function windowForToplevel(toplevel: number): LinuxToplevel | undefined {
  return Object.values(useLinuxWindowsStore.getState().byWindow).find((t) => t.toplevel === toplevel);
}

const canvases = new Map<number, HTMLCanvasElement>();

export function canvasFor(toplevel: number): HTMLCanvasElement {
  let c = canvases.get(toplevel);
  if (!c) {
    c = document.createElement("canvas");
    c.dataset.linuxToplevel = String(toplevel);
    canvases.set(toplevel, c);
  }
  return c;
}

export function dropCanvas(toplevel: number): void {
  canvases.get(toplevel)?.remove();
  canvases.delete(toplevel);
}

export function dropAllCanvases(): void {
  for (const c of canvases.values()) c.remove();
  canvases.clear();
}

const DRAWING_AREA = 64 * 64;
let lastDrawnAt = -Infinity;

/** Whether the frame is big enough to count as the window drawing. */
export function noteLinuxFrame(area: number): boolean {
  if (area < DRAWING_AREA) return false;
  lastDrawnAt = performance.now();
  return true;
}

let coveredDrawing: (() => boolean) | null = null;

/**
 * The connection answers for the windows it keeps quiet because nothing of
 * them can be seen: they send no frames, so `lastDrawnAt` knows nothing of
 * them. Asking makes it look at them (connection.ts).
 */
export function setCoveredDrawing(ask: (() => boolean) | null): void {
  coveredDrawing = ask;
}

/**
 * A Linux window drew within `ms`: it holds the idle cover off, as a playing
 * video does. So does a covered window that was drawing when it went quiet.
 * Only the idle check calls this: the call shows such windows for a moment.
 */
export function linuxWindowsDrawing(ms = 3000): boolean {
  const covered = coveredDrawing?.() ?? false;
  return covered || performance.now() - lastDrawnAt < ms;
}

let sender: ((message: object) => void) | null = null;

export function setLinuxSender(send: ((message: object) => void) | null): void {
  sender = send;
}

export function sendToLinuxApps(message: object): void {
  sender?.(message);
}
