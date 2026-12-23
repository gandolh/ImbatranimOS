import type { StateStorage } from "zustand/middleware";
import { api } from "./axios";
import { useNotificationStore } from "../shared/store/notificationStore";

const WRITE_DEBOUNCE_MS = 400;
/** A read that takes longer counts as failed. */
const READ_TIMEOUT_MS = 10_000;

const RETRY_BASE_MS = 5_000;
const RETRY_MAX_MS = 60_000;

/**
 * Keys that live on the server. Anything not in here is not a dotfile.
 *
 * Adding a store to this list is **not optional bookkeeping** — `writePref`
 * silently drops anything absent, so a store wired to `prefsStorage` without an
 * entry here persists to localStorage only and looks like it works right up
 * until you sign in from a second browser. Default apps and Open with's file associations shipped
 * that way for exactly as long as it took to check the server copy.
 */
export const DOTFILE_KEYS = [
  "imbatranimos:appearance",
  "wallpaper-storage",
  "desktop-storage",
  "imbatranimos:addons",
  "imbatranimos:file-associations",
  "imbatranimos:startup",
  "imbatranimos:app-id-migrations",
  "imbatranimos:linux-apps",
  "imbatranimos:sound",
  "imbatranimos:start-pins",
] as const;

type Cache = Map<string, string>;

const cache: Cache = new Map();
const pendingWrites = new Map<string, string>();
let writeTimer: ReturnType<typeof setTimeout> | undefined;
let hydrated = false;
let hydrating: Promise<void> | null = null;

let inFlight = false;
let flushAgain = false;
let retryTimer: ReturnType<typeof setTimeout> | undefined;
let retryDelay = RETRY_BASE_MS;
let waitingForAuth = false;

function readLocal(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

function writeLocal(key: string, value: string): void {
  try {
    localStorage.setItem(key, value);
  } catch {
    // Quota or private mode. The server copy is the real one; losing the
    // first-paint cache costs a flash on the next boot, not any data.
  }
}

for (const key of DOTFILE_KEYS) {
  const local = readLocal(key);
  if (local !== null) cache.set(key, local);
}

/** True once the server's copy has been merged in. */
export function prefsHydrated(): boolean {
  return hydrated;
}

/**
 * Fetch the dotfiles and merge them over the local mirror.
 *
 * Call **after** authentication — the route is guarded, and calling it from the
 * lock screen would be a guaranteed 401 on every boot. Idempotent and
 * de-duplicated, so two callers racing at startup make one request. Rejects when
 * the server could not be read: the mirror is then no more than it was, and the
 * caller tries again.
 *
 * A key the server does not know keeps its local value **and is pushed up**:
 * that is the migration for anyone who configured this machine before dotfiles
 * existed, and it is a one-liner rather than a separate migration step because
 * "the server has not got it yet" and "this is a legacy local value" are the
 * same condition.
 */
export function hydratePrefs(): Promise<void> {
  if (hydrated) return Promise.resolve();
  if (hydrating) return hydrating;
  hydrating = api
    .get<Record<string, string>>("/prefs", { timeout: READ_TIMEOUT_MS })
    .then((res) => {
      const server = res.data ?? {};
      const toSeed: { key: string; value: string }[] = [];
      for (const key of DOTFILE_KEYS) {
        const remote = server[key];
        if (typeof remote === "string") {
          cache.set(key, remote);
          writeLocal(key, remote);
        } else {
          const local = cache.get(key);
          if (local !== undefined) toSeed.push({ key, value: local });
        }
      }
      hydrated = true;
      if (toSeed.length > 0) {
        void api.put("/prefs", { entries: toSeed }).catch(() => undefined);
      }
    })
    .finally(() => {
      hydrating = null;
    });
  return hydrating;
}

/** Read a dotfile from the mirror. Synchronous by design — see the note above. */
export function readPref(key: string): string | null {
  return cache.get(key) ?? null;
}

/** Write a dotfile: mirror immediately, server on a debounce. */
export function writePref(key: string, value: string): void {
  cache.set(key, value);
  writeLocal(key, value);
  if (!(DOTFILE_KEYS as readonly string[]).includes(key)) return;
  pendingWrites.set(key, value);
  if (writeTimer !== undefined) clearTimeout(writeTimer);
  writeTimer = setTimeout(flushPrefs, WRITE_DEBOUNCE_MS);
}

function statusOf(err: unknown): number | undefined {
  return (err as { response?: { status?: number } } | undefined)?.response?.status;
}

function reportSaveFailure(): void {
  useNotificationStore.getState().notify({
    title: "Could not save your settings",
    body: "The server refused the change. It has been discarded. Try again.",
    level: "error",
  });
}

/**
 * Push any pending writes now.
 *
 * Called on a debounce, and again when the tab is hidden or unloading — a
 * wallpaper changed two hundred milliseconds before closing the tab should not
 * be the one change that does not stick.
 *
 * Durability: the batch is NOT cleared before the request. It used
 * to be, and the rejection was swallowed, so one blip lost the write forever —
 * and worse, `hydratePrefs` merges server-over-local, so the change looked
 * applied (the localStorage mirror lied) until the next sign-in snapped it back
 * to the stale server copy. Entries now leave the queue only on confirmation,
 * and only if no newer value arrived meanwhile (newest write always wins).
 */
export function flushPrefs(): void {
  if (writeTimer !== undefined) {
    clearTimeout(writeTimer);
    writeTimer = undefined;
  }
  if (retryTimer !== undefined) {
    clearTimeout(retryTimer);
    retryTimer = undefined;
  }
  if (pendingWrites.size === 0) return;
  if (inFlight) {
    flushAgain = true;
    return;
  }

  const sent = new Map(pendingWrites);
  const entries = [...sent].map(([key, value]) => ({ key, value }));
  inFlight = true;
  waitingForAuth = false;

  void api
    .put("/prefs", { entries })
    .then(() => {
      for (const [key, value] of sent) {
        if (pendingWrites.get(key) === value) pendingWrites.delete(key);
      }
      retryDelay = RETRY_BASE_MS;
    })
    .catch((err: unknown) => {
      const status = statusOf(err);
      if (status === 401) {
        waitingForAuth = true;
        return;
      }
      if (status !== undefined && status >= 400 && status < 500) {
        for (const [key, value] of sent) {
          if (pendingWrites.get(key) === value) pendingWrites.delete(key);
        }
        reportSaveFailure();
        return;
      }
      retryTimer = setTimeout(flushPrefs, retryDelay);
      retryDelay = Math.min(retryDelay * 2, RETRY_MAX_MS);
    })
    .finally(() => {
      inFlight = false;
      if (flushAgain) {
        flushAgain = false;
        flushPrefs();
      }
    });
}

/**
 * The unload flush.
 *
 * `beforeunload` + a plain XHR was an aspiration, not a behaviour: browsers
 * routinely abort in-flight XHR as the page goes away. `fetch(..., {keepalive:
 * true})` is the one transport the browser promises to finish. (Not
 * `sendBeacon`: it is POST-only, and reshaping a PUT API for a transport quirk
 * is backwards.) Keepalive caps in-flight bodies at 64 KiB — dotfile batches
 * are small JSON, comfortably inside it.
 *
 * Entries stay queued regardless: the page cannot observe the outcome, and a
 * bfcache resurrection simply retries.
 */
export function flushPrefsKeepalive(): void {
  if (pendingWrites.size === 0) return;
  const entries = [...pendingWrites].map(([key, value]) => ({ key, value }));
  try {
    void fetch(`${import.meta.env.VITE_API_URL}/prefs`, {
      method: "PUT",
      credentials: "include",
      keepalive: true,
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ entries }),
    }).catch(() => undefined);
  } catch {
    // Nothing useful to do while the page is going away.
  }
}

/** True while a batch is held back waiting for the session to come back. */
export function prefsWaitingForAuth(): boolean {
  return waitingForAuth;
}

/**
 * The zustand `StateStorage` the dotfile stores persist through.
 *
 * Synchronous, which matters: an async storage makes `persist` hydrate on a
 * later tick, and every store that drives a visual would flash its default
 * first. Reading the mirror is synchronous, and the server catches up
 * underneath.
 */
export const prefsStorage: StateStorage = {
  getItem: (name) => readPref(name),
  setItem: (name, value) => writePref(name, value),
  removeItem: (name) => {
    cache.delete(name);
    try {
      localStorage.removeItem(name);
    } catch {
      /* nothing to do */
    }
    void api.delete(`/prefs/${encodeURIComponent(name)}`).catch(() => undefined);
  },
};

/**
 * {@link prefsStorage} for a store that migrates older copies. Such a store
 * writes as it loads, which is before the server has been read, and that write
 * would put this browser's old copy over the server's, so until a read has
 * worked the write stays in this browser.
 */
export const readFirstStorage: StateStorage = {
  getItem: (name) => prefsStorage.getItem(name),
  removeItem: (name) => prefsStorage.removeItem(name),
  setItem: (name, value) => {
    void prefsStorage.setItem(name, value);
    if (!hydrated) pendingWrites.delete(name);
  },
};

/** Test seam: forget everything, as a fresh browser would have it. */
export function resetPrefsForTest(): void {
  cache.clear();
  pendingWrites.clear();
  hydrated = false;
  hydrating = null;
  if (writeTimer !== undefined) clearTimeout(writeTimer);
  writeTimer = undefined;
  if (retryTimer !== undefined) clearTimeout(retryTimer);
  retryTimer = undefined;
  inFlight = false;
  flushAgain = false;
  retryDelay = RETRY_BASE_MS;
  waitingForAuth = false;
}

/** Test seam: what is still queued for the server. */
export function pendingPrefsForTest(): Record<string, string> {
  return Object.fromEntries(pendingWrites);
}

/** Test seam: what the mirror currently holds. */
export function prefsCacheForTest(): Record<string, string> {
  return Object.fromEntries(cache);
}
