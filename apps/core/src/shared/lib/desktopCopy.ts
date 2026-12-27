import { desktopSessionId, renewDesktopSessionId } from "@imbatranim/ui";
import { useAuthStore } from "../../modules/auth/store/authStore";
import { useLinuxWindowsStore } from "../../modules/linux-windows/linuxWindowsStore";
import {
  appMinSize,
  clampToDesktop,
  clampWorkspace,
  desktopSize,
  loadLayout,
  openingPlace,
  saveActiveWorkspace,
  saveLayout,
  type PersistedWindow,
  type ScreenPlace,
  type SnapSplits,
} from "../store/windowStore";
import { layoutText, PAGE_ID, placesScreen } from "./desktopLayout";
import { markStartupRan } from "./startup";

/** A desktop no tab shows, as the server keeps it: `layout` is a {@link layoutText}, maybe an older version's. */
export type LeftDesktop = { id: string; layout: string };

type Kept = { windows: PersistedWindow[]; snapSplits: SnapSplits; workspace: unknown; screen: string | null };

/** How many other sizes of screen a window remembers its place for. */
const MAX_SCREENS = 6;

/** A tab without a windows socket says this often that it is still there; the server counts on 90 seconds. */
const RENEW_MS = 30_000;
const LEASE_MS = 90_000;
const WRITE_TIMEOUT_MS = 10_000;
/** The browser finishes a request of up to 64 KiB for a page that is gone. */
const KEEPALIVE_MAX_BYTES = 60 * 1024;

const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null;
const isPair = (v: unknown, a: string, b: string) => isRecord(v) && Number.isFinite(v[a]) && Number.isFinite(v[b]);

function isPlace(v: unknown): v is ScreenPlace {
  return isRecord(v) && isPair(v.position, "x", "y") && isPair(v.size, "width", "height");
}

/** A window of the server's copy, with what an older version didn't write filled in; none when it names no app. */
function readWindow(v: unknown, index: number): PersistedWindow[] {
  if (!isRecord(v) || typeof v.appId !== "string") return [];
  const place = isPlace(v) ? v : { position: { x: 0, y: 0 }, size: { width: 800, height: 600 } };
  const elsewhere = isRecord(v.elsewhere) ? Object.entries(v.elsewhere).filter(([, p]) => isPlace(p)) : [];
  return [
    {
      ...(v as PersistedWindow),
      title: typeof v.title === "string" ? v.title : v.appId,
      position: place.position,
      size: place.size,
      isMaximized: v.isMaximized === true,
      isVisible: v.isVisible !== false,
      zIndex: Number.isFinite(v.zIndex) ? Number(v.zIndex) : index + 1,
      elsewhere: Object.fromEntries(elsewhere) as Record<string, ScreenPlace>,
    },
  ];
}

function read(text: string): Kept {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    raw = null;
  }
  const { windows, snapSplits, workspace, screen } = isRecord(raw) ? raw : {};
  const list = Array.isArray(raw) ? raw : windows;
  return {
    windows: Array.isArray(list) ? list.flatMap(readWindow) : [],
    snapSplits: isRecord(snapSplits) ? snapSplits : {},
    workspace,
    screen: typeof screen === "string" ? screen : null,
  };
}

/** A place from another size of screen, whole on this one. */
function fitted(place: ScreenPlace, appId: string): ScreenPlace {
  const desktop = desktopSize();
  if (place.isMaximized) return { ...place, position: { x: 0, y: 0 }, size: desktop };
  const viewport = { width: window.innerWidth, height: window.innerHeight };
  const size = clampToDesktop(place.size, appMinSize(appId), viewport);
  const within = (at: number, room: number) => Math.max(0, Math.min(at, room));
  const { x, y } = place.position;
  const position = { x: within(x, desktop.width - size.width), y: within(y, desktop.height - size.height) };
  return { ...place, position, size };
}

/**
 * The windows as this screen has them. A phone gives each its place. Any other screen gives back the places it had at
 * this very size, else the ones used last, fitted. The places of the screen they come from are kept beside them.
 */
function onThisScreen({ windows, snapSplits, screen }: Kept): Pick<Kept, "windows" | "snapSplits"> {
  const here = placesScreen();
  const viewport = { width: window.innerWidth, height: window.innerHeight };
  const splits: SnapSplits = screen === null ? {} : { ...snapSplits };
  const placed = windows.map((w): PersistedWindow => {
    const workspace = clampWorkspace(w.workspaceId);
    const own: ScreenPlace = {
      position: w.position,
      size: w.size,
      isMaximized: w.isMaximized,
      snapState: w.snapState,
      split: w.snapState && snapSplits[workspace],
    };
    const others = { ...w.elsewhere };
    if (screen !== null && screen !== here) {
      delete others[screen];
      others[screen] = own;
    }
    const opening = openingPlace(viewport, appMinSize(w.appId));
    let place: ScreenPlace;
    if (here === null || opening) {
      place = opening ? { ...opening, isMaximized: opening.maximized } : own;
    } else {
      const same = screen === here ? own : others[here];
      place = same ?? fitted((screen === null ? Object.values(others).at(-1) : undefined) ?? own, w.appId);
      if (place.snapState && place.split) splits[workspace] = place.split;
      delete others[here];
    }
    const { elsewhere: _before, ...rest } = w;
    const kept = Object.entries(others).slice(-MAX_SCREENS);
    return {
      ...rest,
      position: place.position,
      size: place.size,
      isMaximized: place.isMaximized,
      snapState: place.snapState,
      ...(kept.length > 0 ? { elsewhere: Object.fromEntries(kept) } : {}),
    };
  });
  return { windows: placed, snapSplits: splits };
}

/**
 * Makes `desktop` this tab's: its id, so that its shells and Linux apps come back, and its windows, in the tab's own
 * storage, from where they are restored as after a reload. A tab that can keep nothing starts empty instead.
 */
export function continueDesktop(desktop: LeftDesktop): void {
  const kept = read(desktop.layout);
  const { windows, snapSplits } = onThisScreen(kept);
  saveLayout(windows, snapSplits);
  if (loadLayout().length < windows.length) return;
  saveActiveWorkspace(clampWorkspace(kept.workspace));
  renewDesktopSessionId(desktop.id);
  markStartupRan();
}

/** The desktop and the layout the server has, as far as this page knows. */
let known = "";
let writing = false;
let changedMeanwhile = false;
/** Since when another tab has the desktop, on the monotonic clock. */
let refusedSince: number | null = null;

const named = (layout: string | null) => `${desktopSessionId()} ${layout ?? ""}`;
const socketUp = () => useLinuxWindowsStore.getState().connected;

/** Writes from now on. `base` is the layout the server has already. */
export function startCopying(base: string | null): void {
  known = named(base);
  setInterval(() => write({ renew: socketUp() !== true }), RENEW_MS);
  useLinuxWindowsStore.subscribe((s, before) => {
    if (s.connected === false && before.connected !== false) write({ renew: true });
  });
  write({ renew: socketUp() === false });
}

/** `renew`: also when nothing changed, for a tab without a windows socket, which is how the server knows it is there. */
export function write({ leaving = false, renew = false }: { leaving?: boolean; renew?: boolean } = {}): void {
  if (!useAuthStore.getState().authenticated) return;
  const layout = layoutText();
  const next = named(layout);
  const must = layout !== null && (renew || (leaving && (writing || socketUp() !== true)));
  if (next === known && !must) return;
  if (leaving) {
    known = next;
    void put(layout, true).catch(() => undefined);
    return;
  }
  if (writing) {
    changedMeanwhile = true;
    return;
  }
  writing = true;
  void put(layout, false)
    .then(
      ({ ok, status }) => {
        if (status === 409) refused();
        else refusedSince = null;
        if (ok || status === 413) known = next;
      },
      () => undefined,
    )
    .finally(() => {
      writing = false;
      if (!changedMeanwhile) return;
      changedMeanwhile = false;
      write();
    });
}

function put(layout: string | null, leaving: boolean): Promise<Response> {
  const body = JSON.stringify({ tab: PAGE_ID, layout, leaving });
  return fetch(`${import.meta.env.VITE_API_URL}/desktop-sessions/${desktopSessionId()}`, {
    method: "PUT",
    credentials: "include",
    keepalive: new Blob([body]).size <= KEEPALIVE_MAX_BYTES,
    headers: { "Content-Type": "application/json" },
    body,
    signal: AbortSignal.timeout(WRITE_TIMEOUT_MS),
  });
}

/**
 * Another page has this desktop. It may be this tab's own page from before a reload or a crash, which the server
 * forgets within a lease. After that it is another tab, and this one goes on as a desktop of its own. A tab whose
 * windows socket is refused does so sooner (`connection.ts`).
 */
function refused(): void {
  refusedSince ??= performance.now();
  if (performance.now() - refusedSince < LEASE_MS) return;
  refusedSince = null;
  renewDesktopSessionId();
  changedMeanwhile = true;
}
