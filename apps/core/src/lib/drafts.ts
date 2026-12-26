import type { Draft, DraftOf, SystemDrafts, SystemHttp } from "@imbatranim/ui";
import { useWindowStore } from "../shared/store/windowStore";

const ROUTE = "/system/drafts";
const LOCK = "imbatranim-window:";
/** Log off waits for a drop, but not for a server that doesn't answer. */
const DROP_TIMEOUT_MS = 3000;

const keyOf = (of: DraftOf) => ("id" in of ? of.id : `${of.root}:${of.path}`);
const bare = (of: DraftOf) => ("id" in of ? { id: of.id } : { root: of.root, path: of.path });

const dropping = new Set<Promise<unknown>>();

/** Settles when every draft that a closed window gave up is gone from the server; null when none is on its way. */
export function draftsDropped(): Promise<unknown> | null {
  return dropping.size > 0 ? Promise.all(dropping) : null;
}

/**
 * Holds a lock of the browser's while the window is open, so that another tab can tell its text from one that a tab
 * left behind: the browser frees the lock when the tab ends, however it ends. There are no locks on a page without
 * HTTPS, and then a window is known to its own tab only.
 */
function holdWindow(windowId: string): () => void {
  let release = () => {};
  const open = new Promise<void>((resolve) => (release = resolve));
  // `locks` is missing where the page isn't secure, whatever its type says.
  const locks = navigator.locks as LockManager | undefined;
  void locks?.request(LOCK + windowId, () => open).catch(() => undefined);
  return release;
}

async function openWindows(): Promise<string[]> {
  const here = useWindowStore.getState().windows.map((w) => w.id);
  const locks = navigator.locks as LockManager | undefined;
  const held = (await locks?.query().catch(() => null))?.held ?? [];
  const elsewhere = held.flatMap(({ name }) => (name?.startsWith(LOCK) ? [name.slice(LOCK.length)] : []));
  return [...new Set([...here, ...elsewhere])];
}

/**
 * `system.drafts` over a copy's own client. Calls for one draft go out in turn, so a save that is under way never
 * lands after a drop.
 *
 * A window that closes while it is marked unsaved was answered "Don't save", and its drafts go with it. One that
 * closes without the mark has nothing to give up, or its app broke: then its text stays to be found again.
 */
export function createSystemDrafts(http: SystemHttp, windowId: string | null): SystemDrafts {
  const turns = new Map<string, Promise<unknown>>();
  const mine = new Map<string, DraftOf>();
  let release: (() => void) | null = null;

  const inTurn = <T>(of: DraftOf, call: () => Promise<T>): Promise<T> => {
    const run = (turns.get(keyOf(of)) ?? Promise.resolve()).then(call, call);
    turns.set(keyOf(of), run);
    return run;
  };

  const drop = (of: DraftOf) => {
    mine.delete(keyOf(of));
    return inTurn(of, async () => {
      await http.delete(ROUTE, { params: bare(of), timeout: DROP_TIMEOUT_MS });
    });
  };

  if (windowId !== null) {
    const unsubscribe = useWindowStore.subscribe(({ windows }, prev) => {
      const was = prev.windows.find((w) => w.id === windowId);
      if (!was || windows.some((w) => w.id === windowId)) return;
      unsubscribe();
      release?.();
      if (!was.unsaved) return;
      for (const of of mine.values()) {
        const gone = drop(of).catch(() => undefined);
        dropping.add(gone);
        void gone.finally(() => dropping.delete(gone));
      }
    });
  }

  const opened = (of: DraftOf) => {
    mine.set(keyOf(of), of);
    if (windowId !== null) release ??= holdWindow(windowId);
  };

  return {
    save(of, draft) {
      opened(of);
      return inTurn(of, async () => {
        await http.put(ROUTE, { ...bare(of), ...draft });
      });
    },
    load(of, opts) {
      return inTurn(of, async () => {
        const open = opts?.left === true ? { open: await openWindows() } : {};
        const { draft } = (await http.post<{ draft: Draft | null }>(`${ROUTE}/load`, { ...bare(of), ...open })).data;
        if (draft) opened(of);
        return draft;
      });
    },
    drop,
  };
}
