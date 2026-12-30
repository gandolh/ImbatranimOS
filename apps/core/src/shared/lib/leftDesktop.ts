import { api } from "../../lib/axios";
import { APP_REGISTRY } from "../../manifest";
import { grantFolderAgain } from "../../system/fileGrants";
import { watchListings, windowsOfGoneApps, type MarketplaceListing } from "../registry/marketplace";
import { setFolderReaders, useWindowStore } from "../store/windowStore";
import type * as DesktopCopy from "./desktopCopy";
import { layoutText, PAGE_ID } from "./desktopLayout";
import { startupHasRun } from "./startup";

/** A new tab waits this long for the server's answer, then starts with an empty desktop. */
const ASK_TIMEOUT_MS = 5_000;

let asked: Promise<void> | undefined;
/** The desktop is up. Until then there is nothing of it to copy. */
let restored = false;
/** The layout as it was restored, which the server has already, but for new window ids: it has the ones from before. */
let base: string | null = null;
/** The windows that were told to close because their app is gone. After a Cancel the next list doesn't ask again. */
let toldToClose: ReadonlySet<string> = new Set();
let copy: typeof DesktopCopy | undefined;
let loading = false;

/**
 * Puts the desktop's windows back: at once, and asking nobody, in a tab that had a desktop before the page loaded.
 * A new tab asks the server for the desktop that was left last and goes on with it. Without one it stays empty.
 */
export function restoreDesktop(): Promise<void> {
  setFolderReaders((appId) => APP_REGISTRY.some((a) => a.id === appId && a.readsOpenedFolder === true));
  if (startupHasRun()) {
    show();
    return Promise.resolve();
  }
  asked ??= takeLeft()
    .catch(() => undefined)
    .then(show);
  return asked;
}

async function takeLeft(): Promise<void> {
  const { data } = await api.post<{ desktop: DesktopCopy.LeftDesktop | null }>(
    "/desktop-sessions/left",
    { tab: PAGE_ID },
    { timeout: ASK_TIMEOUT_MS },
  );
  if (data.desktop) (await import("./desktopCopy")).continueDesktop(data.desktop);
}

function show(): void {
  const { restoreLayout, reflowToViewport, persistLayout } = useWindowStore.getState();
  restoreLayout();
  for (const { id, appId, before } of useWindowStore.getState().windows) {
    if (before !== undefined) grantFolderAgain({ appId, instanceId: id }, before);
  }
  reflowToViewport();
  persistLayout();
  base = layoutText();
  restored = true;
  watchListings(closeGoneApps);
}

/**
 * An app that was uninstalled, in this tab or another, has no window here. One with unsaved work asks first, while its
 * app is still there. Runs when the windows are back and the apps are known, whichever comes last, and at every later
 * list.
 */
function closeGoneApps(listing: MarketplaceListing, known: ReadonlySet<string>): void {
  const { windows, closeWindow } = useWindowStore.getState();
  const before = toldToClose;
  toldToClose = new Set(windowsOfGoneApps(windows, listing, known));
  for (const id of toldToClose) if (!before.has(id)) closeWindow(id, { remember: false });
}

/**
 * Copies the desktop's windows to the server, for the next tab, when they aren't what it has. Call it once the layout
 * is kept in this tab. `leaving`: the page is going away. The code for it comes with the first window.
 */
export function copyDesktop(leaving = false): void {
  if (!restored) return;
  if (copy) {
    copy.write({ leaving });
    return;
  }
  if (loading || leaving || (base === null && layoutText() === null)) return;
  loading = true;
  void import("./desktopCopy").then(
    (loaded) => {
      copy = loaded;
      loaded.startCopying(base);
    },
    () => {
      loading = false;
    },
  );
}
