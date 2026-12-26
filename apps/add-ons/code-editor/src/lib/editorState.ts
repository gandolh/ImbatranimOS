import { lineFrom, placeFrom } from "@imbatranim/ui";

/** A tab as the window keeps it: a file, or a new text by its draft's id. */
export type KeptTab = { root: string; path: string } | { id: string; name: string };

export type EditorState = {
  tabs: KeptTab[];
  front: number;
  line: number;
  /** Some tabs had no room. */
  more: boolean;
};

const DRAFT_ID = /^[0-9a-f]{32}$/;

const pack = (tab: KeptTab): [string, string] => ("id" in tab ? [tab.id, tab.name] : [tab.root, tab.path]);

/**
 * What a window keeps, from every tab down to the front one alone: whoever keeps it takes the first that fits. New
 * texts stay longer than files, since a window that is gone can't be asked for them again.
 */
export function editorStates(tabs: KeptTab[], front: number, line: number): object[] {
  const rank = (i: number) => (i === front ? 0 : "id" in tabs[i] ? 1 : 2);
  const byWorth = tabs.map((_, i) => i).sort((a, b) => rank(a) - rank(b) || a - b);
  const states: object[] = [];
  for (let count = tabs.length; count > 0; count--) {
    const some = byWorth.slice(0, count).sort((a, b) => a - b);
    const state = { tabs: some.map((i) => pack(tabs[i])), front: Math.max(0, some.indexOf(front)), line };
    states.push(count < tabs.length ? { ...state, more: true } : state);
  }
  return states.length > 0 ? states : [{}];
}

/** The state a window kept, checked; null for a window that is new. */
export function editorStateFrom(kept: Record<string, unknown> | null): EditorState | null {
  if (!kept) return null;
  const packed: unknown[] = Array.isArray(kept.tabs) ? kept.tabs : [];
  const tabs = packed.map(unpack);
  const front = typeof kept.front === "number" ? tabs[kept.front] : undefined;
  const known = tabs.filter((tab) => tab !== null);
  return {
    tabs: known,
    front: front ? known.indexOf(front) : Math.max(0, known.length - 1),
    line: front ? lineFrom(kept.line) : 1,
    more: kept.more === true,
  };
}

function unpack(value: unknown): KeptTab | null {
  if (!Array.isArray(value)) return null;
  const [where, what] = value as unknown[];
  if (typeof where === "string" && DRAFT_ID.test(where)) {
    return typeof what === "string" && what !== "" && !what.includes("/") ? { id: where, name: what } : null;
  }
  const place = placeFrom(where, what);
  return place && place.path !== "" ? place : null;
}
