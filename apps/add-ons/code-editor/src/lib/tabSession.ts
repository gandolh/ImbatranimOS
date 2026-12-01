export type SavedTab = { root: string; path: string };

const KEY = "imbatranimos:code-editor:tabs";

type SessionRecord = { [windowId: string]: SavedTab[] };

function isTab(t: unknown): t is SavedTab {
  return (
    typeof t === "object" &&
    t !== null &&
    typeof (t as SavedTab).root === "string" &&
    typeof (t as SavedTab).path === "string"
  );
}

function readRecord(): SessionRecord {
  try {
    const raw = sessionStorage.getItem(KEY);
    if (!raw) return {};
    const parsed: unknown = JSON.parse(raw);
    if (Array.isArray(parsed)) {
      const tabs = parsed.filter(isTab);
      return tabs.length > 0 ? { shared: tabs } : {};
    }
    if (typeof parsed !== "object" || parsed === null) return {};
    const out: SessionRecord = {};
    for (const [id, list] of Object.entries(parsed)) {
      if (!Array.isArray(list)) continue;
      const tabs = list.filter(isTab);
      if (tabs.length > 0) out[id] = tabs;
    }
    return out;
  } catch {
    return {};
  }
}

function writeRecord(record: SessionRecord): void {
  try {
    if (Object.keys(record).length === 0) sessionStorage.removeItem(KEY);
    else sessionStorage.setItem(KEY, JSON.stringify(record));
  } catch {
    // quota exceeded or storage disabled — the session record is optional
  }
}

export function saveTabSession(windowId: string, tabs: SavedTab[]): void {
  const record = readRecord();
  if (tabs.length > 0) record[windowId] = tabs;
  else delete record[windowId];
  writeRecord(record);
}

export function forgetTabSession(windowId: string): void {
  const record = readRecord();
  if (!(windowId in record)) return;
  delete record[windowId];
  writeRecord(record);
}

export function loadTabSession(): SavedTab[][] {
  return Object.values(readRecord());
}

let pool: [string, SavedTab[]][] | null = null;
const claimedBy = new Map<string, SavedTab[]>();

export function claimTabSession(windowId: string): SavedTab[] {
  const already = claimedBy.get(windowId);
  if (already) return [...already];
  pool ??= Object.entries(readRecord());
  const next = pool.shift();
  const tabs = next ? next[1] : [];
  claimedBy.set(windowId, tabs);
  if (next) {
    const record = readRecord();
    delete record[next[0]];
    writeRecord(record);
  }
  return [...tabs];
}

export function resetTabSessionClaim(): void {
  pool = null;
  claimedBy.clear();
}
