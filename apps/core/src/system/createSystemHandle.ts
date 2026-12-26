import {
  PROTOCOL_VERSION,
  type FileChoice,
  type ShortcutBinding,
  type ShortcutDoc,
  type SystemAppearanceState,
  type SystemEvent,
  type SystemEventMap,
  type SystemHandle,
  type SystemHttp,
  type SystemNotifyInput,
  type SystemSoundState,
  type SystemWindow,
} from "@imbatranim/ui";
import { api } from "../lib/axios";
import { fetchFileBytes, fetchFileBytesWithVersion, uploadFileBytes, downloadUrl } from "../lib/fileBytes";
import { recordRecentFile, removeRecentFile } from "../lib/recentFiles";
import { createSystemData } from "../lib/appData";
import { createSystemDrafts } from "../lib/drafts";
import { claimScheduleOccurrence, type ScheduleDomain } from "../lib/scheduleClaim";
import { notify } from "../shared/store/notificationStore";
import { accentColours, useAppearanceStore } from "../shared/store/appearanceStore";
import { useSoundStore } from "../shared/store/soundStore";
import { useIntentStore } from "../shared/store/intentStore";
import { isTopWindow, useWindowStore, WINDOW_STATE_MAX } from "../shared/store/windowStore";
import { openApp } from "../shared/intents/openApp";
import { APP_REGISTRY } from "../manifest";
import { focusIntoWindowSoon } from "../shared/components/window/focusIntoWindow";
import { isShellSuspended } from "../modules/auth/store/authStore";
import { useShortcutStore } from "../shared/hooks/shortcutRegistry";
import { eventMatchesBinding, parseBinding } from "../shared/hooks/useGlobalHotkeys";
import { isTextEntry } from "@imbatranim/ui";
import {
  allOpenerCandidates,
  associationKey,
  candidatesFor,
  openerName,
  resolveOpener,
  useAssociationStore,
} from "../shared/registry/associations";
import { fileIconUrl } from "../modules/linux-windows/themeIcon";
import { requestPick } from "./filePortal";
import { ACTS_AS_USER, createAppInstance, type AppInstance } from "./appInstance";
import { grantFile, type GrantExpect } from "./fileGrants";

function bindHotkeys(bindings: ShortcutBinding[]): () => void {
  function onKeyDown(e: KeyboardEvent) {
    if (isShellSuspended()) return;
    for (const binding of bindings) {
      const parsed = parseBinding(binding.keys);
      if (!eventMatchesBinding(e, parsed)) continue;
      const bare = !parsed.mod && !parsed.ctrl && !parsed.alt;
      if (bare && isTextEntry(e.target)) continue;
      e.preventDefault();
      binding.handler();
      return;
    }
  }
  window.addEventListener("keydown", onKeyDown);
  return () => window.removeEventListener("keydown", onKeyDown);
}

function windowlessWindow(appId: string): SystemWindow {
  const warn = (op: string) => {
    if (import.meta.env.DEV) {
      // eslint-disable-next-line no-console -- no client logger yet (2026-11-11)
      console.warn(`[system] ${appId}: window.${op}() ignored — this mount has no window`);
    }
  };
  return {
    setTitle: () => warn("setTitle"),
    requestClose: () => warn("requestClose"),
    focus: () => warn("focus"),
    hide: () => warn("hide"),
    show: () => warn("show"),
    isFocused: () => false,
    isVisible: () => false,
    onCloseRequest: () => {
      warn("onCloseRequest");
      return () => undefined;
    },
    saveState: () => warn("saveState"),
    savedState: () => null,
    setProgress: () => warn("setProgress"),
    requestAttention: () => warn("requestAttention"),
    setUnsaved: () => warn("setUnsaved"),
  };
}

function windowFor(windowId: string): SystemWindow {
  const store = () => useWindowStore.getState();
  return {
    setTitle: (title) => store().updateTitle(windowId, title),
    requestClose: () => store().closeWindow(windowId),
    focus: () => {
      store().focusWindow(windowId);
      focusIntoWindowSoon(windowId);
    },
    hide: () => store().hideWindow(windowId),
    show: () => store().showWindow(windowId),
    isFocused: () => isTopWindow(windowId),
    isVisible: () => store().windows.find((w) => w.id === windowId)?.isVisible ?? false,
    onCloseRequest: (guard) => {
      store().registerCloseGuard(windowId, guard);
      return () => store().unregisterCloseGuard(windowId);
    },
    saveState: (value) => {
      if (store().setWindowState(windowId, value)) return;
      if (import.meta.env.DEV) {
        // eslint-disable-next-line no-console -- no client logger yet (2026-11-22)
        console.warn(`[system] window.saveState() refused: over ${WINDOW_STATE_MAX} characters`);
      }
    },
    savedState: () => store().windows.find((w) => w.id === windowId)?.savedState ?? null,
    setProgress: (progress) =>
      store().setWindowProgress(
        windowId,
        progress.state === "none"
          ? null
          : { state: progress.state, ...(progress.value === undefined ? {} : { value: progress.value }) },
      ),
    requestAttention: () => store().requestAttention(windowId),
    setUnsaved: (value) => store().setWindowUnsaved(windowId, value),
  };
}

function appearanceSnapshot(): SystemAppearanceState {
  const state = useAppearanceStore.getState();
  return { theme: state.mode, accent: accentColours(state).strong };
}

function soundSnapshot(): SystemSoundState {
  const { volume, muted } = useSoundStore.getState();
  return { volume, muted };
}

const instances = new WeakMap<SystemHandle, AppInstance>();

/**
 * The running copy behind a handle, or undefined for one whose calls are the
 * user's ({@link ACTS_AS_USER}). A windowless mount closes it when it
 * unmounts; a window's copy closes by itself when its window leaves the store.
 */
export function appInstanceOf(system: SystemHandle): AppInstance | undefined {
  return instances.get(system);
}

function closeWithWindow(instance: AppInstance, windowId: string): void {
  const isOpen = () => useWindowStore.getState().windows.some((w) => w.id === windowId);
  let seen = isOpen();
  const unsubscribe = useWindowStore.subscribe(() => {
    if (isOpen()) {
      seen = true;
      return;
    }
    if (!seen) return;
    unsubscribe();
    instance.close();
  });
}

export function createSystemHandle(appId: string, windowId: string | null): SystemHandle {
  const win = windowId === null ? windowlessWindow(appId) : windowFor(windowId);
  const instance = ACTS_AS_USER.has(appId) ? null : createAppInstance(appId, windowId);
  if (instance && windowId !== null) closeWithWindow(instance, windowId);
  const http: SystemHttp = instance ? instance.http : (api as unknown as SystemHttp);

  const config = APP_REGISTRY.find((a) => a.id === appId);
  const readsFolder = config?.readsOpenedFolder === true;
  const attaches = config?.attachesUnderAssets === true;
  const given =
    (expect: GrantExpect) =>
    async (choice: FileChoice | null): Promise<FileChoice | null> => {
      if (choice && instance) {
        await grantFile({ appId, instanceId: instance.instanceId }, choice, {
          expect,
          withFolder: expect === "file" && readsFolder,
          withAssets: expect === "file" && attaches,
        });
      }
      return choice;
    };

  const on = <E extends SystemEvent>(event: E, cb: (payload: SystemEventMap[E]) => void): (() => void) => {
    switch (event) {
      case "appearance-changed":
        return useAppearanceStore.subscribe(() => {
          (cb as (p: SystemAppearanceState) => void)(appearanceSnapshot());
        });
      case "sound-changed":
        return useSoundStore.subscribe((next, prev) => {
          if (next.volume === prev.volume && next.muted === prev.muted) return;
          (cb as (p: SystemSoundState) => void)(soundSnapshot());
        });
      case "visibility": {
        let last = win.isVisible();
        return useWindowStore.subscribe(() => {
          const next = win.isVisible();
          if (next === last) return;
          last = next;
          (cb as (p: boolean) => void)(next);
        });
      }
      case "focus":
      case "blur": {
        let last = win.isFocused();
        return useWindowStore.subscribe(() => {
          const next = win.isFocused();
          if (next === last) return;
          last = next;
          if (next === (event === "focus")) (cb as (p: void) => void)(undefined);
        });
      }
      default:
        return () => undefined;
    }
  };

  const handle: SystemHandle = {
    protocolVersion: PROTOCOL_VERSION,
    appId,
    windowId,

    fs: {
      read: (root, path) => fetchFileBytes(root, path, http),
      readWithVersion: (root, path) => fetchFileBytesWithVersion(root, path, http),
      upload: (root, path, bytes, name, opts) => uploadFileBytes(root, path, bytes, name, opts, http),
      downloadUrl: (root, path) => downloadUrl(root, path),
      pickOpen: (opts = {}) =>
        requestPick({
          mode: "open",
          title: opts.title ?? "Open file",
          extensions: opts.extensions,
          startIn: opts.startIn,
        }).then(given("file")),
      pickSave: (opts = {}) =>
        requestPick({
          mode: "save",
          title: opts.title ?? "Save as",
          extensions: opts.extensions,
          suggestedName: opts.suggestedName,
          startIn: opts.startIn,
        }).then(given("file")),
      pickDirectory: (opts = {}) =>
        requestPick({
          mode: "directory",
          title: opts.title ?? "Choose a folder",
          startIn: opts.startIn,
        }).then(given("folder")),
      recordRecent: (root, path) => recordRecentFile(root, path, appId, http),
      removeRecent: (root, path) => removeRecentFile(root, path, http),
      reopenRecent: (root, path) =>
        instance
          ? grantFile(
              { appId, instanceId: instance.instanceId },
              { root, path },
              {
                client: instance.http,
              },
            )
          : Promise.resolve(),
    },

    data: createSystemData(http),

    drafts: createSystemDrafts(http, windowId),

    http,

    window: win,

    intents: {
      openApp: (target, payload) => openApp(target, payload, instance ? { appId, http: instance.http } : undefined),
      consume: <T>() =>
        windowId === null ? undefined : (useIntentStore.getState().consumeIntent(windowId) as T | undefined),
      onIntent: (cb) => {
        if (windowId === null) return () => undefined;
        const store = useIntentStore;
        const pending = store.getState().consumeIntent(windowId);
        if (pending !== undefined) cb(pending);
        return store.subscribe((state) => {
          const next = state.intents.get(windowId);
          if (next === undefined) return;
          store.getState().consumeIntent(windowId);
          cb(next);
        });
      },
      associations: {
        resolveOpener: (name) => resolveOpener(name),
        candidatesFor: (name) => candidatesFor(name),
        allCandidates: () => allOpenerCandidates(),
        keyFor: (name) => associationKey(name),
        openerName: (id) => openerName(id),
        setDefault: (key, id) => useAssociationStore.getState().setDefault(key, id),
      },
    },

    shortcuts: {
      register: (bindings: ShortcutBinding[]) => {
        useShortcutStore.getState().register(bindings.map(({ handler: _h, ...doc }) => doc));
        const unbind = bindHotkeys(bindings);
        return () => {
          unbind();
          useShortcutStore.getState().unregister(bindings.map((b) => b.id));
        };
      },
      document: (docs: ShortcutDoc[]) => {
        useShortcutStore.getState().register(docs);
        return () => useShortcutStore.getState().unregister(docs.map((d) => d.id));
      },
    },

    appearance: { get: appearanceSnapshot, fileIconUrl },

    sound: { get: soundSnapshot },

    schedule: {
      claim: (domain: ScheduleDomain, itemId, occurrenceMs) =>
        claimScheduleOccurrence(domain, itemId, occurrenceMs, http),
    },

    server: {
      request: () => Promise.reject(new Error(`${appId} has no server: it is not a marketplace app.`)),
    },

    notify: (input: SystemNotifyInput) => notify({ ...input, appId }),

    on,
  };
  if (instance) instances.set(handle, instance);
  return handle;
}
