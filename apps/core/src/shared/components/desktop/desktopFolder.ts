import { create } from "zustand";
import type { AppConfig } from "../../../contract";
import { api } from "../../../lib/axios";
import { prefsHydrated } from "../../../lib/prefs";
import { launcherFileName, useDesktopStore } from "../../store/desktopStore";
import { currentAppId } from "../../store/retiredApps";
import { ICON_HEIGHT, ICON_WIDTH } from "./layoutIcons";

export const DESKTOP_ROOT = "home";
export const DESKTOP_DIR = "Desktop";

const MAIN_GROUP = "Desktop Entry";
const APP_KEY = "X-Imbatranim-App";

export type FolderEntry = {
  name: string;
  path: string;
  type: "file" | "directory";
  size: number;
  modifiedAt: string;
};

export type Launcher = { name: string | null; app: string | null };

type ReadLauncher = Launcher & { stamp: string };

type AppRef = Pick<AppConfig, "id" | "name">;

export function isLauncherName(name: string): boolean {
  return name.toLowerCase().endsWith(".desktop");
}

const UNESCAPED: Record<string, string> = { s: " ", n: "\n", t: "\t", r: "\r", "\\": "\\" };

function unescapeValue(value: string): string {
  return value.replace(/\\([sntr\\])/g, (_, c: string) => UNESCAPED[c] ?? c);
}

function escapeValue(value: string): string {
  return value
    .replace(/\\/g, "\\\\")
    .replace(/\n/g, "\\n")
    .replace(/\t/g, "\\t")
    .replace(/\r/g, "\\r")
    .replace(/^ /, "\\s");
}

/** The desktop entry spec's string escapes; `X-` keys are the spec's vendor keys. `Exec=` is never read. */
export function parseLauncher(text: string): Launcher {
  const out: Launcher = { name: null, app: null };
  let group: string | null = null;
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim();
    if (line === "" || line.startsWith("#")) continue;
    if (line.startsWith("[") && line.endsWith("]")) {
      group = line.slice(1, -1);
      continue;
    }
    if (group !== MAIN_GROUP) continue;
    const eq = line.indexOf("=");
    if (eq < 0) continue;
    const key = line.slice(0, eq).trim();
    const value = unescapeValue(line.slice(eq + 1).trim());
    if (key === "Name" && out.name === null) out.name = value === "" ? null : value;
    else if (key === APP_KEY && out.app === null) out.app = value === "" ? null : value;
  }
  return out;
}

export function withLauncherName(text: string, name: string): string {
  const entry = `Name=${escapeValue(name)}`;
  const lines = text.split("\n");
  let group: string | null = null;
  let header = -1;
  for (const [i, raw] of lines.entries()) {
    const line = raw.trim();
    if (line.startsWith("[") && line.endsWith("]")) {
      group = line.slice(1, -1);
      if (group === MAIN_GROUP && header < 0) header = i;
      continue;
    }
    if (group !== MAIN_GROUP) continue;
    const eq = line.indexOf("=");
    if (eq >= 0 && line.slice(0, eq).trim() === "Name") {
      lines[i] = raw.endsWith("\r") ? `${entry}\r` : entry;
      return lines.join("\n");
    }
  }
  if (header < 0) return `[${MAIN_GROUP}]\n${entry}\n${text}`;
  lines.splice(header + 1, 0, entry);
  return lines.join("\n");
}

export function launcherText(app: AppRef): string {
  return `[${MAIN_GROUP}]\nType=Application\nName=${escapeValue(app.name)}\n${APP_KEY}=${app.id}\n`;
}

function statusOf(err: unknown): number | undefined {
  return (err as { response?: { status?: number } } | undefined)?.response?.status;
}

export async function listDesktop(): Promise<FolderEntry[]> {
  try {
    const { data } = await api.get<FolderEntry[]>("/files", { params: { root: DESKTOP_ROOT, path: DESKTOP_DIR } });
    return Array.isArray(data) ? data : [];
  } catch (err) {
    if (statusOf(err) !== 404) throw err;
    await api.post("/files/directory", { root: DESKTOP_ROOT, path: DESKTOP_DIR }).catch(() => undefined);
    return [];
  }
}

async function readLauncher(path: string): Promise<Launcher> {
  const { data } = await api.get<{ content: string }>("/files/content", { params: { root: DESKTOP_ROOT, path } });
  return parseLauncher(data.content);
}

async function writeLauncher(app: AppRef, fileName: string): Promise<void> {
  await api.put("/files/content", {
    root: DESKTOP_ROOT,
    path: `${DESKTOP_DIR}/${fileName}`,
    content: launcherText(app),
  });
}

export function freeLauncherName(appId: string, taken: ReadonlySet<string>): string {
  const first = launcherFileName(appId);
  if (!taken.has(first)) return first;
  const base = first.slice(0, -".desktop".length);
  let n = 2;
  while (taken.has(`${base}-${n}.desktop`)) n++;
  return `${base}-${n}.desktop`;
}

function openedApp(launcher: Launcher | undefined): string | null {
  return launcher?.app ? currentAppId(launcher.app) : null;
}

export function launchersToWrite(input: {
  apps: readonly AppRef[];
  entries: readonly FolderEntry[];
  launchers: Readonly<Record<string, Launcher>>;
  launched: readonly string[];
}): { write: { app: AppRef; fileName: string }[]; covered: string[] } {
  const named = new Set(Object.values(input.launchers).map(openedApp));
  const taken = new Set(input.entries.map((e) => e.name));
  const write: { app: AppRef; fileName: string }[] = [];
  const covered: string[] = [];
  for (const app of input.apps) {
    if (input.launched.includes(app.id)) continue;
    if (named.has(app.id)) {
      covered.push(app.id);
      continue;
    }
    const fileName = freeLauncherName(app.id, taken);
    taken.add(fileName);
    write.push({ app, fileName });
  }
  return { write, covered };
}

export type DesktopItem =
  | { kind: "launcher"; key: string; path: string; label: string; app: AppConfig }
  | { kind: "folder" | "file"; key: string; path: string; label: string };

/** The app a launcher opens, or undefined when it names none of `apps`: the desktop and search then hide it. */
export function launcherApp<T extends AppRef>(launcher: Launcher | undefined, apps: readonly T[]): T | undefined {
  const appId = openedApp(launcher);
  return appId === null ? undefined : apps.find((app) => app.id === appId);
}

const byName = (a: DesktopItem, b: DesktopItem) =>
  a.key.localeCompare(b.key, undefined, { numeric: true, sensitivity: "base" });

export function desktopItems(
  entries: readonly FolderEntry[],
  launchers: Readonly<Record<string, Launcher>>,
  apps: readonly AppConfig[],
): DesktopItem[] {
  const shown: { at: number; item: DesktopItem }[] = [];
  const folders: DesktopItem[] = [];
  const files: DesktopItem[] = [];
  for (const entry of entries) {
    if (entry.name.startsWith(".")) continue;
    const base = { key: entry.name, path: entry.path, label: entry.name };
    if (entry.type === "directory") {
      folders.push({ ...base, kind: "folder" });
    } else if (!isLauncherName(entry.name)) {
      files.push({ ...base, kind: "file" });
    } else {
      const launcher = launchers[entry.path];
      const app = launcherApp(launcher, apps);
      if (!app) continue;
      const label = launcher?.name ?? app.name;
      shown.push({ at: apps.indexOf(app), item: { ...base, kind: "launcher", label, app } });
    }
  }
  shown.sort((a, b) => a.at - b.at || byName(a.item, b.item));
  return [...shown.map((s) => s.item), ...folders.sort(byName), ...files.sort(byName)];
}

export type Point = { x: number; y: number };

export function dragSet(dragged: string, selected: ReadonlySet<string>): string[] {
  return selected.has(dragged) ? [...selected] : [dragged];
}

export function folderUnder(
  point: Point,
  items: readonly DesktopItem[],
  positions: Readonly<Record<string, Point>>,
  moving: ReadonlySet<string>,
): DesktopItem | null {
  for (const item of items) {
    if (item.kind !== "folder" || moving.has(item.key)) continue;
    const at = positions[item.key];
    if (!at) continue;
    if (point.x >= at.x && point.x < at.x + ICON_WIDTH && point.y >= at.y && point.y < at.y + ICON_HEIGHT) {
      return item;
    }
  }
  return null;
}

export function moveFailureMessage(failed: readonly string[], total: number, verb = "move"): string | null {
  if (failed.length === 0) return null;
  if (total === 1) return `Could not ${verb} \u201c${failed[0]}\u201d.`;
  return `Could not ${verb} ${failed.length} of ${total} items.`;
}

type FolderState = {
  entries: FolderEntry[] | null;
  launchers: Record<string, ReadLauncher>;
};

export const useDesktopFolderStore = create<FolderState>(() => ({ entries: null, launchers: {} }));

function sameEntries(a: readonly FolderEntry[] | null, b: readonly FolderEntry[]): boolean {
  if (a === null || a.length !== b.length) return false;
  return a.every(
    (e, i) => e.name === b[i].name && e.type === b[i].type && e.size === b[i].size && e.modifiedAt === b[i].modifiedAt,
  );
}

function sameLaunchers(a: Record<string, ReadLauncher>, b: Record<string, ReadLauncher>): boolean {
  const keys = Object.keys(a);
  return keys.length === Object.keys(b).length && keys.every((k) => a[k] === b[k]);
}

const stampOf = (e: FolderEntry) => `${e.modifiedAt}|${e.size}`;

const isLauncherEntry = (e: FolderEntry) => e.type === "file" && isLauncherName(e.name) && !e.name.startsWith(".");

async function listOnce(): Promise<void> {
  let entries: FolderEntry[];
  try {
    entries = await listDesktop();
  } catch {
    return;
  }
  const known = useDesktopFolderStore.getState().launchers;
  const launchers: Record<string, ReadLauncher> = {};
  await Promise.all(
    entries.filter(isLauncherEntry).map(async (e) => {
      const stamp = stampOf(e);
      const cached = known[e.path];
      if (cached?.stamp === stamp) {
        launchers[e.path] = cached;
        return;
      }
      try {
        launchers[e.path] = { ...(await readLauncher(e.path)), stamp };
      } catch {
        return;
      }
    }),
  );
  const now = useDesktopFolderStore.getState();
  if (sameEntries(now.entries, entries) && sameLaunchers(now.launchers, launchers)) return;
  useDesktopFolderStore.setState({ entries, launchers });
}

let listing: Promise<void> | null = null;
let listAgain = false;

export function refreshDesktop(): Promise<void> {
  if (listing) {
    listAgain = true;
    return listing;
  }
  listing = (async () => {
    do {
      listAgain = false;
      await listOnce();
    } while (listAgain);
  })().finally(() => {
    listing = null;
  });
  return listing;
}

function everyLauncherRead(entries: readonly FolderEntry[], launchers: Record<string, ReadLauncher>): boolean {
  return entries.every((e) => !isLauncherEntry(e) || launchers[e.path]?.stamp === stampOf(e));
}

let syncing = false;
let syncNext: readonly AppRef[] | null = null;

export async function syncLaunchers(apps: readonly AppRef[]): Promise<void> {
  if (syncing) {
    syncNext = apps;
    return;
  }
  syncing = true;
  try {
    let next: readonly AppRef[] | null = apps;
    while (next) {
      const current: readonly AppRef[] = next;
      syncNext = null;
      await syncOnce(current);
      next = syncNext;
    }
  } finally {
    syncing = false;
  }
}

async function syncOnce(apps: readonly AppRef[]): Promise<void> {
  if (!prefsHydrated()) return;
  const { entries, launchers } = useDesktopFolderStore.getState();
  if (entries === null || !everyLauncherRead(entries, launchers)) return;
  const plan = launchersToWrite({ apps, entries, launchers, launched: useDesktopStore.getState().launched });
  const written: string[] = [];
  let failed = false;
  for (const { app, fileName } of plan.write) {
    try {
      await writeLauncher(app, fileName);
      written.push(app.id);
    } catch {
      failed = true;
    }
  }
  useDesktopStore.getState().noteLaunched([...plan.covered, ...written], !failed);
  if (written.length > 0) await refreshDesktop();
}

export function hasLauncher(state: FolderState, appId: string): boolean {
  return Object.values(state.launchers).some((l) => openedApp(l) === appId);
}

export function useHasLauncher(appId: string | null): boolean {
  return useDesktopFolderStore((s) => appId !== null && hasLauncher(s, appId));
}

export async function addToDesktop(app: AppRef): Promise<void> {
  const entries = useDesktopFolderStore.getState().entries ?? (await listDesktop());
  await writeLauncher(app, freeLauncherName(app.id, new Set(entries.map((e) => e.name))));
  useDesktopStore.getState().noteLaunched([app.id]);
  await refreshDesktop();
}
