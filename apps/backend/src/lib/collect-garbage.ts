import { setFlagsFromString } from "v8";
import { runInNewContext } from "vm";

/**
 * One full garbage collection, now, on the event loop. For the moment something large was let go: an idle server
 * allocates too little for V8 to run one by itself, so the memory would stay taken for hours.
 *
 * V8 gives `gc` only to a context made while `--expose-gc` is on. So the flag is on just long enough to make one, the
 * process starts with no flag for it, and nothing else in the backend finds a `gc`. Where V8 gives none, nothing
 * happens and the memory comes back whenever V8 collects.
 */
export function collectGarbage(): void {
  try {
    setFlagsFromString("--expose-gc");
    const gc = runInNewContext("gc") as () => void;
    gc();
  } catch {
    // No `gc` here: V8 collects when it wants to.
  } finally {
    setFlagsFromString("--no-expose-gc");
  }
}
