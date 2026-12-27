import { NAMELESS_LINUX_APP } from "../../modules/linux-windows/kind";

/** Where an app's window was when it last closed, as a new one opens there. */
export type WindowPlace = {
  position: { x: number; y: number };
  /** Left out for a Linux app, which chooses its own size. */
  size?: { width: number; height: number };
  maximized?: boolean;
};

/**
 * One place per app and per browser, not part of a tab's layout: a place that is good on a large monitor is not good
 * on a laptop, so it doesn't go to the server. A change to what is stored takes a new version in the key.
 */
const STORAGE_KEY = "imbatranimos:window-places:v1";
const MAX_APPS = 200;

type Entry = [appId: string, place: WindowPlace];

const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null;

const isLength = (v: unknown) => Number.isFinite(v) && Number(v) > 0;

function isPlace(v: unknown): v is WindowPlace {
  if (!isRecord(v) || !isRecord(v.position)) return false;
  const { position, size, maximized } = v;
  return (
    Number.isFinite(position.x) &&
    Number.isFinite(position.y) &&
    (size === undefined || (isRecord(size) && isLength(size.width) && isLength(size.height))) &&
    (maximized === undefined || typeof maximized === "boolean")
  );
}

const isEntry = (v: unknown): v is Entry => Array.isArray(v) && typeof v[0] === "string" && isPlace(v[1]);

/** Oldest first; empty when the storage is blocked or holds something else. */
function readAll(): Entry[] {
  try {
    const stored: unknown = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? "[]");
    return Array.isArray(stored) ? stored.filter(isEntry) : [];
  } catch {
    return [];
  }
}

/** Linux apps that give no name share one id, so a place under it may be another program's: none is read or kept. */
const hasPlaces = (appId: string) => appId !== NAMELESS_LINUX_APP;

export function readWindowPlace(appId: string): WindowPlace | null {
  if (!hasPlaces(appId)) return null;
  return readAll().find(([id]) => id === appId)?.[1] ?? null;
}

/** Never throws: a window has to close with the storage blocked or full too. */
export function rememberWindowPlace(appId: string, place: WindowPlace): void {
  if (!hasPlaces(appId) || !isPlace(place)) return;
  const others = readAll().filter(([id]) => id !== appId);
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify([...others, [appId, place]].slice(-MAX_APPS)));
  } catch {
    // blocked or full: the app opens where it did before
  }
}
