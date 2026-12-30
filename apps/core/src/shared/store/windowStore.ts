import { create } from "zustand";
import { isPhoneWidth } from "../../lib/phone";
import { isTouchOnly } from "../lib/touchOnly";
import { keyboardUp } from "../lib/keyboardUp";
import { isShellSuspended } from "../../modules/auth/store/authStore";
import { v4 as uuidv4 } from "uuid";
import { useIntentStore } from "./intentStore";
import { isLinuxWindow } from "../../modules/linux-windows/kind";
import {
  keyboardHolder,
  linkFamilies,
  pressTarget,
  raiseFamily,
  dialogFamily,
  taskOf,
  type DialogLink,
} from "./windowDialogs";
import { readWindow } from "./keptWindows";
import { HALVES, readSplit, snapRect, type SnapRegion, type SnapSplit } from "./snapSplit";
import { readWindowPlace, rememberWindowPlace } from "./windowPlaces";

export type { SnapRegion } from "./snapSplit";

/**
 * How many virtual desktops there are.
 *
 * Fixed at four rather than dynamic. Add/remove is where this gets expensive —
 * naming, reordering, and deciding what happens to the windows on a workspace
 * you delete — for very little gain on a single-user desktop that has no second
 * monitor to escape to in the first place.
 */
export const WORKSPACE_COUNT = 4;
export const WORKSPACE_IDS = [1, 2, 3, 4] as const;
export type WorkspaceId = (typeof WORKSPACE_IDS)[number];

/**
 * Force any number into a real workspace.
 *
 * Load-bearing rather than defensive: a persisted layout from a build with a
 * different count, or a hand-edited localStorage value, must never leave a
 * window on a workspace no pip can reach. The brief's hard invariant is that no
 * window can become unreachable, and this is where that is enforced.
 */
export function clampWorkspace(value: unknown): WorkspaceId {
  const n = Math.round(Number(value));
  if (!Number.isFinite(n) || n < 1) return 1;
  return (n > WORKSPACE_COUNT ? WORKSPACE_COUNT : n) as WorkspaceId;
}

/** How many windows each workspace holds; a dialog counts with the window it belongs to. */
export function workspaceOccupancy(
  windows: { workspaceId: WorkspaceId; parentId?: string }[],
): Record<WorkspaceId, number> {
  const out = { 1: 0, 2: 0, 3: 0, 4: 0 } as Record<WorkspaceId, number>;
  for (const w of windows) if (!w.parentId) out[clampWorkspace(w.workspaceId)]++;
  return out;
}

/** The other workspaces where a window asks for attention: the taskbar shows only the one on the screen. */
export function workspacesAsking(
  windows: { workspaceId: WorkspaceId; attention?: boolean }[],
  activeWorkspace: WorkspaceId,
): WorkspaceId[] {
  return WORKSPACE_IDS.filter(
    (id) => id !== activeWorkspace && windows.some((w) => w.workspaceId === id && w.attention),
  );
}

/** Step from `current` by `delta`, wrapping — so ← from 1 lands on 4. */
export function nextWorkspace(current: WorkspaceId, delta: number): WorkspaceId {
  const zero = (current - 1 + delta) % WORKSPACE_COUNT;
  return (((zero + WORKSPACE_COUNT) % WORKSPACE_COUNT) + 1) as WorkspaceId;
}

/**
 * The running Linux window an OS window shows: the session's own id for its
 * toplevel. It stays the same across a reload while the session lives (the
 * host announces the same toplevels again), so it keys the window's place.
 */
export type LinuxWindowKey = { session: string; toplevel: number };

/** The most an app keeps with its window across a reload (`system.window.saveState`), in characters. */
export const WINDOW_STATE_MAX = 512;

/** A position with a size. */
export type Frame = {
  position: { x: number; y: number };
  size: { width: number; height: number };
};

/** Where a window is on one size of screen. */
export type ScreenPlace = {
  position: { x: number; y: number };
  size: { width: number; height: number };
  isMaximized: boolean;
  snapState?: SnapRegion | undefined;
  /** The lines of its workspace, for a snapped window. */
  split?: SnapSplit | undefined;
  /** Where a maximised or snapped window goes back to. */
  floating?: Frame | undefined;
};

export type WindowInstance = {
  id: string;
  appId: string;
  title: string;
  /** Set on a Linux window: which running window it shows. */
  linux?: LinuxWindowKey;
  /** Set on a Linux app's dialog: the window it belongs to and stays above (windowDialogs.ts). */
  parentId?: string;
  /** The dialog takes its parent out of use while it is open. */
  modal?: boolean;
  /** When the keyboard last went to it, among a window and its dialogs. */
  focusedAt?: number;
  /** Which virtual desktop this window lives on. Never undefined. */
  workspaceId: WorkspaceId;
  isVisible: boolean;
  isMaximized: boolean;
  position: { x: number; y: number };
  size: { width: number; height: number };
  zIndex: number;
  snapState?: SnapRegion;
  /**
   * The window's app asked for full screen: the window covers the tab ({@link fullScreenArea}). Its place, size, half
   * and maximised state stay as they are, for when it ends.
   */
  fullScreen?: boolean;
  /** The id it had before the page loaded: the server knows by it which folder the desktop gave that window. */
  before?: string;
  /** What the app keeps across a reload (`system.window.saveState`): at most {@link WINDOW_STATE_MAX} characters. */
  savedState?: string;
  /**
   * Where it was on screens of another size, by "1280x800", the one used last at the end. For the tab that goes on
   * with this desktop there.
   */
  elsewhere?: Record<string, ScreenPlace>;
  /** A task's progress on the taskbar button (`system.window.setProgress`); not kept across a reload. */
  progress?: WindowProgress;
  /** The window asked for attention and hasn't been focused since (`system.window.requestAttention`). */
  attention?: boolean;
  /** The window holds work nobody saved (`system.window.setUnsaved`); not kept across a reload. */
  unsaved?: boolean;
};

/** A taskbar button's progress: the kit's `SystemProgress`, its value clamped to 0-100. */
export type WindowProgress = {
  state: "normal" | "error" | "indeterminate" | "paused";
  value?: number;
};

type Point = { x: number; y: number };

export const TOPBAR_HEIGHT = 0;
export const TASKBAR_HEIGHT = 44;
const PHONE_TASKBAR_HEIGHT = 56;

/** The taskbar's height at a viewport width: 56 on a phone or any touch-only screen, 44 elsewhere, and 0 while the phone's keyboard hides it. */
export function taskbarHeight(width: number = window.innerWidth): number {
  if (keyboardUp()) return 0;
  return isPhoneWidth(width) || isTouchOnly() ? PHONE_TASKBAR_HEIGHT : TASKBAR_HEIGHT;
}

/** The height of a window's title bar (`Window.tsx`): 48 on a phone or any touch-only screen, else 40 in Apricot and 30 in Classic. */
export function titleBarHeight(): number {
  if (isPhoneWidth(window.innerWidth) || isTouchOnly()) return 48;
  return document.documentElement.getAttribute("data-os-theme") === "apricot" ? 40 : 30;
}

export const TITLEBAR_MIN_VISIBLE = 28;

type MinSizeResolver = (appId: string) => { width: number; height: number };
let minSizeResolver: MinSizeResolver = () => ({ width: 240, height: 180 });
export function setMinSizeResolver(resolver: MinSizeResolver): void {
  minSizeResolver = resolver;
}

export function appMinSize(appId: string): { width: number; height: number } {
  return minSizeResolver(appId);
}

let readsFolder: (appId: string) => boolean = () => false;
/** Which apps get the folder of an opened file (`readsOpenedFolder`): the kept layout names their windows' ids. */
export function setFolderReaders(reads: (appId: string) => boolean): void {
  readsFolder = reads;
}

const CASCADE_STEP = 32;

/**
 * Fit a window to the usable desktop (the viewport minus the taskbar).
 *
 * A manifest's `defaultSize` is a preference, not a promise: several apps
 * declare heights that cannot fit a short laptop viewport. Because the desktop
 * layer is `overflow-hidden` and windows deliberately do not scroll, anything
 * past the taskbar line is simply unreachable — that is how Calendar's last
 * week row and Calculator's `0 . =` row went missing.
 *
 * `minSize` wins over the clamp: if an app's honest minimum genuinely does not
 * fit, respect it and let it overflow rather than render a squashed, broken
 * layout. That case is the app's bug to fix (an honest `minSize` is required by
 * wiki/ui-conventions.md §20), not something to paper over here.
 *
 * Pure and exported so it can be unit-tested without a DOM, and reused by both
 * the open path and layout restore.
 */
export function clampToDesktop(
  defaultSize: { width: number; height: number },
  minSize: { width: number; height: number },
  viewport: { width: number; height: number },
): { width: number; height: number } {
  const availW = viewport.width;
  const availH = viewport.height - taskbarHeight(viewport.width);
  return {
    width: Math.max(minSize.width, Math.min(defaultSize.width, availW)),
    height: Math.max(minSize.height, Math.min(defaultSize.height, availH)),
  };
}

export type PersistedWindow = {
  /** Kept only for an app that {@link setFolderReaders} names; the window that comes back has another. */
  id?: string;
  appId: string;
  title: string;
  /**
   * Persisted, despite the brief listing it as out of scope.
   *
   * Workspaces called this out and the ephemeral-session work settled where it belongs: the window
   * layout is **per-tab session state**, persisted in `sessionStorage`, so the
   * workspace a window sits on rides along with it. Omitting it would mean a
   * reload silently collapses every workspace onto 1, destroying the arrangement
   * the feature exists to create, with no warning — while persisting it in
   * `localStorage` would have made two tabs fight over it. Session storage is
   * both answers at once.
   */
  workspaceId?: WorkspaceId;
  position: { x: number; y: number };
  size: { width: number; height: number };
  isMaximized: boolean;
  isVisible: boolean;
  zIndex: number;
  snapState?: SnapRegion;
  fullScreen?: boolean;
  /** A Linux window's key: its place is kept, the window is never reopened. */
  linux?: LinuxWindowKey;
  /** What the app kept with the window, handed back to it after the reload. */
  savedState?: string;
  /** Where a maximised or snapped window goes back to; a floating window has none. */
  floating?: Frame | undefined;
  elsewhere?: Record<string, ScreenPlace>;
};

/** Where the lines between the snapped windows of each workspace are; a workspace without an entry has halves. */
export type SnapSplits = Partial<Record<WorkspaceId, SnapSplit>>;

type KeptLayout = { windows: PersistedWindow[]; snapSplits?: SnapSplits };

const LAYOUT_STORAGE_KEY = "imbatranimos:window-layout";
/** Kept apart from the windows, so that an older shell in the same tab still reads those as the array it expects. */
const SNAP_SPLITS_KEY = "imbatranimos:snap-splits";
const ACTIVE_WORKSPACE_KEY = "imbatranimos:active-workspace";

/**
 * Per-tab storage, degrading to a no-op rather than throwing.
 *
 * Safari in private mode has historically thrown from `sessionStorage`; a
 * desktop that will not open because it could not remember its own window
 * positions would be a much worse failure than forgetting them.
 */
function sessionStore(): Pick<Storage, "getItem" | "setItem" | "removeItem"> | null {
  try {
    return window.sessionStorage;
  } catch {
    return null;
  }
}

/**
 * Remember which workspace was on screen — per tab, like the layout it belongs
 * to.
 *
 * Without this, a reload of a session whose windows live on workspace 3 lands on
 * an empty workspace 1 — which reads as "everything is gone" even though nothing
 * is, and is the single most alarming way this feature could fail.
 */
export function saveActiveWorkspace(id: WorkspaceId): void {
  try {
    sessionStore()?.setItem(ACTIVE_WORKSPACE_KEY, String(id));
  } catch {
    // quota exceeded or private mode — silently skip
  }
}

export function loadActiveWorkspace(): WorkspaceId {
  try {
    return clampWorkspace(sessionStore()?.getItem(ACTIVE_WORKSPACE_KEY) ?? 1);
  } catch {
    return 1;
  }
}

/** The frame a maximised or snapped window goes back to: the store's, or the one a kept window came with. */
function floatingOf(w: PersistedWindow): Frame | undefined {
  if (!w.isMaximized && !w.snapState) return undefined;
  const { preMaximizeStates, preSnapStates } = useWindowStore.getState();
  const before = w.isMaximized ? preMaximizeStates : preSnapStates;
  return (w.id === undefined ? undefined : before[w.id]) ?? w.floating;
}

function persisted(w: PersistedWindow): PersistedWindow {
  const floating = floatingOf(w);
  return {
    ...(w.id !== undefined && readsFolder(w.appId) ? { id: w.id } : {}),
    appId: w.appId,
    title: w.title,
    workspaceId: w.workspaceId,
    position: w.position,
    size: w.size,
    isMaximized: w.isMaximized,
    isVisible: w.isVisible,
    zIndex: w.zIndex,
    snapState: w.snapState,
    ...(w.fullScreen ? { fullScreen: true } : {}),
    ...(w.linux ? { linux: w.linux } : {}),
    ...(w.savedState !== undefined ? { savedState: w.savedState } : {}),
    ...(floating ? { floating } : {}),
    ...(w.elsewhere ? { elsewhere: w.elsewhere } : {}),
  };
}

const sameLinuxWindow = (a: LinuxWindowKey, b: LinuxWindowKey) => a.session === b.session && a.toplevel === b.toplevel;

let linuxPlaces: PersistedWindow[] = [];

/** The kept place of the Linux window `key`, taken: it is used once. */
export function takeLinuxPlace(key: LinuxWindowKey): PersistedWindow | null {
  const i = linuxPlaces.findIndex((p) => p.linux && sameLinuxWindow(p.linux, key));
  if (i === -1) return null;
  const [place] = linuxPlaces.splice(i, 1);
  return place;
}

/** Forget the places no window came back for. */
export function dropLinuxPlaces(): void {
  linuxPlaces = [];
  const { windows, snapSplits } = useWindowStore.getState();
  const used = usedSplits(windows, snapSplits);
  if (used !== snapSplits) useWindowStore.setState({ snapSplits: used });
}

/** Keep these Linux windows' places for when they come back (the socket dropped). */
export function keepLinuxPlaces(windows: WindowInstance[]): void {
  for (const w of windows) {
    if (!w.linux) continue;
    const key = w.linux;
    linuxPlaces = linuxPlaces.filter((p) => !p.linux || !sameLinuxWindow(p.linux, key));
    linuxPlaces.push(persisted(w));
  }
}

export function saveLayout(windows: PersistedWindow[], snapSplits: SnapSplits = {}): void {
  const kept = [...windows.filter((w) => !isLinuxWindow(w.appId) || w.linux).map(persisted), ...linuxPlaces];
  try {
    const store = sessionStore();
    store?.setItem(LAYOUT_STORAGE_KEY, JSON.stringify(kept));
    if (Object.keys(snapSplits).length > 0) store?.setItem(SNAP_SPLITS_KEY, JSON.stringify(snapSplits));
    else store?.removeItem(SNAP_SPLITS_KEY);
  } catch {
    // quota exceeded or private mode — silently skip
  }
}

function keptJson(key: string): unknown {
  try {
    return JSON.parse(sessionStore()?.getItem(key) ?? "null");
  } catch {
    return null;
  }
}

function readKeptLayout(): KeptLayout {
  const windows = keptJson(LAYOUT_STORAGE_KEY);
  const snapSplits = keptJson(SNAP_SPLITS_KEY);
  return {
    windows: Array.isArray(windows) ? windows.flatMap(readWindow) : [],
    ...(snapSplits ? { snapSplits } : {}),
  };
}

export function loadLayout(): PersistedWindow[] {
  return readKeptLayout().windows;
}

function loadSnapSplits(): SnapSplits {
  const kept = readKeptLayout().snapSplits ?? {};
  const splits: SnapSplits = {};
  for (const id of WORKSPACE_IDS) if (kept[id]) splits[id] = readSplit(kept[id]);
  return splits;
}

export function clearLayout(): void {
  sessionStore()?.removeItem(LAYOUT_STORAGE_KEY);
  sessionStore()?.removeItem(SNAP_SPLITS_KEY);
}

/** What a full-screen window covers: the whole tab, or down to the taskbar on a touch-only screen, where that stays. */
export function fullScreenArea(): { position: { x: number; y: number }; size: { width: number; height: number } } {
  const height = window.innerHeight - (isTouchOnly() ? taskbarHeight() : 0);
  return { position: { x: 0, y: 0 }, size: { width: window.innerWidth, height } };
}

/** The desktop that windows lie on: the tab less the taskbar. */
export function desktopSize(): { width: number; height: number } {
  return { width: window.innerWidth, height: window.innerHeight - taskbarHeight() };
}

export function computeSnapGeometry(
  region: SnapRegion,
  split: SnapSplit = HALVES,
): {
  position: { x: number; y: number };
  size: { width: number; height: number };
} {
  return snapRect(region, split, desktopSize());
}

/** The splits of the workspaces that have a snapped window, or the place of one that comes back; the others are halves again. */
function usedSplits(windows: WindowInstance[], splits: SnapSplits): SnapSplits {
  const used = new Set(
    [...windows, ...linuxPlaces].filter((w) => w.snapState).map((w) => clampWorkspace(w.workspaceId)),
  );
  if (WORKSPACE_IDS.every((id) => !splits[id] || used.has(id))) return splits;
  const kept: SnapSplits = {};
  for (const id of WORKSPACE_IDS) if (splits[id] && used.has(id)) kept[id] = splits[id];
  return kept;
}

/** A snapped window between its workspace's lines; any other as it is. */
function onItsHalf(w: WindowInstance, splits: SnapSplits): WindowInstance {
  if (!w.snapState) return w;
  const { position, size } = computeSnapGeometry(w.snapState, splits[w.workspaceId]);
  const same =
    w.position.x === position.x &&
    w.position.y === position.y &&
    w.size.width === size.width &&
    w.size.height === size.height;
  return same ? w : { ...w, position, size };
}

/** What a change that moved, let go or took away snapped windows, or moved a line, leaves. */
function laidOut(windows: WindowInstance[], splits: SnapSplits): Pick<WindowStore, "windows" | "snapSplits"> {
  const snapSplits = usedSplits(windows, splits);
  return { windows: windows.map((w) => onItsHalf(w, snapSplits)), snapSplits };
}

export type SnapKeyDirection = "left" | "right" | "up" | "down";

export type SnapKeyAction =
  | { type: "snap"; region: SnapRegion }
  | { type: "maximize" }
  | { type: "restore" }
  | { type: "unsnap" }
  | { type: "minimize" }
  | { type: "none" };

/**
 * Windows arrow-key snap semantics as a pure transition table: arrows move the
 * window between regions by SEQUENCE (left half + up → top-left quarter; half
 * + down → bottom quarter; floating + up → maximize; maximized + down →
 * restore; floating + down → minimize) rather than needing one chord per
 * region. Pure and exported — the full table is the unit test's job.
 */
export function nextSnapState(
  prev: { snapState?: SnapRegion; isMaximized: boolean },
  dir: SnapKeyDirection,
): SnapKeyAction {
  const s = prev.isMaximized ? "maximized" : (prev.snapState ?? "floating");
  switch (dir) {
    case "left":
      switch (s) {
        case "floating":
        case "maximized":
        case "top":
          return { type: "snap", region: "left" };
        case "right":
          return { type: "unsnap" };
        case "tr":
          return { type: "snap", region: "tl" };
        case "br":
          return { type: "snap", region: "bl" };
        default:
          return { type: "none" };
      }
    case "right":
      switch (s) {
        case "floating":
        case "maximized":
        case "top":
          return { type: "snap", region: "right" };
        case "left":
          return { type: "unsnap" };
        case "tl":
          return { type: "snap", region: "tr" };
        case "bl":
          return { type: "snap", region: "br" };
        default:
          return { type: "none" };
      }
    case "up":
      switch (s) {
        case "floating":
        case "top":
        case "tl":
        case "tr":
          return { type: "maximize" };
        case "left":
          return { type: "snap", region: "tl" };
        case "right":
          return { type: "snap", region: "tr" };
        case "bl":
          return { type: "snap", region: "left" };
        case "br":
          return { type: "snap", region: "right" };
        default:
          return { type: "none" };
      }
    case "down":
      switch (s) {
        case "maximized":
          return { type: "restore" };
        case "top":
          return { type: "unsnap" };
        case "tl":
          return { type: "snap", region: "left" };
        case "tr":
          return { type: "snap", region: "right" };
        case "left":
          return { type: "snap", region: "bl" };
        case "right":
          return { type: "snap", region: "br" };
        default:
          return { type: "minimize" };
      }
  }
}

const EDGE_THRESHOLD = 32;

export function detectSnapRegion(pointerX: number, pointerY: number): SnapRegion | null {
  const W = window.innerWidth;
  const H = window.innerHeight;
  const nearLeft = pointerX <= EDGE_THRESHOLD;
  const nearRight = pointerX >= W - EDGE_THRESHOLD;
  const nearTop = pointerY <= EDGE_THRESHOLD;
  const nearBottom = pointerY >= H - taskbarHeight() - EDGE_THRESHOLD;

  if (nearTop && nearLeft) return "tl";
  if (nearTop && nearRight) return "tr";
  if (nearBottom && nearLeft) return "bl";
  if (nearBottom && nearRight) return "br";
  if (nearTop) return "top";
  if (nearLeft) return "left";
  if (nearRight) return "right";
  return null;
}

type WindowStore = {
  windows: WindowInstance[];
  /** The workspace currently on screen. */
  activeWorkspace: WorkspaceId;
  snapSplits: SnapSplits;
  preMaximizeStates: Record<string, Frame>;
  preSnapStates: Record<string, Frame>;
  closeGuards: Record<string, () => boolean | Promise<boolean>>;
  pendingCloses: Set<string>;
  /** {@link WindowStore.askUnsaved} is waiting for an answer. */
  askingUnsaved: boolean;
  nextZIndex: number;

  openWindow: (
    appId: string,
    title: string,
    defaultSize: { width: number; height: number },
    minSize: { width: number; height: number },
    initialPosition?: { x: number; y: number },
    options?: OpenWindowOptions,
  ) => string;
  /** Closes the window once its guard lets it; the app's next one opens there, unless `remember` is false. */
  closeWindow: (id: string, options?: { remember?: boolean }) => void;
  /**
   * Keep the place of every open window as its close would, for a session that ends without closing them. Of two
   * windows of one app the one in front decides: a window that is on the screen comes before one that isn't.
   */
  rememberPlaces: () => void;
  /** Live-update a window's title bar / taskbar label (e.g. filename + dirty •). */
  updateTitle: (id: string, title: string) => void;
  /**
   * Keep `value` with the window across a reload, or forget it (null). Refuses a value over
   * {@link WINDOW_STATE_MAX} characters, keeping what was there; returns whether it was kept.
   */
  setWindowState: (id: string, value: string | null) => boolean;
  /** Show `progress` on the window's taskbar button; null (or state `none`) takes it off. */
  setWindowProgress: (id: string, progress: WindowProgress | null) => void;
  /** Mark the window as wanting attention, unless it is the focused one. */
  requestAttention: (id: string) => void;
  /** Mark the window as holding unsaved work, or take the mark off. */
  setWindowUnsaved: (id: string, unsaved: boolean) => void;
  /**
   * Ask the windows with unsaved work, one after another in the list's order, and close none of them: each is
   * shown and brought to the front on its own workspace, and its close guard asks. True when every one may go,
   * in the same tick when none has any. The first no ends it, and the asked windows and the workspace go back
   * to where they were. A call while another is waiting answers false.
   */
  askUnsaved: () => boolean | Promise<boolean>;
  /** Register a veto consulted by closeWindow; returns true to allow the close. */
  registerCloseGuard: (id: string, guard: () => boolean | Promise<boolean>) => void;
  unregisterCloseGuard: (id: string) => void;
  hideWindow: (id: string) => void;
  showWindow: (id: string) => void;
  maximizeWindow: (id: string) => void;
  restoreWindow: (id: string) => void;
  focusWindow: (id: string) => void;
  updatePosition: (id: string, position: { x: number; y: number }) => void;
  updateSize: (id: string, size: { width: number; height: number }) => void;
  getOrderedWindows: () => WindowInstance[];
  /** Ordered windows on one workspace — defaults to the active one. */
  getWorkspaceWindows: (workspaceId?: WorkspaceId) => WindowInstance[];
  setActiveWorkspace: (workspaceId: WorkspaceId) => void;
  /** Say which windows are dialogs of which (windowDialogs.ts, `linkFamilies`). */
  linkDialogs: (links: readonly DialogLink[]) => void;
  moveWindowToWorkspace: (id: string, workspaceId: WorkspaceId) => void;
  /** Full screen or not, which changes nothing else of the window. Only its app asks for it. */
  setFullScreen: (id: string, fullScreen: boolean) => void;
  snapWindow: (id: string, region: SnapRegion) => void;
  unsnap: (id: string) => void;
  /** Take a snapped window off its region where it is and as large as it is. */
  releaseSnap: (id: string) => void;
  /** Move the lines between the workspace's snapped windows, and those windows with them. */
  setSnapSplit: (workspaceId: WorkspaceId, split: SnapSplit) => void;
  /**
   * Re-fit every window to the CURRENT viewport: maximized windows
   * take the new usable desktop, snapped windows retile, floaters shrink only
   * if they now overflow and move only enough to keep their title bar
   * reachable. `minSize` still wins over the viewport.
   */
  reflowToViewport: () => void;
  /**
   * Show desktop: any visible window on the active workspace →
   * stash and hide them all; none → bring the stash back in its stacking
   * order. A window opened between the two presses makes "any visible" true
   * again, so the second press hides — exactly Windows' behaviour.
   */
  toggleShowDesktop: () => void;
  /** Per-workspace stash of window ids hidden by toggleShowDesktop, in z-order. */
  showDesktopStash: Partial<Record<WorkspaceId, string[]>>;
  persistLayout: () => void;
  restoreLayout: () => void;
  /**
   * Mark a just-opened window as showing the Linux window `key`, and put it
   * where `place` says (a kept place: position, size, half, maximized, full screen, workspace).
   */
  adoptLinuxWindow: (id: string, key: LinuxWindowKey, place?: PersistedWindow | null) => void;
};

/** How a new window asks to be placed. */
export type OpenWindowOptions = {
  /**
   * Below {@link FILL_BELOW_WIDTH} px, open filling the desktop less
   * {@link FILL_MARGIN} px on every side instead of at the default size: the
   * catalog's kit apps (Docs, Sheets, Slides, PDF and the rest) ask for it.
   */
  fill?: boolean;
  /**
   * The window is a dialog of this one: it opens centred on it, on its workspace, and at no remembered place. On a
   * phone it keeps its own size when that fits. When its window isn't on the screen it asks for attention instead.
   */
  parentId?: string | undefined;
  /** The dialog takes its parent out of use while it is open. */
  modal?: boolean;
  /** Open on this workspace, without going there. A window that opens on one that isn't on the screen asks for attention. */
  workspaceId?: WorkspaceId | undefined;
  /**
   * Open right behind the window in front, which keeps the keyboard, and ask for attention: for an app that comes up
   * while the owner works in another window. On a workspace that isn't on the screen it opens in front there.
   */
  behind?: boolean;
};

const FILL_BELOW_WIDTH = 1280;
const FILL_MARGIN = 8;

/**
 * Where a new window goes when the screen decides rather than the app
 * (2026-11-13): on a phone (under 600 px) and on any touch-only screen
 * (2026-12-11) every window opens maximized above the taskbar; below 1280 px a
 * window that asks to fill opens over the desktop less 8 px around. Null leaves
 * it to the default size and placement.
 */
export function openingPlace(
  viewport: { width: number; height: number },
  minSize: { width: number; height: number },
  options?: OpenWindowOptions,
): { maximized: boolean; position: { x: number; y: number }; size: { width: number; height: number } } | null {
  const desktopHeight = viewport.height - taskbarHeight(viewport.width);
  if (isPhoneWidth(viewport.width) || isTouchOnly()) {
    return { maximized: true, position: { x: 0, y: 0 }, size: { width: viewport.width, height: desktopHeight } };
  }
  if (options?.fill && viewport.width < FILL_BELOW_WIDTH) {
    return {
      maximized: false,
      position: { x: FILL_MARGIN, y: FILL_MARGIN },
      size: {
        width: Math.max(minSize.width, viewport.width - FILL_MARGIN * 2),
        height: Math.max(minSize.height, desktopHeight - FILL_MARGIN * 2),
      },
    };
  }
  return null;
}

/** The top-most visible window of the workspace on the screen, whatever covers the desktop. */
function frontWindow({ windows, activeWorkspace }: Pick<WindowStore, "windows" | "activeWorkspace">) {
  let top: WindowInstance | null = null;
  for (const w of windows) {
    if (!w.isVisible || w.workspaceId !== activeWorkspace) continue;
    if (!top || w.zIndex > top.zIndex) top = w;
  }
  return top;
}

/** Whether the window in front is full screen: the taskbar is away then. */
export function fullScreenOnTop(state: Pick<WindowStore, "windows" | "activeWorkspace">): boolean {
  return frontWindow(state)?.fullScreen === true;
}

/**
 * The id of the top-most *visible* window, or null when none is visible.
 * Single source of truth for "which window owns global keyboard focus" —
 * WindowContainer chrome, the taskbar highlight and every window-scoped hotkey
 * must agree on this, so they all read it here rather than each re-deriving it
 * (some over all windows, some over visible ones, which used to disagree when
 * the focused window was minimized).
 */
export function topVisibleWindowId(): string | null {
  if (isShellSuspended()) return null;
  const state = useWindowStore.getState();
  const top = frontWindow(state);
  return top && keyboardHolder(state.windows, top.id);
}

/** The window whose taskbar button is the focused one: the focused window, or the one its dialog belongs to. */
export function focusedTaskId(): string | null {
  const top = topVisibleWindowId();
  return top && taskOf(useWindowStore.getState().windows, top);
}

/** Which window gets the keyboard when `id` is chosen in the taskbar, the phone's list or the switcher: it or a dialog of it. */
export function chosenWindowId(id: string): string {
  return keyboardHolder(useWindowStore.getState().windows, id);
}

/** True when `windowId` is the top-most visible window (owns global hotkeys). */
export function isTopWindow(windowId: string): boolean {
  return topVisibleWindowId() === windowId;
}

/**
 * Reactive hook: is this window currently on screen (not minimized)? Minimize
 * is `display:none` with the component still mounted, so an app that polls
 * (System Monitor) or animates can gate that work on visibility instead of
 * running it forever behind a hidden window. Re-renders only when the boolean
 * flips, since the selector returns a primitive.
 */
export function useWindowVisible(windowId: string): boolean {
  return useWindowStore((s) => s.windows.find((w) => w.id === windowId)?.isVisible ?? false);
}

function fallbackFloatingGeometry(currentSize: { width: number; height: number }): {
  position: { x: number; y: number };
  size: { width: number; height: number };
} {
  const availW = window.innerWidth;
  const availH = window.innerHeight - taskbarHeight();
  const width = Math.max(360, Math.min(currentSize.width, Math.round(availW * 0.75)));
  const height = Math.max(240, Math.min(currentSize.height, Math.round(availH * 0.75)));
  const x = Math.max(0, Math.floor((availW - width) / 2));
  const y = Math.max(0, Math.floor((availH - height) / 2));
  return { position: { x, y }, size: { width, height } };
}

function clampPosition(
  position: { x: number; y: number },
  size: { width: number; height: number },
): { x: number; y: number } {
  const maxX = Math.max(0, window.innerWidth - size.width);
  const maxY = Math.max(0, window.innerHeight - taskbarHeight() - TITLEBAR_MIN_VISIBLE);
  return {
    x: Math.min(Math.max(0, position.x), maxX),
    y: Math.min(Math.max(0, position.y), maxY),
  };
}

/**
 * `start`, or the first place 32 px down and right of it where none of `taken` is. Past `last`, the lowest and
 * rightmost place that is still on the screen, it starts again at the top, then at the top left.
 */
function besideOthers(start: Point, last: Point, taken: Point[]): Point {
  for (const from of [start, { x: start.x, y: 0 }, { x: 0, y: 0 }]) {
    for (let p = from; p.x <= last.x && p.y <= last.y; p = { x: p.x + CASCADE_STEP, y: p.y + CASCADE_STEP }) {
      if (!taken.some((t) => t.x === p.x && t.y === p.y)) return p;
    }
  }
  return start;
}

/**
 * Keep the closing window's place for the app's next one: the floating place it has or would go back to. A maximized
 * or snapped window that has none leaves the place from before as it is. On a phone or a touch-only
 * screen the screen decided, not the person, so nothing is kept.
 */
function rememberPlace(w: WindowInstance, { preMaximizeStates, preSnapStates }: WindowStore): void {
  if (openingPlace({ width: window.innerWidth, height: window.innerHeight }, w.size)) return;
  const own = w.isMaximized ? preMaximizeStates[w.id] : w.snapState ? preSnapStates[w.id] : w;
  const { position, size } = own ?? readWindowPlace(w.appId) ?? (w.isMaximized ? fallbackFloatingGeometry(w.size) : w);
  rememberWindowPlace(w.appId, isLinuxWindow(w.appId) ? { position } : { position, size, maximized: w.isMaximized });
}

type Floating = Pick<WindowStore, "preMaximizeStates" | "preSnapStates">;

/** What a kept window goes back to, put into the list its state reads. */
function withFloating(lists: Floating, id: string, kept: PersistedWindow): Partial<Floating> {
  const { floating, isMaximized, snapState } = kept;
  if (floating && isMaximized) return { preMaximizeStates: { ...lists.preMaximizeStates, [id]: floating } };
  if (floating && snapState) return { preSnapStates: { ...lists.preSnapStates, [id]: floating } };
  return {};
}

/** While an id is pending, its guard has asked and `closeWindow` ignores further requests for it. */
/** `id` and every dialog that goes with it, changed. */
function withFamily(windows: WindowInstance[], id: string, change: Partial<WindowInstance>): WindowInstance[] {
  const ids = new Set(dialogFamily(windows, id).map((w) => w.id));
  return windows.map((w) => (ids.has(w.id) ? { ...w, ...change } : w));
}

/** The same with the family brought to the front. */
function raised(
  { windows, nextZIndex }: WindowStore,
  id: string,
  change: Partial<WindowInstance>,
): Pick<WindowStore, "windows" | "nextZIndex"> {
  return {
    windows: raiseFamily(withFamily(windows, id, change), id, nextZIndex),
    nextZIndex: nextZIndex + Math.max(1, dialogFamily(windows, id).length),
  };
}

function setPendingClose(id: string, pending: boolean): void {
  useWindowStore.setState((state) => {
    const next = new Set(state.pendingCloses);
    if (pending) next.add(id);
    else next.delete(id);
    return { pendingCloses: next };
  });
}

async function askBeforeClosing(id: string): Promise<boolean> {
  const guard = useWindowStore.getState().closeGuards[id];
  if (!guard) return true;
  setPendingClose(id, true);
  try {
    return await guard();
  } catch {
    return false;
  } finally {
    setPendingClose(id, false);
  }
}

export const useWindowStore = create<WindowStore>((set, get) => ({
  windows: [],
  activeWorkspace: 1,
  snapSplits: {},
  preMaximizeStates: {},
  preSnapStates: {},
  closeGuards: {},
  pendingCloses: new Set<string>(),
  askingUnsaved: false,
  showDesktopStash: {},
  nextZIndex: 1,

  openWindow: (appId, title, defaultSize, minSize, initialPosition, options) => {
    const id = uuidv4();
    const { nextZIndex, windows, activeWorkspace, preMaximizeStates } = get();
    const viewport = { width: window.innerWidth, height: window.innerHeight };
    const desktop = { width: viewport.width, height: viewport.height - taskbarHeight() };

    const parent = options?.parentId ? windows.find((w) => w.id === options.parentId) : undefined;
    const workspaceId = parent?.workspaceId ?? options?.workspaceId ?? activeWorkspace;
    const front = options?.behind && workspaceId === activeWorkspace ? topVisibleWindowId() : null;
    const fits = defaultSize.width <= desktop.width && defaultSize.height <= desktop.height;
    const place = parent && fits ? null : openingPlace(viewport, minSize, options);
    const remembered = place || initialPosition || parent ? null : readWindowPlace(appId);

    const size = clampToDesktop(remembered?.size ?? defaultSize, minSize, viewport);
    const last = { x: Math.max(0, desktop.width - size.width), y: Math.max(0, desktop.height - size.height) };
    const over = parent?.fullScreen ? fullScreenArea() : parent;
    const centre = over
      ? {
          x: Math.floor(over.position.x + (over.size.width - size.width) / 2),
          y: Math.floor(over.position.y + (over.size.height - size.height) / 2),
        }
      : { x: Math.floor(last.x / 2), y: Math.floor(last.y / 2) };
    const wanted = initialPosition ?? remembered?.position ?? centre;
    const fitted = {
      x: Math.max(0, Math.min(wanted.x, last.x)),
      y: Math.max(0, Math.min(wanted.y, last.y)),
    };
    const taken = windows
      .filter((w) => w.appId === appId && w.workspaceId === workspaceId)
      .map((w) => (w.isMaximized && preMaximizeStates[w.id]?.position) || w.position);
    const position = initialPosition || parent ? fitted : besideOthers(fitted, last, taken);

    const isMaximized = place?.maximized ?? remembered?.maximized ?? false;
    const whole = { position: { x: 0, y: 0 }, size: desktop };

    const instance: WindowInstance = {
      id,
      appId,
      title,
      workspaceId,
      isVisible: parent?.isVisible ?? true,
      isMaximized,
      ...(parent ? { parentId: parent.id, modal: options?.modal ?? false } : {}),
      ...(front || workspaceId !== activeWorkspace || parent?.isVisible === false ? { attention: true } : {}),
      ...(place ? { position: place.position, size: place.size } : isMaximized ? whole : { position, size }),
      zIndex: nextZIndex,
    };

    set((state) => {
      const opened = raiseFamily([...state.windows, instance], id, nextZIndex);
      const next = nextZIndex + dialogFamily(opened, id).length;
      return {
        windows: front ? raiseFamily(opened, front, next) : opened,
        nextZIndex: front ? next + dialogFamily(opened, front).length : next,
        ...(isMaximized ? { preMaximizeStates: { ...state.preMaximizeStates, [id]: { position, size } } } : {}),
      };
    });

    return id;
  },

  closeWindow: (id, { remember = true } = {}) => {
    const proceed = () => {
      const closing = get().windows.find((w) => w.id === id);
      if (closing && remember) rememberPlace(closing, get());
      useIntentStore.getState().clearIntent(id);
      set((state) => {
        const { [id]: _removedPre, ...remainingPreMax } = state.preMaximizeStates;
        const { [id]: _removedSnap, ...remainingPreSnap } = state.preSnapStates;
        const { [id]: _removedGuard, ...remainingGuards } = state.closeGuards;
        const left = linkFamilies(
          state.windows.filter((w) => w.id !== id),
          [],
        ) as WindowInstance[];
        return {
          ...laidOut(left, state.snapSplits),
          preMaximizeStates: remainingPreMax,
          preSnapStates: remainingPreSnap,
          closeGuards: remainingGuards,
        };
      });
    };

    if (get().pendingCloses.has(id)) return;

    const guard = get().closeGuards[id];
    const verdict = guard ? guard() : true;
    if (verdict === true) {
      proceed();
      return;
    }
    if (verdict === false) return;

    setPendingClose(id, true);
    verdict.then(
      (ok) => {
        setPendingClose(id, false);
        if (ok) proceed();
      },
      () => setPendingClose(id, false),
    );
  },

  rememberPlaces: () => {
    const { activeWorkspace, getOrderedWindows } = get();
    const ordered = getOrderedWindows();
    const onScreen = (w: WindowInstance) => w.isVisible && w.workspaceId === activeWorkspace;
    const frontLast = [...ordered.filter((w) => !onScreen(w)), ...ordered.filter(onScreen)];
    for (const w of frontLast) if (!w.parentId) rememberPlace(w, get());
  },

  updateTitle: (id, title) => {
    set((state) => ({
      windows: state.windows.map((w) => (w.id === id ? { ...w, title } : w)),
    }));
  },

  setWindowProgress: (id, progress) => {
    set((state) => ({
      windows: state.windows.map((w) => {
        if (w.id !== id) return w;
        if (!progress) {
          const { progress: _gone, ...rest } = w;
          return rest;
        }
        const value =
          progress.value === undefined || !Number.isFinite(progress.value)
            ? undefined
            : Math.min(100, Math.max(0, Math.round(progress.value)));
        return { ...w, progress: value === undefined ? { state: progress.state } : { state: progress.state, value } };
      }),
    }));
  },

  requestAttention: (id) => {
    if (focusedTaskId() === taskOf(get().windows, id)) return;
    set((state) => ({ windows: state.windows.map((w) => (w.id === id ? { ...w, attention: true } : w)) }));
  },

  setWindowUnsaved: (id, unsaved) => {
    if (!get().windows.some((w) => w.id === id && Boolean(w.unsaved) !== unsaved)) return;
    set((state) => ({ windows: state.windows.map((w) => (w.id === id ? { ...w, unsaved } : w)) }));
  },

  askUnsaved: () => {
    if (get().askingUnsaved) return false;
    const { activeWorkspace } = get();
    const asked = new Map<string, WindowInstance>();
    const nextToAsk = () => get().windows.find((w) => w.unsaved && !asked.has(w.id));
    if (!nextToAsk()) return true;

    const putBack = () => {
      get().setActiveWorkspace(activeWorkspace);
      set((state) => ({
        windows: state.windows.map((w) => {
          const was = asked.get(w.id);
          return was ? { ...w, isVisible: was.isVisible, zIndex: was.zIndex, attention: was.attention } : w;
        }),
      }));
    };
    const askAll = async (): Promise<boolean> => {
      for (let w = nextToAsk(); w; w = nextToAsk()) {
        asked.set(w.id, w);
        get().showWindow(w.id);
        get().focusWindow(w.id);
        const ok = await askBeforeClosing(w.id);
        // The answer arrives in the middle of its click, and the rest of that click raises the window it was for.
        await new Promise((r) => setTimeout(r));
        if (ok) continue;
        putBack();
        return false;
      }
      return true;
    };
    set({ askingUnsaved: true });
    return askAll().finally(() => set({ askingUnsaved: false }));
  },

  setWindowState: (id, value) => {
    if (value !== null && value.length > WINDOW_STATE_MAX) return false;
    set((state) => ({
      windows: state.windows.map((w) => {
        if (w.id !== id) return w;
        if (value === null) {
          const { savedState: _dropped, ...rest } = w;
          return rest;
        }
        return { ...w, savedState: value };
      }),
    }));
    return true;
  },

  registerCloseGuard: (id, guard) => {
    set((state) => ({ closeGuards: { ...state.closeGuards, [id]: guard } }));
  },

  unregisterCloseGuard: (id) => {
    set((state) => {
      const { [id]: _removed, ...rest } = state.closeGuards;
      return { closeGuards: rest };
    });
  },

  hideWindow: (id) => {
    set((state) => ({ windows: withFamily(state.windows, id, { isVisible: false }) }));
  },

  showWindow: (id) => {
    set((state) => raised(state, id, { isVisible: true }));
  },

  maximizeWindow: (id) => {
    set((state) => {
      const win = state.windows.find((w) => w.id === id);
      if (!win) return state;

      const { [id]: beforeSnapped, ...preSnapStates } = state.preSnapStates;
      const floating = win.snapState ? (beforeSnapped ?? win) : win;
      const preMaximizeStates = {
        ...state.preMaximizeStates,
        [id]: { position: floating.position, size: floating.size },
      };

      const windows = state.windows.map((w) =>
        w.id === id
          ? { ...w, isMaximized: true, snapState: undefined, position: { x: 0, y: 0 }, size: desktopSize() }
          : w,
      );
      return { ...laidOut(windows, state.snapSplits), preMaximizeStates, preSnapStates };
    });
  },

  restoreWindow: (id) => {
    set((state) => {
      const win = state.windows.find((w) => w.id === id);
      if (!win) return state;

      const saved = state.preMaximizeStates[id];
      const { [id]: _removed, ...remainingPreMax } = state.preMaximizeStates;

      const geometry = saved ?? fallbackFloatingGeometry(win.size);
      const size = clampToDesktop(geometry.size, minSizeResolver(win.appId), {
        width: window.innerWidth,
        height: window.innerHeight,
      });
      const position = clampPosition(geometry.position, size);

      return {
        windows: state.windows.map((w) =>
          w.id === id
            ? {
                ...w,
                isMaximized: false,
                snapState: undefined,
                position,
                size,
              }
            : w,
        ),
        preMaximizeStates: remainingPreMax,
      };
    });
  },

  focusWindow: (pressed) => {
    const id = pressTarget(get().windows, pressed);
    if (topVisibleWindowId() === id) return;
    set((state) => {
      const target = state.windows.find((w) => w.id === id);
      const activeWorkspace =
        target && target.workspaceId !== state.activeWorkspace ? target.workspaceId : state.activeWorkspace;
      if (activeWorkspace !== state.activeWorkspace) saveActiveWorkspace(activeWorkspace);
      return { ...raised(state, id, { attention: false }), activeWorkspace };
    });
  },

  updatePosition: (id, position) => {
    set((state) => ({
      windows: state.windows.map((w) => (w.id === id ? { ...w, position } : w)),
    }));
  },

  updateSize: (id, size) => {
    set((state) => ({
      windows: state.windows.map((w) => (w.id === id ? { ...w, size } : w)),
    }));
  },

  getOrderedWindows: () => {
    return [...get().windows].sort((a, b) => a.zIndex - b.zIndex);
  },

  getWorkspaceWindows: (workspaceId) => {
    const target = workspaceId ?? get().activeWorkspace;
    return [...get().windows].filter((w) => w.workspaceId === target).sort((a, b) => a.zIndex - b.zIndex);
  },

  setActiveWorkspace: (workspaceId) => {
    const next = clampWorkspace(workspaceId);
    saveActiveWorkspace(next);
    set({ activeWorkspace: next });
  },

  linkDialogs: (links) => {
    const windows = linkFamilies(get().windows, links);
    if (windows !== get().windows) set({ windows: [...windows] });
  },

  moveWindowToWorkspace: (id, workspaceId) => {
    const next = clampWorkspace(workspaceId);
    saveActiveWorkspace(next);
    set((state) => {
      const { windows, nextZIndex } = raised(state, id, { workspaceId: next, isVisible: true });
      return { ...laidOut(windows, state.snapSplits), nextZIndex, activeWorkspace: next };
    });
  },

  setFullScreen: (id, fullScreen) => {
    if (!get().windows.some((w) => w.id === id && Boolean(w.fullScreen) !== fullScreen)) return;
    set((state) => ({ windows: state.windows.map((w) => (w.id === id ? { ...w, fullScreen } : w)) }));
  },

  snapWindow: (id, region) => {
    set((state) => {
      const win = state.windows.find((w) => w.id === id);
      if (!win) return state;

      const { [id]: beforeMaximised, ...preMaximizeStates } = state.preMaximizeStates;
      const floating = win.isMaximized ? (beforeMaximised ?? fallbackFloatingGeometry(win.size)) : win;
      const preSnapStates = win.snapState
        ? state.preSnapStates
        : {
            ...state.preSnapStates,
            [id]: { position: floating.position, size: floating.size },
          };

      const { position, size } = computeSnapGeometry(region, state.snapSplits[win.workspaceId]);

      return {
        windows: state.windows.map((w) =>
          w.id === id
            ? {
                ...w,
                snapState: region,
                isMaximized: false,
                position,
                size,
              }
            : w,
        ),
        preMaximizeStates,
        preSnapStates,
      };
    });
  },

  unsnap: (id) => {
    set((state) => {
      const saved = state.preSnapStates[id];
      const win = state.windows.find((w) => w.id === id);
      if (!win || !saved) {
        return laidOut(
          state.windows.map((w) => (w.id === id ? { ...w, snapState: undefined } : w)),
          state.snapSplits,
        );
      }

      const { [id]: _removed, ...remainingPreSnap } = state.preSnapStates;

      const size = clampToDesktop(saved.size, minSizeResolver(win.appId), {
        width: window.innerWidth,
        height: window.innerHeight,
      });
      const position = clampPosition(saved.position, size);

      const windows = state.windows.map((w) => (w.id === id ? { ...w, snapState: undefined, position, size } : w));
      return { ...laidOut(windows, state.snapSplits), preSnapStates: remainingPreSnap };
    });
  },

  releaseSnap: (id) => {
    set((state) => {
      const { [id]: _removed, ...preSnapStates } = state.preSnapStates;
      const windows = state.windows.map((w) => (w.id === id ? { ...w, snapState: undefined } : w));
      return { ...laidOut(windows, state.snapSplits), preSnapStates };
    });
  },

  setSnapSplit: (workspaceId, split) => {
    set((state) => laidOut(state.windows, { ...state.snapSplits, [workspaceId]: split }));
  },

  reflowToViewport: () => {
    set((state) => {
      let changed = false;
      const windows = state.windows.map((w) => {
        if (w.isMaximized) {
          const size = {
            width: window.innerWidth,
            height: window.innerHeight - taskbarHeight(),
          };
          if (w.size.width === size.width && w.size.height === size.height) return w;
          changed = true;
          return { ...w, position: { x: 0, y: 0 }, size };
        }
        if (w.snapState) {
          const next = onItsHalf(w, state.snapSplits);
          changed ||= next !== w;
          return next;
        }
        const minSize = minSizeResolver(w.appId);
        const size = clampToDesktop(w.size, minSize, {
          width: window.innerWidth,
          height: window.innerHeight,
        });
        const position = clampPosition(w.position, size);
        if (
          size.width === w.size.width &&
          size.height === w.size.height &&
          position.x === w.position.x &&
          position.y === w.position.y
        ) {
          return w;
        }
        changed = true;
        return { ...w, position, size };
      });
      return changed ? { windows } : state;
    });
  },

  toggleShowDesktop: () => {
    set((state) => {
      const ws = state.activeWorkspace;
      const visible = state.windows
        .filter((w) => w.isVisible && w.workspaceId === ws)
        .sort((a, b) => a.zIndex - b.zIndex);

      if (visible.length > 0) {
        const ids = visible.map((w) => w.id);
        return {
          windows: state.windows.map((w) => (ids.includes(w.id) ? { ...w, isVisible: false } : w)),
          showDesktopStash: { ...state.showDesktopStash, [ws]: ids },
        };
      }

      const stash = state.showDesktopStash[ws] ?? [];
      if (stash.length === 0) return state;
      let z = state.nextZIndex;
      const zFor = new Map<string, number>();
      for (const id of stash) {
        if (state.windows.some((w) => w.id === id)) zFor.set(id, z++);
      }
      return {
        windows: state.windows.map((w) => {
          const zIndex = zFor.get(w.id);
          return zIndex === undefined ? w : { ...w, isVisible: true, zIndex };
        }),
        nextZIndex: z,
        showDesktopStash: { ...state.showDesktopStash, [ws]: [] },
      };
    });
  },

  persistLayout: () => {
    const { windows, snapSplits } = get();
    saveLayout(windows, snapSplits);
  },

  adoptLinuxWindow: (id, key, place) => {
    set((state) => ({
      ...(place ? withFloating(state, id, place) : {}),
      windows: state.windows.map((w) =>
        w.id !== id
          ? w
          : place
            ? onItsHalf(
                {
                  ...w,
                  linux: key,
                  position: place.position,
                  size: place.size,
                  isMaximized: place.isMaximized,
                  snapState: place.snapState,
                  fullScreen: place.fullScreen === true,
                  workspaceId: clampWorkspace(place.workspaceId),
                  ...(place.elsewhere ? { elsewhere: place.elsewhere } : {}),
                },
                state.snapSplits,
              )
            : { ...w, linux: key },
      ),
    }));
  },

  restoreLayout: () => {
    const layout = loadLayout();
    linuxPlaces = layout.filter((p) => isLinuxWindow(p.appId) && p.linux);
    const persisted = layout.filter((p) => !isLinuxWindow(p.appId));
    const snapSplits = loadSnapSplits();
    if (persisted.length === 0) {
      const linuxOnly = linuxPlaces.length > 0;
      set({ snapSplits: usedSplits([], snapSplits), ...(linuxOnly ? { activeWorkspace: loadActiveWorkspace() } : {}) });
      return;
    }

    const maxZ = persisted.reduce((acc, w) => Math.max(acc, w.zIndex), 0);

    const windows: WindowInstance[] = persisted.map((p) => ({
      id: uuidv4(),
      appId: p.appId,
      title: p.title,
      position: p.position,
      size: p.size,
      isMaximized: p.isMaximized,
      isVisible: p.isVisible,
      zIndex: p.zIndex,
      snapState: p.snapState,
      workspaceId: clampWorkspace(p.workspaceId),
      ...(typeof p.id === "string" && readsFolder(p.appId) ? { before: p.id } : {}),
      ...(typeof p.savedState === "string" && p.savedState.length <= WINDOW_STATE_MAX
        ? { savedState: p.savedState }
        : {}),
      ...(p.elsewhere ? { elsewhere: p.elsewhere } : {}),
    }));

    let before: Floating = { preMaximizeStates: {}, preSnapStates: {} };
    windows.forEach((w, i) => (before = { ...before, ...withFloating(before, w.id, persisted[i]) }));

    set({
      windows,
      nextZIndex: maxZ + 1,
      snapSplits: usedSplits(windows, snapSplits),
      ...before,
      activeWorkspace: loadActiveWorkspace(),
    });
  },
}));

useWindowStore.subscribe((state) => {
  const top = topVisibleWindowId();
  if (top === null) return;
  if (!dialogFamily(state.windows, top).some((w) => w.attention)) return;
  useWindowStore.setState({ windows: withFamily(state.windows, top, { attention: false }) });
});
