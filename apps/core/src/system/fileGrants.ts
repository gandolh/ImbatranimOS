import type { SystemHttp } from "@imbatranim/ui";
import { api } from "../lib/axios";

/** The running copy a file is given to: its app, and its window's id (or a windowless copy's). */
export type GrantTarget = { appId: string; instanceId: string };

/** What the OS's dialogs say they give: a file (which may not exist yet, a Save as) or a folder. */
export type GrantExpect = "file" | "folder";

export type GrantOptions = {
  /** What the dialog said it gave; absent, what is there decides. */
  expect?: GrantExpect;
  /**
   * The client the call goes out through: the shared one (the user, the OS
   * giving) by default, or an app's own copy's (the app handing on).
   */
  client?: SystemHttp;
  /**
   * Also give the file's folder to read: an open the OS makes for an app
   * that declares it reads the opened file's folder. The user's alone.
   */
  withFolder?: boolean;
  /**
   * Also let the copy add new files under an `assets/` folder beside the
   * file: an open the OS makes for an app that declares it attaches files
   * there. The user's alone.
   */
  withAssets?: boolean;
};

const pending = new Map<string, Set<Promise<void>>>();

/**
 * Give a running copy of an app a file or a folder: the OS's half of the
 * backend's grant table (`/api/files/grants`). An app sees the user's files
 * only as they are given to it, by an open the OS makes (Files, Start's
 * recent files, Open With) or by a pick in the OS's dialog.
 *
 * By default the call goes out as the user, through the shared client: the
 * OS gives it. With a `client`, an app's own copy's client, it is that app
 * handing on what it holds (an open the app made), which the backend allows
 * only for what the app holds, or a recent file of its own to a window of its
 * own.
 *
 * Never rejects. A grant that fails leaves the app refused with a 403 that
 * names the path, which it shows; the open itself goes ahead.
 */
export function grantFile(
  target: GrantTarget,
  given: { root: string; path: string },
  { expect, client = api as unknown as SystemHttp, withFolder = false, withAssets = false }: GrantOptions = {},
): Promise<void> {
  const body: Record<string, string | boolean> = {
    instanceId: target.instanceId,
    appId: target.appId,
    root: given.root,
    path: given.path,
  };
  if (expect !== undefined) body.expect = expect;
  if (withFolder) body.withFolder = true;
  if (withAssets) body.withAssets = true;
  const call = new Promise((resolve) => {
    resolve(client.post("/files/grants", body));
  });
  return settling(target, call, `${given.root}:${given.path}`);
}

/**
 * Give the window that came back after a reload, or in the next tab, the
 * folder its window had before, to read. `from` is the id it had then: the
 * server finds the folder by that and the app, so no path goes out from here.
 * It waits for what `from` is still being given itself, when the desktop puts
 * its windows back twice.
 */
export function grantFolderAgain(target: GrantTarget, from: string): void {
  const call = grantsSettled(from).then(() => api.post("/files/grants/again", { ...target, from }));
  void settling(target, call, "the folder it had before");
}

/** `call` as one of the copy's grants, which its own calls wait for. Never rejects. */
function settling(target: GrantTarget, call: Promise<unknown>, what: string): Promise<void> {
  const settled = call.then(
    () => undefined,
    (err: unknown) => {
      // eslint-disable-next-line no-console -- no client logger yet (2026-11-11)
      console.warn(`[system] ${target.appId} was not given ${what}`, err);
    },
  );
  let waiting = pending.get(target.instanceId);
  if (!waiting) {
    waiting = new Set();
    pending.set(target.instanceId, waiting);
  }
  waiting.add(settled);
  void settled.finally(() => {
    waiting.delete(settled);
    if (waiting.size === 0 && pending.get(target.instanceId) === waiting) {
      pending.delete(target.instanceId);
    }
  });
  return settled;
}

/**
 * Resolves once every grant made so far for this copy has settled. Its calls
 * wait on it, so an app that reads the file it was opened with as it mounts
 * finds the grant already made.
 */
export function grantsSettled(instanceId: string): Promise<void> {
  const waiting = pending.get(instanceId);
  if (!waiting || waiting.size === 0) return Promise.resolve();
  return Promise.all(waiting).then(() => undefined);
}
