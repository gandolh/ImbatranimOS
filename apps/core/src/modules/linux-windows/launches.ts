import { v4 as uuidv4 } from "uuid";
import { useWindowStore, type WorkspaceId } from "../../shared/store/windowStore";
import { isDesktopShortcut } from "./desktopKeys";
import { LINUX_APP_PREFIX } from "./kind";

/** How long a start waits for its windows. */
export const LAUNCH_WAIT_MS = 60_000;

/**
 * A Linux app started from the desktop. Its id goes to the app in its environment (`XDG_ACTIVATION_TOKEN`), and the host
 * hands it back with the app's windows.
 */
export type Launch = {
  id: string;
  appId: string;
  /** The workspace it was started from, where its windows open. */
  workspaceId: WorkspaceId;
  /** `performance.now()`, as every time here. */
  at: number;
  /** The windows it brought, and their processes. */
  windows: Set<string>;
  pids: Set<number>;
};

let launches: Launch[] = [];
let press: { windowId: string; at: number } | null = null;

export function forgetLaunches(): void {
  launches = [];
  press = null;
}

/** Remember a start of `appId`, from the workspace on the screen. Returns the id its environment carries. */
export function startLaunch(appId: string): string {
  const { activeWorkspace } = useWindowStore.getState();
  const id = uuidv4();
  launches.push({
    id,
    appId,
    workspaceId: activeWorkspace,
    at: performance.now(),
    windows: new Set(),
    pids: new Set(),
  });
  return id;
}

/** The app didn't start: no window of it belongs to this launch. */
export function dropLaunch(id: string): void {
  launches = launches.filter((l) => l.id !== id);
}

/**
 * The launch a new window comes from, or null for one that opens as if nobody started it (an app started in a terminal,
 * or more than a minute ago).
 *
 * The id its process carries decides, while that launch has no window yet. After that the id can mean an older start: a
 * second Firefox window comes from the copy that runs already, with the first start's id in its environment. So a
 * launch of the same app that still waits for its first window comes before one that has a window. A launch that has
 * one still serves the app's other windows, such as the main window after a splash screen, but not another app's that
 * was started inside it and took its environment along.
 */
export function launchOf(window: { launch: string; appId: string; pid: number }): Launch | null {
  const now = performance.now();
  launches = launches.filter((l) => now - l.at <= LAUNCH_WAIT_MS);
  const want = (LINUX_APP_PREFIX + window.appId).toLowerCase();
  const named = launches.find((l) => l.id === window.launch);
  if (named && named.windows.size === 0) return named;
  const ofApp = launches.filter((l) => l.appId.toLowerCase() === want);
  const waiting = ofApp.find((l) => l.windows.size === 0);
  if (waiting) return waiting;
  if (named && (ofApp.includes(named) || (window.pid !== 0 && named.pids.has(window.pid)))) return named;
  return ofApp.at(-1) ?? null;
}

/** `launch` brought this window. */
export function served(launch: Launch, windowId: string, pid: number): void {
  launch.windows.add(windowId);
  if (pid !== 0) launch.pids.add(pid);
}

/** Whether the owner has pressed a key or a button in a window of another app since the launch. */
export function busyElsewhere(launch: Launch): boolean {
  return press !== null && press.at > launch.at && !launch.windows.has(press.windowId);
}

/** Whether the owner started this window and waited for it, so the keyboard goes to it as it opens. */
export function waitedFor(windowId: string): boolean {
  return launches.some((l) => l.windows.has(windowId) && !busyElsewhere(l));
}

const MODIFIERS = new Set(["Shift", "Control", "Alt", "Meta", "AltGraph", "CapsLock"]);

function notePress(target: EventTarget | null): void {
  const windowId = target instanceof Element && target.closest("[data-window-id]")?.getAttribute("data-window-id");
  if (windowId) press = { windowId, at: performance.now() };
}

const onPointerDown = (e: PointerEvent) => notePress(e.target);
const onKeyDown = (e: KeyboardEvent) => {
  if (!MODIFIERS.has(e.key) && !isDesktopShortcut(e)) notePress(e.target);
};
// A press inside a frame never reaches this page; the page losing the focus to the frame does.
const onBlur = () => {
  if (document.activeElement instanceof HTMLIFrameElement) notePress(document.activeElement);
};

/** Watch for the presses `busyElsewhere` answers by. Returns the way to stop. */
export function watchPresses(): () => void {
  document.addEventListener("pointerdown", onPointerDown, true);
  document.addEventListener("keydown", onKeyDown, true);
  window.addEventListener("blur", onBlur);
  return () => {
    document.removeEventListener("pointerdown", onPointerDown, true);
    document.removeEventListener("keydown", onKeyDown, true);
    window.removeEventListener("blur", onBlur);
  };
}
