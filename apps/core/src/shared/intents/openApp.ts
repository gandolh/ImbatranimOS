import { useWindowStore } from "../store/windowStore";
import { recordRecentFile } from "../../lib/recentFiles";
import { useIntentStore } from "../store/intentStore";
import { APP_REGISTRY } from "../registry/registry";
import { NON_DISABLEABLE } from "../registry/enabledApps";
import { useAddonStore } from "../store/addonStore";
import { isLinuxLauncher, launchLinuxApp } from "../../modules/linux-windows/launchers";
import { focusIntoWindowSoon } from "../components/window/focusIntoWindow";
import { ACTS_AS_USER } from "../../system/appInstance";
import { grantFile } from "../../system/fileGrants";
import type { SystemHttp } from "@imbatranim/ui";

/**
 * The app that asked for an open: through its copy's `system.intents` (with
 * that copy's client), or through a notification action it wrote, which
 * outlives the copy and carries no client.
 */
export type OpenRequester = { appId: string; http?: SystemHttp };

/**
 * Opens an app window with optional payload.
 * If the target is single-instance and already open, focuses the existing window
 * and re-delivers the payload. Otherwise creates a new window.
 *
 * Either way the window ends up with the keyboard. A raised window gets it
 * here, a frame later (whatever menu or palette started this hands focus back
 * to its trigger as it closes); a new one takes it from its own mount, once
 * its content is there (`focusIntoNewWindowSoon`), so it gets it exactly once.
 * Doing it here and not per launcher means no launcher can forget it: the
 * palette, the Notification panel and Start's recent files each did.
 * @param appId - The app ID from APP_REGISTRY
 * @param payload - Optional payload to deliver to the app (app-specific shape)
 * @param by - The app's copy when an app asked for the open; absent, the OS
 *   (a launcher, Files, Start) makes it, as the user
 * @returns The window ID of the opened/focused window, or '' when the app is
 *   disabled or no longer in the registry (the protocol's "refused")
 */
export function openApp(appId: string, payload?: unknown, by?: OpenRequester): string {
  if (useAddonStore.getState().isDisabled(appId) && !NON_DISABLEABLE.has(appId)) {
    return "";
  }

  const appConfig = APP_REGISTRY.find((app) => app.id === appId);
  if (!appConfig) {
    // eslint-disable-next-line no-console -- no client logger yet (2026-11-11)
    console.warn(`openApp: app "${appId}" is not in the registry`);
    return "";
  }

  if (isLinuxLauncher(appId)) {
    const p = payload as { openPath?: unknown; root?: unknown } | null | undefined;
    const file =
      typeof p?.openPath === "string" && typeof p.root === "string" ? { root: p.root, path: p.openPath } : undefined;
    void launchLinuxApp(appId, undefined, file);
    return "";
  }

  const files = filesIn(payload);
  const file = files.opened;
  if (file && (!by || (by.http && by.appId === appId))) {
    recordRecentFile(file.root, file.path, appId, by?.http);
  }

  const give = (windowId: string) => {
    if (ACTS_AS_USER.has(appId) || (by && !by.http)) return;
    for (const given of files.all) {
      void grantFile({ appId, instanceId: windowId }, given, {
        client: by?.http,
        withFolder: !by && appConfig.readsOpenedFolder === true,
        withAssets: !by && appConfig.attachesUnderAssets === true,
      });
    }
  };

  const windowStore = useWindowStore.getState();
  const intentStore = useIntentStore.getState();

  const named = shownWindow(payload);
  const back = named ? windowStore.windows.find((w) => w.id === named && w.appId === appId) : undefined;
  if (back) {
    windowStore.focusWindow(back.id);
    if (!back.isVisible) windowStore.showWindow(back.id);
    focusIntoWindowSoon(back.id);
    return back.id;
  }

  if (!appConfig.multiInstance) {
    const existingWindow = windowStore.windows.find((w) => w.appId === appId);
    if (existingWindow) {
      windowStore.focusWindow(existingWindow.id);
      if (!existingWindow.isVisible) windowStore.showWindow(existingWindow.id);
      give(existingWindow.id);
      if (payload !== undefined) {
        intentStore.setIntent(existingWindow.id, payload);
      }
      focusIntoWindowSoon(existingWindow.id);
      return existingWindow.id;
    }
  }

  const windowId = windowStore.openWindow(appId, appConfig.name, appConfig.defaultSize, appConfig.minSize, undefined, {
    fill: appConfig.fillsDesktop,
  });

  give(windowId);
  if (payload !== undefined) {
    intentStore.setIntent(windowId, payload);
  }

  return windowId;
}

function shownWindow(payload: unknown): string | null {
  if (typeof payload !== "object" || payload === null) return null;
  const id = (payload as { showWindow?: unknown }).showWindow;
  return typeof id === "string" && id !== "" ? id : null;
}

type GivenFile = { root: string; path: string };

function filesIn(payload: unknown): { opened: GivenFile | null; all: GivenFile[] } {
  if (typeof payload !== "object" || payload === null) return { opened: null, all: [] };
  const p = payload as Record<string, unknown>;
  const pair = (root: string, path: string): GivenFile | null =>
    typeof p[root] === "string" && typeof p[path] === "string" ? { root: p[root], path: p[path] } : null;
  const opened = pair("root", "openPath");
  const all = [opened, pair("leftRoot", "leftPath"), pair("rightRoot", "rightPath")].filter(
    (f): f is GivenFile => f !== null,
  );
  return { opened, all };
}
