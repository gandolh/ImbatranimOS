import type { CommandSource } from "@imbatranim/ui";

const STORAGE_KEY = "imbatranim:terminal:screen-reader";

/** Off until somebody turns it on: xterm then keeps every visible line a second time, as text. */
export function loadScreenReader(): boolean {
  try {
    return localStorage.getItem(STORAGE_KEY) === "on";
  } catch {
    return false;
  }
}

const listeners = new Set<() => void>();

/** Calls `changed` when the switch turns, here or in another tab; returns the way to stop. */
export function onScreenReaderChange(changed: () => void): () => void {
  listeners.add(changed);
  window.addEventListener("storage", changed);
  return () => {
    listeners.delete(changed);
    window.removeEventListener("storage", changed);
  };
}

function saveScreenReader(on: boolean): void {
  try {
    if (on) localStorage.setItem(STORAGE_KEY, "on");
    else localStorage.removeItem(STORAGE_KEY);
  } catch {
    /* private mode: the switch stays off */
  }
  // The browser's `storage` event reaches the other tabs only.
  for (const changed of listeners) changed();
}

const SWITCH_ID = "terminal:screen-reader";
const SWITCH_WORDS = "terminal screen reader support accessibility voice";

export const screenReaderSwitchSource: CommandSource = {
  group: "Terminal",
  search(query) {
    const words = query.toLowerCase().split(/\s+/).filter(Boolean);
    if (words.length === 0 || !words.every((w) => SWITCH_WORDS.includes(w))) return Promise.resolve([]);
    const on = loadScreenReader();
    return Promise.resolve([
      {
        id: SWITCH_ID,
        group: "Terminal",
        label: `Screen reader support in the Terminal: ${on ? "on" : "off"}`,
        subtitle: on ? "Turn it off" : "Turn it on",
      },
    ]);
  },
  activate(item) {
    if (item.id === SWITCH_ID) saveScreenReader(!loadScreenReader());
  },
};
