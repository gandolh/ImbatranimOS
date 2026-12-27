const KEY = "imbatranim:desktop-session";
const VALID = /^[A-Za-z0-9_-]{16,64}$/;

let fallback: string | null = null;

function store(): Storage | null {
  try {
    return window.sessionStorage;
  } catch {
    return null;
  }
}

function randomId(): string {
  const bytes = new Uint8Array(16);
  crypto.getRandomValues(bytes);
  let text = "";
  for (const b of bytes) text += String.fromCharCode(b);
  return btoa(text).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

export function desktopSessionId(): string {
  try {
    const saved = store()?.getItem(KEY);
    if (saved && VALID.test(saved)) return saved;
  } catch {
    /* fall through to the in-memory id */
  }
  if (fallback) return fallback;
  return renewDesktopSessionId();
}

/** Gives the tab another desktop: `other`, one that was left, or a new one. */
export function renewDesktopSessionId(other?: string): string {
  const id = other !== undefined && VALID.test(other) ? other : randomId();
  fallback = id;
  try {
    store()?.setItem(KEY, id);
  } catch {
    /* the in-memory id serves this page */
  }
  return id;
}
