import { Injectable, OnModuleInit } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import type { Env } from "../../config/env.schema";
import { LocalIdentityService } from "../auth/ws-auth";

/**
 * The least a part of a desktop waits for its tab: a reload, a dropped network, a phone tab put away. All of it
 * with `DESKTOP_KEEP_HOURS=0`.
 */
const MIN_KEEP_MS = 30_000;

/** Linux apps freeze this long after their tab left. */
const FREEZE_AFTER_MS = 30_000;

const HOUR_MS = 3_600_000;

/** What a desktop runs that can outlive its tab: its Linux windows, or the shell of one Terminal. */
export interface DesktopPart {
  readonly kind: "windows" | "shell";
  /** Stops its processes and closes its socket, when a tab still has one. */
  end(): void;
  /** Nobody can see it: it stops until a tab shows it again. The part wakes itself then. */
  freeze?(): void;
}

/** What follows a desktop besides its processes: its windows as the next tab will need them. */
export interface DesktopListener {
  /** A tab holds the desktop's windows socket: the page `tab`, null for one that doesn't say which it is. */
  held(id: string, tab: string | null): void;
  /** Nothing holds that socket any more. With `closedHere` the tab didn't close it, so it is most likely still there. */
  released(id: string, closedHere: boolean): void;
  /** The desktop ended: a log off, or it made room for another one. */
  ended(id: string): void;
  /** Every desktop whose windows no tab shows ended. */
  unseenEnded(): void;
}

interface HeldPart {
  /** When its socket went, on the monotonic clock; null while a tab shows it. */
  leftAt: number | null;
  /** The page whose socket shows it, for the windows of a desktop alone ({@link DesktopSessions.holdsWindows}). */
  tab?: string | null;
  clocks: NodeJS.Timeout[];
}

interface Desktop {
  parts: Map<DesktopPart, HeldPart>;
}

/** When the last tab left a desktop; null while one shows any part of it. */
function leftAt({ parts }: Desktop): number | null {
  let last = -Infinity;
  for (const held of parts.values()) {
    if (held.leftAt === null) return null;
    last = Math.max(last, held.leftAt);
  }
  return last;
}

/**
 * The desktops that run something, by the id their tab made.
 *
 * Closing a tab leaves its desktop: each part waits `DESKTOP_KEEP_HOURS` for a tab that names it, then ends. Any
 * signed-in tab that knows the id may come back, so a sign-in that ends closes its sockets and ends nothing. A log
 * off ends the desktop at once. A password change and a restore end what no signed-in tab shows. Nothing here
 * outlives the server.
 */
@Injectable()
export class DesktopSessions implements OnModuleInit {
  private readonly desktops = new Map<string, Desktop>();
  private readonly signInChecks: (() => Promise<void>)[] = [];
  private readonly listeners: DesktopListener[] = [];
  /** How long a left desktop is kept. */
  keepMs = MIN_KEEP_MS;

  constructor(
    private readonly config: ConfigService<Env, true>,
    private readonly identity: LocalIdentityService,
  ) {}

  onModuleInit(): void {
    const hours = this.config.get("DESKTOP_KEEP_HOURS", { infer: true });
    this.keepMs = Math.max(MIN_KEEP_MS, hours * HOUR_MS);
    this.identity.onSignInsEnded(() => void this.endUnseen());
  }

  /** A gateway's check of its sockets, which closes each one whose sign-in has ended. */
  addSignInCheck(check: () => Promise<void>): void {
    this.signInChecks.push(check);
  }

  listen(listener: DesktopListener): void {
    this.listeners.push(listener);
  }

  /** The windows of a desktop are up in the page `tab`, over a socket it holds. Called after {@link shown}. */
  holdsWindows(id: string, part: DesktopPart, tab: string | null): void {
    const held = this.desktops.get(id)?.parts.get(part);
    if (!held || held.leftAt !== null) return;
    held.tab = tab;
    for (const l of this.listeners) l.held(id, tab);
  }

  /** The page that holds the desktop's windows socket: null when it didn't say which it is, undefined when none does. */
  windowsTab(id: string): string | null | undefined {
    for (const held of this.desktops.get(id)?.parts.values() ?? []) if (held.tab !== undefined) return held.tab;
    return undefined;
  }

  /** A tab shows this part: a new one, or one it came back to. */
  shown(id: string, part: DesktopPart): void {
    const desktop = this.desktops.get(id) ?? { parts: new Map<DesktopPart, HeldPart>() };
    this.desktops.set(id, desktop);
    stopClocks(desktop.parts.get(part));
    desktop.parts.set(part, { leftAt: null, clocks: [] });
  }

  /** The part's socket went, and nobody ended the part: it waits for a tab. */
  left(id: string, part: DesktopPart): void {
    const held = this.desktops.get(id)?.parts.get(part);
    if (!held || held.leftAt !== null) return;
    held.leftAt = performance.now();
    this.release(id, held, false);
    held.clocks.push(setTimeout(() => part.end(), this.keepMs).unref());
    if (part.freeze && this.keepMs > FREEZE_AFTER_MS) {
      held.clocks.push(setTimeout(() => part.freeze?.(), FREEZE_AFTER_MS).unref());
    }
  }

  /** The part has ended, whatever ended it. */
  gone(id: string, part: DesktopPart): void {
    const desktop = this.desktops.get(id);
    if (!desktop) return;
    const held = desktop.parts.get(part);
    stopClocks(held);
    desktop.parts.delete(part);
    if (desktop.parts.size === 0) this.desktops.delete(id);
    if (held) this.release(id, held, true);
  }

  private release(id: string, held: HeldPart, closedHere: boolean): void {
    if (held.tab === undefined) return;
    delete held.tab;
    for (const l of this.listeners) l.released(id, closedHere);
  }

  /** Ends a desktop and everything it runs, whether a tab shows it or not. */
  end(id: string): void {
    for (const part of [...(this.desktops.get(id)?.parts.keys() ?? [])]) part.end();
    for (const l of this.listeners) l.ended(id);
  }

  /**
   * Makes room for one more `kind` on a full machine, for the desktop `asking`: ends the desktop that was left the
   * longest ago and has one. False when there is none. A desktop a tab shows is never ended for another, and one
   * left a moment ago may be a reload.
   */
  makeRoom(kind: DesktopPart["kind"], asking: string | null): boolean {
    let oldest: { id: string; at: number } | null = null;
    for (const [id, desktop] of this.desktops) {
      const at = leftAt(desktop);
      if (id === asking || at === null || performance.now() - at < MIN_KEEP_MS) continue;
      if (![...desktop.parts.keys()].some((part) => part.kind === kind)) continue;
      if (!oldest || at < oldest.at) oldest = { id, at };
    }
    if (!oldest) return false;
    this.end(oldest.id);
    return true;
  }

  /** A password change or a restore ended sign-ins: their tabs lose their sockets now, then all that no tab shows ends. */
  private async endUnseen(): Promise<void> {
    await Promise.allSettled(this.signInChecks.map((check) => check()));
    for (const desktop of [...this.desktops.values()]) {
      for (const [part, held] of [...desktop.parts]) if (held.leftAt !== null) part.end();
    }
    for (const l of this.listeners) l.unseenEnded();
  }
}

function stopClocks(held: HeldPart | undefined): void {
  for (const clock of held?.clocks ?? []) clearTimeout(clock);
}
