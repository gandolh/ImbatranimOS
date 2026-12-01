import type { CommandSource, SystemNotifyInput } from "@imbatranim/ui";

export const LONG_COMMAND_MS = 10_000;

const STORAGE_KEY = "imbatranim:terminal:notify-long-commands";

export function loadNotifyLong(): boolean {
  try {
    return localStorage.getItem(STORAGE_KEY) !== "off";
  } catch {
    return true;
  }
}

export function saveNotifyLong(on: boolean): void {
  try {
    if (on) localStorage.removeItem(STORAGE_KEY);
    else localStorage.setItem(STORAGE_KEY, "off");
  } catch {
    /* private mode: the switch lasts this page's life */
  }
}

export function formatDuration(ms: number): string {
  const s = Math.max(0, Math.round(ms / 1000));
  if (s < 60) return `${s} s`;
  const m = Math.floor(s / 60);
  if (m < 60) return s % 60 === 0 ? `${m} min` : `${m} min ${s % 60} s`;
  const h = Math.floor(m / 60);
  return m % 60 === 0 ? `${h} h` : `${h} h ${m % 60} min`;
}

export type FinishedCommand = {
  startedAt: number;
  endedAt: number;
  exit: number | null;
  title: string;
  focused: boolean;
  enabled: boolean;
  windowId: string | null;
};

export function finishedToast(c: FinishedCommand): SystemNotifyInput | null {
  if (!c.enabled || c.focused || c.endedAt - c.startedAt < LONG_COMMAND_MS) return null;
  const failed = c.exit !== null && c.exit !== 0;
  return {
    title: failed ? `Command failed, exit ${c.exit}` : "Command finished",
    body: `${formatDuration(c.endedAt - c.startedAt)} in ${c.title}`,
    level: failed ? "warning" : "info",
    ...(c.windowId ? { actions: [{ label: "Show", payload: { showWindow: c.windowId } }] } : {}),
  };
}

const SWITCH_ID = "terminal:notify-long-commands";
const SWITCH_WORDS = "terminal notify notification toast long command finishes finished";

export const notifySwitchSource: CommandSource = {
  group: "Terminal",
  search(query) {
    const words = query.toLowerCase().split(/\s+/).filter(Boolean);
    if (words.length === 0 || !words.every((w) => SWITCH_WORDS.includes(w))) return Promise.resolve([]);
    const on = loadNotifyLong();
    return Promise.resolve([
      {
        id: SWITCH_ID,
        group: "Terminal",
        label: `Notify when a long command finishes: ${on ? "on" : "off"}`,
        subtitle: on ? "Turn it off" : "Turn it on",
      },
    ]);
  },
  activate(item) {
    if (item.id === SWITCH_ID) saveNotifyLong(!loadNotifyLong());
  },
};
