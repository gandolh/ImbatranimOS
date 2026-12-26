import { AppWindow } from "lucide-react";
import { desktopSessionId } from "@imbatranim/ui";
import { api } from "../../lib/axios";
import { apiUrl } from "../marketplace/apiUrl";
import { APP_REGISTRY } from "../../manifest";
import type { AppConfig } from "../../contract";
import { noteRegistryChanged } from "../../shared/registry/marketplace";
import { notify } from "../../shared/store/notificationStore";
import { hasIconTheme, iconThemeFolder, useAppearanceStore } from "../../shared/store/appearanceStore";
import { dropLaunch, startLaunch } from "./launches";
import { LINUX_APP_PREFIX } from "./kind";

/**
 * Start's Linux entries: one per `.desktop` file the user's installed Linux
 * apps ship, read by the backend. They are spliced into `APP_REGISTRY`, as
 * marketplace apps are, so Start, the palette, pinning and Settings → Apps
 * treat them like any app; opening one launches the program instead of
 * opening a window. Its windows arrive as Linux windows, whose app id is
 * the same `linux:<id>`, so they find this entry's icon.
 */

/** A desktop action: another way to start the app, such as Firefox's New Window. */
export type LinuxAction = { id: string; name: string };

export type LinuxLauncher = {
  id: string;
  /** In the browser's language when the entry has it (the backend picks). */
  name: string;
  comment: string;
  hasIcon: boolean;
  actions?: LinuxAction[];
  /**
   * The extensions and whole file names it opens as a file (`odt`), which
   * the backend works out from its desktop entry and the shared-mime-info
   * globs. Empty or missing when it takes no file.
   */
  opens?: string[];
};

let launcherIds = new Set<string>();
let launcherActions = new Map<string, LinuxAction[]>();
let launcherOpens = new Map<string, string[]>();

/**
 * The Linux apps that open a file, as app ids in Start's order: those
 * claiming any of `keys` (a file's lowercase extension and whole name), or,
 * with `null`, every one that opens any file.
 */
export function linuxAppsOpening(keys: string[] | null): string[] {
  const out: string[] = [];
  for (const [appId, opens] of launcherOpens) {
    if (keys === null ? opens.length > 0 : keys.some((k) => k !== "" && opens.includes(k))) out.push(appId);
  }
  return out;
}

/** Every extension or name some installed Linux app opens. */
export function linuxOpenedKeys(): string[] {
  return [...new Set([...launcherOpens.values()].flat())];
}

/**
 * The desktop actions of the Linux app `appId` (a launcher's, or a Linux
 * window's, whose app id is the launcher's when the app names itself after
 * its desktop file, as Firefox does). Empty for any other app.
 */
export function linuxLauncherActions(appId: string): LinuxAction[] {
  return launcherActions.get(appId) ?? [];
}

/** What a Linux app is called: its launcher's name, or the id the app gives itself. */
export function linuxAppName(appId: string): string {
  return APP_REGISTRY.find((a) => a.id === appId)?.name ?? (appId.slice(LINUX_APP_PREFIX.length) || "This app");
}

function languages(): string {
  const list = typeof navigator === "undefined" ? [] : (navigator.languages ?? [navigator.language]);
  return list.filter(Boolean).join(",");
}

export function isLinuxLauncher(appId: string): boolean {
  return launcherIds.has(appId);
}

/** A launcher's icon: the chosen icon theme's when it has one for the app, else the app's own (the backend picks). */
function iconUrl(id: string, theme: string | null): string {
  const url = apiUrl(`linux-apps/launchers/${encodeURIComponent(id)}/icon`);
  if (theme !== null) url.searchParams.set("theme", theme);
  return url.href;
}

/**
 * The icon has a shape of its own, whichever set is chosen, so it is drawn as an icon theme's picture is: at the tile's
 * full size with nothing of ours around it (`packIcon.ts`). An app without an icon keeps the line icon on the tile.
 */
function toAppConfig(l: LinuxLauncher): AppConfig {
  const Icon: AppConfig["icon"] = ({ size = 18, className }) => {
    const theme = useAppearanceStore(iconThemeFolder);
    return l.hasIcon ? (
      <img
        src={iconUrl(l.id, theme)}
        width={size}
        height={size}
        alt=""
        className={className}
        draggable={false}
        data-theme-icon=""
      />
    ) : (
      <AppWindow size={size} className={className} />
    );
  };
  if (l.hasIcon) Icon.tile = "transparent";
  return {
    id: LINUX_APP_PREFIX + l.id,
    name: l.name,
    description: l.comment || "A Linux app",
    meta: ["Linux app"],
    icon: Icon,
    component: () => null,
    multiInstance: true,
    defaultSize: { width: 800, height: 600 },
    minSize: { width: 120, height: 80 },
  };
}

/** Replace Start's Linux entries with what the profile holds now. */
export function syncLinuxLaunchers(launchers: LinuxLauncher[]): void {
  for (let i = APP_REGISTRY.length - 1; i >= 0; i--) {
    if (launcherIds.has(APP_REGISTRY[i].id)) APP_REGISTRY.splice(i, 1);
  }
  const taken = new Set(APP_REGISTRY.map((a) => a.id));
  const next = new Set<string>();
  const actions = new Map<string, LinuxAction[]>();
  const opensMap = new Map<string, string[]>();
  for (const l of launchers) {
    const app = toAppConfig(l);
    if (taken.has(app.id)) continue;
    APP_REGISTRY.push(app);
    next.add(app.id);
    if (l.actions?.length) actions.set(app.id, l.actions);
    const opens = (l.opens ?? []).map((o) => o.toLowerCase());
    if (opens.length > 0) opensMap.set(app.id, opens);
  }
  launcherIds = next;
  launcherActions = actions;
  launcherOpens = opensMap;
  noteRegistryChanged();
}

/**
 * A theme that was removed in Linux apps puts the icon choice back to our own. Only the backend's list says so:
 * while it can't be read, the choice stays.
 */
async function dropRemovedIconTheme(): Promise<void> {
  const { icons, setIcons } = useAppearanceStore.getState();
  if (icons === "imbatranimos") return;
  try {
    const { data } = await api.get<{ id: string }[]>("/linux-apps/icon-themes");
    if (Array.isArray(data) && !hasIconTheme(icons, data)) setIcons("imbatranimos");
  } catch {
    // Not reachable now: the choice stays, and each icon shows our drawing while its file doesn't load.
  }
}

let watchingIconTheme = false;

/**
 * Read the launchers again: at sign-in, after an install or removal, and when the icon theme or its variant changes
 * (an entry with no icon of its own may have one in the theme). The first read starts that watch.
 */
export async function reloadLinuxLaunchers(): Promise<void> {
  if (!watchingIconTheme) {
    watchingIconTheme = true;
    useAppearanceStore.subscribe((state, before) => {
      if (iconThemeFolder(state) !== iconThemeFolder(before)) void reloadLinuxLaunchers();
    });
  }
  await dropRemovedIconTheme();
  const theme = iconThemeFolder(useAppearanceStore.getState());
  try {
    const { data } = await api.get<LinuxLauncher[]>("/linux-apps/launchers", {
      params: theme === null ? { languages: languages() } : { languages: languages(), theme },
    });
    syncLinuxLaunchers(Array.isArray(data) ? data : []);
  } catch {
    // No Linux apps on this machine, or not reachable now: Start keeps what it had.
  }
}

/** A file in one of Files' roots, for a Linux app to open. */
export type LinuxFile = { root: string; path: string };

/**
 * Start a launcher's program in this tab's session, or one of its desktop
 * actions (`actionId`), which starts the same way. With `file` the program
 * opens it (Open with); the backend refuses a path outside the user's home.
 */
export async function launchLinuxApp(appId: string, actionId?: string, file?: LinuxFile): Promise<void> {
  const id = appId.slice(LINUX_APP_PREFIX.length);
  const name = linuxAppName(appId);
  const path =
    actionId === undefined
      ? `/linux-apps/launchers/${encodeURIComponent(id)}/launch`
      : `/linux-apps/launchers/${encodeURIComponent(id)}/actions/${encodeURIComponent(actionId)}/launch`;
  const launch = startLaunch(appId);
  try {
    await api.post(path, {
      session: desktopSessionId(),
      launch,
      ...(file ? { path: file.path, root: file.root } : {}),
    });
  } catch (err) {
    dropLaunch(launch);
    notify({ title: `${name} did not start`, body: refusal(err), level: "error" });
  }
}

type ServerError = { response?: { status?: number; data?: { message?: unknown } } };

function refusal(err: unknown): string {
  const message = (err as ServerError).response?.data?.message;
  return typeof message === "string" ? message : "No reply from the server. Try again.";
}

/** End a Linux app that may not answer any more. Its windows close when the host says they are gone. */
export async function forceQuitLinuxApp(pid: number, name: string): Promise<void> {
  try {
    await api.post(`/system/processes/${pid}/kill`, { signal: "SIGKILL" });
  } catch (err) {
    if ((err as ServerError).response?.status === 404) return;
    notify({ title: `${name} did not quit`, body: refusal(err), level: "error" });
  }
}
