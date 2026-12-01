import { APP_REGISTRY } from "../registry/registry";
import { NON_DISABLEABLE } from "../registry/enabledApps";
import { useAddonStore } from "../store/addonStore";
import { useStartupStore } from "../store/startupStore";
import { useWindowStore } from "../store/windowStore";
import { openApp } from "../intents/openApp";

const RAN_KEY = "imbatranimos:startup-ran";

function sessionFlag(): Pick<Storage, "getItem" | "setItem" | "removeItem"> | null {
  try {
    return window.sessionStorage;
  } catch {
    return null;
  }
}

export function startupHasRun(): boolean {
  try {
    return sessionFlag()?.getItem(RAN_KEY) === "1";
  } catch {
    return false;
  }
}

export function markStartupRan(): void {
  try {
    sessionFlag()?.setItem(RAN_KEY, "1");
  } catch {
    // Private mode or quota. Worst case the set opens again on the next reload,
    // which is a mild annoyance — not a reason to skip the feature.
  }
}

/** Test seam: forget that this tab has booted. */
export function resetStartupForTest(): void {
  try {
    sessionFlag()?.removeItem(RAN_KEY);
  } catch {
    /* nothing to do */
  }
}

/**
 * Which of the configured apps would actually open right now.
 *
 * Skips ids the registry no longer has (an app removed from the tree must not
 * leave a permanently broken boot) and apps the user has disabled —
 * a disabled app in the startup list is *skipped*, never resurrected. Settings
 * shows the same computation, so what the list says is what boot does.
 */
export function startupCandidates(ids: string[] = useStartupStore.getState().apps): string[] {
  const disabled = useAddonStore.getState();
  return ids.filter((id) => {
    if (!APP_REGISTRY.some((app) => app.id === id)) return false;
    return !disabled.isDisabled(id) || NON_DISABLEABLE.has(id);
  });
}

function waitsForRegistry(ids: string[] = useStartupStore.getState().apps): boolean {
  const disabled = useAddonStore.getState();
  return ids.some(
    (id) => !APP_REGISTRY.some((app) => app.id === id) && (!disabled.isDisabled(id) || NON_DISABLEABLE.has(id)),
  );
}

function openStartupSet(): string[] {
  const opened: string[] = [];
  for (const id of startupCandidates()) {
    try {
      const win = openApp(id);
      if (win !== "") opened.push(id);
    } catch {
      // A registry entry whose lazy import fails, say. Skip it and keep going.
    }
  }
  return opened;
}

/**
 * Open the startup set, or do nothing if this tab has already booted or has a
 * restored arrangement.
 *
 * `registryReady` is the tab's first Marketplace listing (`loadMarketplace()`
 * from App's boot). When the list names an app that is not registered yet,
 * the whole set waits for that listing to settle, success or failure, and
 * then opens in the list's order, so "the last one ends up in front" holds
 * for Marketplace apps too. The decision to run is made before
 * the wait: a restored layout or a tab that already ran opens nothing, ever.
 * When every listed app is registered, or there is nothing to wait for, the
 * set opens synchronously, in this call, as it did before.
 *
 * Resolves the ids it opened, which is what the tests assert on. Each open is
 * wrapped: one app that throws must not take the rest of the list — or the
 * desktop — with it.
 */
export function runStartupApps(registryReady?: Promise<unknown>): Promise<string[]> {
  if (startupHasRun()) return Promise.resolve([]);
  markStartupRan();

  if (useWindowStore.getState().windows.length > 0) return Promise.resolve([]);

  if (registryReady && waitsForRegistry()) {
    const open = () => openStartupSet();
    return registryReady.then(open, open);
  }
  return Promise.resolve(openStartupSet());
}
