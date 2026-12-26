import type { Draft, DraftInput, DraftLoadOptions, DraftOf, SystemDrafts } from "../system";

/** How long after the last key a draft is written. */
const DELAY_MS = 2000;
/** The server's limit, 1 MiB in bytes. A text of more characters is over it for sure, and is not sent. */
const MAX_CHARS = 1024 * 1024;

type Waiting = { of: DraftOf; read: () => DraftInput | null; timer: ReturnType<typeof setTimeout> };

/** Writes an editor's drafts at the right moments. A draft that can't be written or read is nobody's error. */
export type DraftKeeper = {
  load(of: DraftOf, opts?: DraftLoadOptions): Promise<Draft | null>;
  /** The text changed: write what `read` answers, 2 s from now. Null writes nothing. */
  changed(of: DraftOf, read: () => DraftInput | null): void;
  /** The text is saved, or given up. */
  drop(of: DraftOf): void;
  /** Write now what waits: the page may be about to go. */
  flush(): void;
  /** Write nothing more. */
  stop(): void;
};

const keyOf = (of: DraftOf) => ("id" in of ? of.id : `${of.root}:${of.path}`);

export function createDraftKeeper(drafts: SystemDrafts | undefined): DraftKeeper {
  const waiting = new Map<string, Waiting>();

  const cancel = (key: string) => {
    const held = waiting.get(key);
    if (held) clearTimeout(held.timer);
    waiting.delete(key);
    return held;
  };
  const write = (key: string) => {
    const held = cancel(key);
    const draft = held?.read();
    if (!held || !draft || draft.text.length > MAX_CHARS) return;
    drafts?.save(held.of, draft).catch(() => undefined);
  };

  return {
    load: (of, opts) => (drafts ? drafts.load(of, opts).catch(() => null) : Promise.resolve(null)),
    changed(of, read) {
      const key = keyOf(of);
      cancel(key);
      waiting.set(key, { of, read, timer: setTimeout(() => write(key), DELAY_MS) });
    },
    drop(of) {
      cancel(keyOf(of));
      drafts?.drop(of).catch(() => undefined);
    },
    flush: () => [...waiting.keys()].forEach(write),
    stop: () => [...waiting.keys()].forEach(cancel),
  };
}

/** An id for a text that has no file yet. `crypto.randomUUID` is missing on a page without HTTPS. */
export function newDraftId(): string {
  return [...crypto.getRandomValues(new Uint8Array(16))].map((byte) => byte.toString(16).padStart(2, "0")).join("");
}
