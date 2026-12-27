import { randomInt } from "node:crypto";
import type { DesktopListener, DesktopSessions } from "../desktop-sessions/desktop-sessions.service";

/** How many wait for a desktop's next tab; the oldest go first. */
const MAX_KEPT = 50;

/** A message about a notification, as the tab gets it. `id` is the bus's, for one that an app sent. */
export type NotificationMessage = { type: string; id?: number; hasDefault?: boolean; [key: string]: unknown };

interface Kept {
  /** The list's own number: the bus's ids start at 1 again with each bus. */
  number: number;
  /** When it was sent, on the monotonic clock. */
  at: number;
  message: NotificationMessage;
}

interface Waiting {
  kept: Kept[];
  /** The page that holds the desktop takes kept notifications, and says which it has. */
  ready: boolean;
  /** Ends the list once no tab came for as long as a desktop is kept; null while a tab has the desktop. */
  clock: NodeJS.Timeout | null;
}

/**
 * The notifications of each desktop that no page has confirmed, so that the next tab has them in its bell.
 *
 * A socket can take a message while nobody is there any more: a laptop that sleeps, a phone that changed networks. So
 * a page says that it takes kept notifications, gets the list, and answers with the number of each that it has. Only
 * then does it leave the list. A page of an older version never says so: what its socket took counts as delivered.
 *
 * In memory only: a list ends with its desktop, as the desktop's programs do, and with the server.
 */
export class KeptNotifications implements DesktopListener {
  private readonly desktops = new Map<string, Waiting>();
  /** Not from 1 at each start of the server: a page keeps the numbers it has, and would skip a new one for an old one. */
  private next = randomInt(2 ** 47);
  private keepMs = () => 0;
  /** Sends a message to a desktop's tab; false when no socket took it. */
  private readonly post: (desktop: string, message: object) => boolean;

  constructor(post: (desktop: string, message: object) => boolean) {
    this.post = post;
  }

  /** Keep the lists for the desktops of `desktops`, each for as long as that one is kept. */
  follow(desktops: DesktopSessions): void {
    this.keepMs = () => desktops.keepMs;
    desktops.listen(this);
  }

  /** Send a notification to the desktop's tab, and keep it until a page has it. */
  send(desktop: string, message: NotificationMessage): void {
    const waiting = this.desktops.get(desktop);
    if (!waiting) {
      this.post(desktop, message);
      return;
    }
    if (message.id !== undefined) this.closed(desktop, message.id);
    if (!waiting.ready && this.post(desktop, message)) return;
    const item = { number: this.next++, at: performance.now(), message };
    waiting.kept = [...waiting.kept, item].slice(-MAX_KEPT);
    if (waiting.ready) this.post(desktop, { ...message, number: item.number });
  }

  /** Its app closed the notification with this id on the bus. */
  closed(desktop: string, id: number): void {
    const waiting = this.desktops.get(desktop);
    if (waiting) waiting.kept = waiting.kept.filter((k) => k.message.id !== id);
  }

  /** The desktop has a new bus: nobody hears of the older notifications any more, and their ids are given again. */
  newBus(desktop: string): void {
    for (const item of this.desktops.get(desktop)?.kept ?? []) {
      const { id: _id, hasDefault: _hasDefault, ...message } = item.message;
      item.message = message;
    }
  }

  /** A message from the desktop's tab; true for one that was for the list. */
  fromTab(desktop: string, m: Record<string, unknown>): boolean {
    if (m.type !== "notifications_ready" && m.type !== "notifications_taken") return false;
    const waiting = this.desktops.get(desktop);
    if (!waiting) return true;
    if (m.type === "notifications_taken") {
      const numbers = new Set<unknown>(Array.isArray(m.numbers) ? m.numbers : []);
      waiting.kept = waiting.kept.filter((k) => !numbers.has(k.number));
      return true;
    }
    waiting.ready = true;
    const now = performance.now();
    const items = waiting.kept.map((k) => ({ ...k.message, number: k.number, age: Math.round(now - k.at) }));
    if (items.length > 0) this.post(desktop, { type: "kept_notifications", items });
    return true;
  }

  held(id: string): void {
    const waiting = this.desktops.get(id) ?? { kept: [], ready: false, clock: null };
    if (waiting.clock) clearTimeout(waiting.clock);
    waiting.clock = null;
    waiting.ready = false;
    this.desktops.set(id, waiting);
  }

  released(id: string): void {
    const waiting = this.desktops.get(id);
    if (!waiting) return;
    if (waiting.clock) clearTimeout(waiting.clock);
    waiting.ready = false;
    waiting.clock = setTimeout(() => this.ended(id), this.keepMs()).unref();
  }

  ended(id: string): void {
    const clock = this.desktops.get(id)?.clock;
    if (clock) clearTimeout(clock);
    this.desktops.delete(id);
  }

  /** Every desktop whose clock runs is one that no tab shows. */
  unseenEnded(): void {
    for (const [id, { clock }] of [...this.desktops]) if (clock) this.ended(id);
  }
}
