import { useNotificationStore, type NotifyInput } from "../../shared/store/notificationStore";
import { useWindowStore } from "../../shared/store/windowStore";
import { registerNotificationActivation } from "../../shared/components/notifications/activation";
import { LINUX_APP_PREFIX } from "./kind";

/**
 * A Linux app's notifications, arriving over the session's bus
 * (org.freedesktop.Notifications, answered by the backend), shown as
 * ordinary OS notifications. Closing one in the OS (removing it from the
 * notification centre) tells the app; the app closing one takes it off. A
 * click on one that has a `default` action runs it (`notification_action`),
 * and brings the app's window forward when it has exactly one.
 *
 * What was sent while no page was there waits on the server, and so does what
 * a dead socket took. This page says which ones it has by their numbers, and
 * only then does the server let go of them. It also names the ones it still
 * shows, so that the server can close those their app took back while no
 * connection could say so.
 */

export type LinuxNotification = {
  id: number;
  app: string;
  summary: string;
  body: string;
  /** The app gave it a `default` action: a click runs it. */
  hasDefault?: boolean;
  /** The server's number for it, to be confirmed. */
  number?: number;
};

/** One that waited on the server, sent `age` ms ago. Without an `id` its bus is gone: nothing can be told about it. */
export type KeptNotification = { number: number; age: number } & (
  | ({ type: "notification"; id?: number } & Omit<LinuxNotification, "id" | "number">)
  | { type: "app_stopped"; app: string }
);

type Send = (message: object) => void;

function inputOf({ app, summary, body, id, hasDefault }: Omit<LinuxNotification, "id"> & { id?: number }): NotifyInput {
  const title = app.trim() && summary.trim() ? `${app.trim()}: ${summary.trim()}` : summary.trim() || app.trim();
  return {
    title: title || "Linux app",
    body: body.trim() || undefined,
    level: "info",
    ...(hasDefault && id !== undefined ? { source: { kind: "linux" as const, id } } : {}),
  };
}

export class LinuxNotifications {
  /** The bus's id → the OS notification showing it. */
  private readonly shown = new Map<number, string>();
  /** OS notifications taken down by the app, whose removal tells nobody. */
  private readonly quiet = new Set<string>();
  /** The bus's id → the app's name, for finding its window on a click. */
  private readonly apps = new Map<number, string>();
  /** The server's numbers of what this page took, those the owner has removed since too. */
  private readonly taken = new Set<number>();
  private readonly send: Send;
  private readonly unsubscribe: () => void;
  private readonly unregister: () => void;

  constructor(send: Send) {
    this.send = send;
    this.unsubscribe = useNotificationStore.subscribe((state) => this.noticeRemovals(state.notifications));
    this.unregister = registerNotificationActivation("linux", (item) => {
      if (item.source?.kind === "linux") this.activate(item.source.id, item.id);
    });
  }

  /** Show one, or replace the one it updates. */
  show(n: LinuxNotification): void {
    const previous = this.shown.get(n.id);
    if (previous) this.takeDown(previous);
    const osId = useNotificationStore.getState().notify(inputOf(n), n.number);
    this.shown.set(n.id, osId);
    this.apps.set(n.id, n.app.trim());
    if (n.number !== undefined) this.confirm([n.number]);
  }

  /** The server has this desktop for the page: say what is in the bell, and ask for what waited. */
  ready(): void {
    const shown = [...this.shown.keys()];
    this.send({ type: "notifications_ready", ...(shown.length > 0 ? { shown } : {}) });
  }

  /** Put what waited in the bell, each at the time it was sent, and skip what this page has. */
  takeKept(items: readonly KeptNotification[]): void {
    for (const item of items) {
      if (this.taken.has(item.number)) continue;
      const input = item.type === "app_stopped" ? stoppedInput(item.app) : inputOf(item);
      const osId = useNotificationStore.getState().addKept(input, Date.now() - item.age, item.number);
      if (osId === null || item.type === "app_stopped" || item.id === undefined) continue;
      const previous = this.shown.get(item.id);
      if (previous) this.takeDown(previous);
      this.shown.set(item.id, osId);
      this.apps.set(item.id, item.app.trim());
    }
    this.confirm(items.map((item) => item.number));
  }

  /** An app of this desktop was stopped for memory. */
  stopped({ app, number }: { app: string; number?: number }): void {
    notifyAppStopped(app, number);
    if (number !== undefined) this.confirm([number]);
  }

  private confirm(numbers: number[]): void {
    for (const number of numbers) this.taken.add(number);
    this.send({ type: "notifications_taken", numbers });
  }

  /** The app closed it. */
  close(id: number): void {
    const osId = this.shown.get(id);
    if (!osId) return;
    this.shown.delete(id);
    this.apps.delete(id);
    this.takeDown(osId);
  }

  /**
   * The owner clicked the notification: run its `default` action, which the
   * backend answers by closing it. Only a notification this session still
   * shows counts; a history entry from an earlier session does nothing.
   */
  private activate(id: number, osId: string): void {
    if (this.shown.get(id) !== osId) return;
    const app = this.apps.get(id) ?? "";
    this.shown.delete(id);
    this.apps.delete(id);
    this.send({ type: "notification_action", id, key: "default" });
    this.raise(app);
  }

  /** Raise the app's window when it has exactly one; else leave focus alone. */
  private raise(app: string): void {
    const want = LINUX_APP_PREFIX + app.trim().toLowerCase();
    if (want === LINUX_APP_PREFIX) return;
    const store = useWindowStore.getState();
    const matches = store.windows.filter((w) => w.appId.toLowerCase() === want && !w.parentId);
    if (matches.length !== 1) return;
    store.focusWindow(matches[0].id);
    if (!matches[0].isVisible) store.showWindow(matches[0].id);
  }

  /** A new session: the old one's notifications can't be told anything. */
  forget(): void {
    this.shown.clear();
    this.apps.clear();
    this.quiet.clear();
  }

  dispose(): void {
    this.unsubscribe();
    this.unregister();
  }

  private takeDown(osId: string): void {
    this.quiet.add(osId);
    useNotificationStore.getState().remove(osId);
  }

  private noticeRemovals(notifications: readonly { id: string }[]): void {
    if (this.shown.size === 0 && this.quiet.size === 0) return;
    const present = new Set(notifications.map((n) => n.id));
    for (const [busId, osId] of this.shown) {
      if (present.has(osId)) continue;
      this.shown.delete(busId);
      this.apps.delete(busId);
      if (!this.quiet.delete(osId)) this.send({ type: "notification_closed", id: busId });
    }
    for (const osId of this.quiet) if (!present.has(osId)) this.quiet.delete(osId);
  }
}

const stoppedInput = (app: string): NotifyInput => ({
  title: `${app.trim() || "A Linux app"} was stopped`,
  body: "The machine ran out of memory. Your other apps and the desktop are still running.",
  level: "warning",
});

/**
 * The kernel killed a Linux app because the machine ran out of memory (the
 * container's cap on the VPS): its windows have closed, and this says why.
 */
export function notifyAppStopped(app: string, delivery?: number): void {
  useNotificationStore.getState().notify(stoppedInput(app), delivery);
}
