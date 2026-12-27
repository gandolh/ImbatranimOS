import { create } from "zustand";
import { persist } from "zustand/middleware";
import { isPhoneWidth } from "../../lib/phone";

/** Visual severity of a notification — drives icon + accent stripe only. */
export type NotificationLevel = "info" | "success" | "warning" | "error";

/**
 * A toast button — intent-shaped data, never a closure, so it can
 * ride the persisted history and outlive the window that raised it.
 */
export type NotificationAction = {
  label: string;
  payload: unknown;
};

/** The raiser of a notification whose click is its own: a Linux app, by its bus id. */
export type NotificationSource = { kind: "linux"; id: number };

/** A recorded notification (lives in history until removed/cleared). */
export type NotificationItem = {
  id: string;
  title: string;
  body?: string;
  /** Raising app's id — used for the item icon and click-to-open. */
  appId?: string;
  level: NotificationLevel;
  /** epoch ms */
  timestamp: number;
  read: boolean;
  /**
   * Who raised it, when a click runs something other than "open `appId`"
   * (see components/notifications/activation.ts). Plain data, so it persists.
   */
  source?: NotificationSource;
  /** Rendered on the live toast only; harmless (and inert) in history. */
  actions?: readonly NotificationAction[];
  /** The server's number for it, so that a page that reloads doesn't take it twice. */
  delivery?: number;
};

/** Shape callers pass to `notify(...)`. */
export type NotifyInput = {
  title: string;
  body?: string;
  appId?: string;
  source?: NotificationSource;
  level?: NotificationLevel;
  actions?: readonly NotificationAction[];
};

const MAX_HISTORY = 100;

type NotificationStore = {
  /** Full history, newest first. Persisted. */
  notifications: NotificationItem[];
  /** Ids currently shown as live toasts. In-memory only (never persisted). */
  toasts: string[];
  /** Do Not Disturb: still records history, but shows no toast. Persisted. */
  dnd: boolean;

  /** Raise a notification. Records history + (unless DnD) shows a toast. */
  notify: (input: NotifyInput, delivery?: number) => string;
  /**
   * Record one that was sent at `timestamp`, while no tab was there: unread, in its place by time, with no toast. Null
   * when the history has its `delivery` already.
   */
  addKept: (input: NotifyInput, timestamp: number, delivery: number) => string | null;
  /** Remove a toast from the live stack (stays in history). */
  dismissToast: (id: string) => void;
  markRead: (id: string) => void;
  markAllRead: () => void;
  /** Remove a single item from history (and any live toast). */
  remove: (id: string) => void;
  /** Empty the whole history and clear live toasts. */
  clearAll: () => void;
  setDnd: (dnd: boolean) => void;
};

const newId = (): string =>
  typeof crypto !== "undefined" && "randomUUID" in crypto
    ? crypto.randomUUID()
    : `n-${Date.now()}-${Math.floor(Math.random() * 1e9)}`;

const newItem = (input: NotifyInput, timestamp: number, delivery: number | undefined): NotificationItem => ({
  id: newId(),
  title: input.title,
  body: input.body,
  appId: input.appId,
  level: input.level ?? "info",
  timestamp,
  read: false,
  ...(input.actions?.length ? { actions: input.actions } : {}),
  ...(input.source ? { source: input.source } : {}),
  ...(delivery === undefined ? {} : { delivery }),
});

/** One toast at a time on a phone (2026-12-11): the rest go straight to the notification panel, as Do Not Disturb's do. */
const hasRoomForToast = (toasts: string[]): boolean => toasts.length === 0 || !isPhoneWidth(window.innerWidth);

export const useNotificationStore = create<NotificationStore>()(
  persist(
    (set, get) => ({
      notifications: [],
      toasts: [],
      dnd: false,

      notify: (input, delivery) => {
        const item = newItem(input, Date.now(), delivery);
        set((state) => ({
          notifications: [item, ...state.notifications].slice(0, MAX_HISTORY),
          toasts: state.dnd || !hasRoomForToast(state.toasts) ? state.toasts : [item.id, ...state.toasts],
        }));
        return item.id;
      },

      addKept: (input, timestamp, delivery) => {
        const { notifications } = get();
        if (notifications.some((n) => n.delivery === delivery)) return null;
        const item = newItem(input, timestamp, delivery);
        const older = notifications.findIndex((n) => n.timestamp <= timestamp);
        const at = older === -1 ? notifications.length : older;
        set({ notifications: notifications.toSpliced(at, 0, item).slice(0, MAX_HISTORY) });
        return item.id;
      },

      dismissToast: (id) => set((state) => ({ toasts: state.toasts.filter((t) => t !== id) })),

      markRead: (id) =>
        set((state) => ({
          notifications: state.notifications.map((n) => (n.id === id ? { ...n, read: true } : n)),
        })),

      markAllRead: () =>
        set((state) => ({
          notifications: state.notifications.map((n) => (n.read ? n : { ...n, read: true })),
        })),

      remove: (id) =>
        set((state) => ({
          notifications: state.notifications.filter((n) => n.id !== id),
          toasts: state.toasts.filter((t) => t !== id),
        })),

      clearAll: () => set({ notifications: [], toasts: [] }),

      setDnd: (dnd) => set({ dnd }),
    }),
    {
      name: "imbatranimos:notifications",
      partialize: (state) => ({ notifications: state.notifications, dnd: state.dnd }),
    },
  ),
);

/**
 * Imperative entry point add-ons import from `@imbatranim/core`. Mirrors
 * `openApp` — callable from any code (React or not). Returns the new id.
 */
export function notify(input: NotifyInput): string {
  return useNotificationStore.getState().notify(input);
}
