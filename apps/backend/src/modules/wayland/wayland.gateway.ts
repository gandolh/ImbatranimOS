import { Injectable, Logger, OnApplicationBootstrap, OnModuleDestroy } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import type { IncomingMessage } from "http";
import type { Duplex } from "stream";
import { WebSocketServer, type WebSocket, type RawData } from "ws";
import type { Env } from "../../config/env.schema";
import { LocalIdentityService } from "../auth/ws-auth";
import { authorizeUpgrade } from "../pty/pty-upgrade";
import { UpgradeRoutes } from "../../upgrade-routes";
import { DesktopSessions, type DesktopPart } from "../desktop-sessions/desktop-sessions.service";
import { WaylandHostService } from "./wayland-host.service";
import { clampRatio, clampSize, parseCodecs, toHostMessage } from "./wayland-input";
import { clientGroups, liveGroups, procGroups, SessionApps, signalGroups, stopProcess } from "./session-apps";
import {
  AUDIO_DROP_ABOVE,
  CLOSE_REVOKED,
  CLOSE_SESSION_ENDING,
  CLOSE_SESSION_IN_USE,
  CLOSE_UNAVAILABLE,
  FRAME_ACK_LOW_WATER,
  FRAME_ACK_POLL_MS,
  MAX_CLIENT_MESSAGE,
  MAX_WAYLAND_SESSIONS,
  WAYLAND_KILL_AFTER_MS,
  WAYLAND_PATH,
  WAYLAND_TAKEOVER_WAIT_MS,
  WAYLAND_REVOKE_SWEEP_MS,
} from "./wayland.constants";
import {
  frameToplevel,
  isValidSessionId,
  WS_KIND_AUDIO,
  WS_KIND_FRAME,
  type HostOutbound,
  type TabCodec,
} from "./wayland.protocol";

interface TabOutput {
  width: number;
  height: number;
  ratio: number;
  codecs: TabCodec[];
}

/** Who opened a socket: the sign-in, and the page, by the id it made when it loaded; null for one that doesn't say. */
interface Opener {
  cookie: string | undefined;
  tab: string | null;
}

interface LiveSession {
  id: string;
  /** The tab's socket; null while the session waits for a tab. */
  ws: WebSocket | null;
  /** The upgrade's cookie header, rechecked by the revocation sweep. */
  cookie: string | undefined;
  /** Toplevels whose frame went out and whose ack waits for the socket to drain. */
  awaitingAck: Set<number>;
  ackTimer: NodeJS.Timeout | null;
  /** The session's windows as its desktop holds them. */
  part: DesktopPart;
  /** The cover screen is up: the session's apps are frozen. */
  covered: boolean;
  /** No tab came back for a while: the session's apps are frozen until one does. */
  away: boolean;
  /** The groups stopped while the apps are frozen: all of them are woken, those that lost their client too. */
  stopped: Set<number>;
  /** The processes connected to the session's socket, as the host last said. */
  clientPids: number[];
}

/**
 * Another module's part in each session's life: the Linux apps' session bus
 * starts with a session and hears its tab's messages about it.
 */
export type SessionHooks = {
  /** A new session is live (not a resumed one). */
  started?(session: string): void;
  /** A message from the tab the host doesn't take; true when handled. */
  tabMessage?(session: string, message: Record<string, unknown>): boolean;
  /** The session's tab is gone, for a reload too: whatever it was asked and hasn't answered, it won't. */
  tabLeft?(session: string): void;
};

/**
 * `/api/wayland`: one desktop session's Linux windows, relayed between its
 * tab and the Wayland host.
 *
 * The tab opens it once signed in, naming its desktop session id; the backend
 * asks the host for that session's display (`wayland-<id>`), forwards the
 * session's toplevel events as JSON and its frames as binary messages, and
 * tells the host when the socket has room for a window's next frame. The
 * same checks as the Terminal: the session cookie and Origin on upgrade, the
 * sign-in again when a socket had to wait for its session, and the sweep that
 * closes a socket whose sign-in ended.
 *
 * A session outlives its socket for as long as {@link DesktopSessions} keeps
 * it: a tab that names its id (a reload has it from sessionStorage) takes it
 * back, and the host announces its windows again. When it ends, its apps'
 * process groups get SIGTERM, then SIGKILL, and the host removes its socket.
 * The groups are frozen (SIGSTOP) under the cover screen, and once the tab has
 * been gone for a while.
 */
@Injectable()
export class WaylandGateway implements OnApplicationBootstrap, OnModuleDestroy {
  private readonly logger = new Logger(WaylandGateway.name);
  private readonly wss = new WebSocketServer({
    noServer: true,
    maxPayload: MAX_CLIENT_MESSAGE,
  });
  private readonly live = new Map<string, LiveSession>();
  /** Sessions whose apps are being stopped; their id can't be taken meanwhile. */
  private readonly ending = new Set<string>();
  /** How long SIGTERM gets; a test shortens it. */
  killAfterMs = WAYLAND_KILL_AFTER_MS;
  private unregister: (() => void) | null = null;
  private sweepTimer: NodeJS.Timeout | null = null;
  private readonly hooks: SessionHooks[] = [];

  constructor(
    private readonly upgrades: UpgradeRoutes,
    private readonly identity: LocalIdentityService,
    private readonly config: ConfigService<Env, true>,
    private readonly host: WaylandHostService,
    private readonly apps: SessionApps,
    private readonly desktops: DesktopSessions,
  ) {}

  onApplicationBootstrap(): void {
    this.unregister = this.upgrades.register({
      matches: (path) => path === WAYLAND_PATH,
      handle: (req, socket, head) => this.onUpgrade(req, socket, head),
    });
    this.sweepTimer = setInterval(() => void this.sweepRevoked(), WAYLAND_REVOKE_SWEEP_MS);
    this.sweepTimer.unref();
    this.desktops.addSignInCheck(() => this.sweepRevoked());
  }

  addSessionHooks(hooks: SessionHooks): void {
    this.hooks.push(hooks);
  }

  /** Send a JSON message to a live session's tab. False when no open socket took it. */
  sendToTab(session: string, message: object): boolean {
    const ws = this.live.get(session)?.ws;
    if (!ws || ws.readyState !== ws.OPEN) return false;
    ws.send(JSON.stringify(message));
    return true;
  }

  onModuleDestroy(): void {
    this.unregister?.();
    if (this.sweepTimer) clearInterval(this.sweepTimer);
    for (const s of [...this.live.values()]) this.end(s, 1001, "shutdown");
    for (const id of [...this.ending]) this.ending.delete(id);
    this.wss.close();
  }

  /**
   * The X display (`DISPLAY=:<n>`) of a desktop session's X11 apps, or null
   * when the session has none (yet).
   */
  x11Display(session: string): number | null {
    return this.host.x11Display(session);
  }

  /**
   * True while a tab holds this desktop session's socket: it is signed in,
   * open, and its Linux apps have a display.
   */
  hasSession(id: string): boolean {
    return !!this.live.get(id)?.ws;
  }

  private onUpgrade(req: IncomingMessage, socket: Duplex, head: Buffer): void {
    const onSocketError = () => socket.destroy();
    socket.on("error", onSocketError);
    const refuse = (status: string) => {
      socket.write(`HTTP/1.1 ${status}\r\n\r\n`);
      socket.destroy();
    };
    const params = parseQuery(req.url);
    const session = params.get("session");
    if (!isValidSessionId(session)) return refuse("400 Bad Request");
    const tab = params.get("tab");
    const opener: Opener = { cookie: req.headers.cookie, tab: isValidSessionId(tab) ? tab : null };
    const output: TabOutput = {
      width: clampSize(params.get("width")),
      height: clampSize(params.get("height")),
      ratio: clampRatio(params.get("ratio")),
      codecs: parseCodecs(params.get("codecs")),
    };

    void (async () => {
      const caller = await authorizeUpgrade(req, this.identity, this.config.get("FRONTEND_URL"));
      if (socket.destroyed) return;
      if (!caller) {
        this.logger.warn("Rejected an unauthorized Linux windows upgrade");
        return refuse("401 Unauthorized");
      }
      socket.off("error", onSocketError);
      this.wss.handleUpgrade(req, socket, head, (ws) => {
        // ws closes a socket that errors. attach listens only once the socket has the desktop.
        ws.on("error", () => undefined);
        this.onConnection(ws, session, output, opener);
      });
    })();
  }

  private onConnection(ws: WebSocket, id: string, output: TabOutput, opener: Opener): void {
    const existing = this.live.get(id);
    if (existing?.ws) {
      const held = existing.ws;
      const started = performance.now();
      let answered = false;
      held.once("pong", () => (answered = true));
      held.ping();
      const wait = setInterval(() => {
        if (ws.readyState !== ws.OPEN) {
          clearInterval(wait);
          return;
        }
        const late = performance.now() - started > WAYLAND_TAKEOVER_WAIT_MS;
        if (late && !answered) {
          this.detach(existing, held);
          held.terminate();
        }
        const free = this.live.get(id) === existing && !existing.ws;
        if (!free && !late) return;
        clearInterval(wait);
        void this.signedIn(opener.cookie).then((still) => {
          if (ws.readyState !== ws.OPEN) return;
          if (!still) ws.close(CLOSE_REVOKED, "session-revoked");
          else if (free) this.onConnection(ws, id, output, opener);
          else ws.close(CLOSE_SESSION_IN_USE, "session-in-use");
        });
      }, 50);
      return;
    }
    if (existing) {
      existing.cookie = opener.cookie;
      this.attach(existing, ws);
      this.desktops.holdsWindows(id, existing.part, opener.tab);
      this.safeSend(existing, JSON.stringify({ type: "session", resumed: true }));
      const { width, height, ratio, codecs } = output;
      this.host.send({ type: "output", session: id, width, height, ratio });
      this.host.send({ type: "resync", session: id, codecs });
      // Only then the thaw: it starts the host's frames, and one that comes before its window is lost.
      this.freeze(existing, { away: false });
      return;
    }
    if (this.ending.has(id)) {
      ws.close(CLOSE_SESSION_ENDING, "session-ending");
      return;
    }
    if (this.live.size >= MAX_WAYLAND_SESSIONS && !this.desktops.makeRoom("windows", id)) {
      ws.close(CLOSE_UNAVAILABLE, "too-many-sessions");
      return;
    }
    const s: LiveSession = {
      id,
      ws: null,
      cookie: opener.cookie,
      awaitingAck: new Set(),
      ackTimer: null,
      part: {
        kind: "windows",
        end: () => this.end(s, 1000, "desktop-ended"),
        freeze: () => this.freeze(s, { away: true }),
      },
      covered: false,
      away: false,
      stopped: new Set(),
      clientPids: [],
    };
    this.live.set(id, s);
    this.attach(s, ws);

    const failure = this.host.open(id, output, {
      message: (m) => this.onHostMessage(s, m),
      frame: (body) => this.onFrame(s, body),
      audio: (body) => this.onAudio(s, body),
      gone: (reason) => {
        this.safeSend(s, JSON.stringify({ type: "unavailable", reason }));
        this.end(s, CLOSE_UNAVAILABLE, "host-gone");
      },
    });
    if (failure) {
      this.logger.warn(`Linux apps unavailable: ${failure}`);
      this.safeSend(s, JSON.stringify({ type: "unavailable", reason: failure }));
      this.end(s, CLOSE_UNAVAILABLE, "unavailable");
      return;
    }
    this.desktops.holdsWindows(id, s.part, opener.tab);
    this.safeSend(s, JSON.stringify({ type: "session", resumed: false }));
    for (const h of this.hooks) h.started?.(id);
  }

  private attach(s: LiveSession, ws: WebSocket): void {
    s.ws = ws;
    this.desktops.shown(s.id, s.part);
    ws.on("close", () => this.detach(s, ws));
    ws.on("error", () => this.detach(s, ws));
    ws.on("message", (data: RawData, isBinary: boolean) => {
      if (s.ws === ws) this.onClientMessage(s, data, isBinary);
    });
  }

  /** The tab's socket is gone, or was taken from it: the session waits for a tab. */
  private detach(s: LiveSession, ws: WebSocket): void {
    if (this.live.get(s.id) !== s || s.ws !== ws) return;
    s.ws = null;
    if (s.ackTimer) clearTimeout(s.ackTimer);
    s.ackTimer = null;
    s.awaitingAck.clear();
    this.desktops.left(s.id, s.part);
    for (const h of this.hooks) h.tabLeft?.(s.id);
  }

  private onHostMessage(s: LiveSession, m: HostOutbound): void {
    if (m.type === "session_failed") {
      this.safeSend(s, JSON.stringify({ type: "unavailable", reason: m.reason }));
      this.end(s, CLOSE_UNAVAILABLE, "session-failed");
      return;
    }
    if (m.type === "session_ready" || m.type === "hello") return;
    if (m.type === "clients") {
      s.clientPids = m.pids.filter((p) => Number.isInteger(p) && p > 1);
      if (s.covered || s.away) this.stopApps(s);
      return;
    }
    this.safeSend(s, JSON.stringify({ ...m, session: undefined }));
  }

  private onFrame(s: LiveSession, body: Buffer): void {
    if (!s.ws || s.ws.readyState !== s.ws.OPEN) return;
    const toplevel = frameToplevel(body);
    s.ws.send(Buffer.concat([Buffer.from([WS_KIND_FRAME]), body]), {
      binary: true,
    });
    s.awaitingAck.add(toplevel);
    this.ackWhenDrained(s);
  }

  /**
   * A packet of the session's sound goes to the tab as it is, unless the
   * socket is far behind: then it would play late, so it is dropped. Never
   * held back, and never part of a window's frame acks.
   */
  private onAudio(s: LiveSession, body: Buffer): void {
    if (!s.ws || s.ws.readyState !== s.ws.OPEN) return;
    if (s.ws.bufferedAmount > AUDIO_DROP_ABOVE) return;
    s.ws.send(Buffer.concat([Buffer.from([WS_KIND_AUDIO]), body]), {
      binary: true,
    });
  }

  /**
   * Tell the host each waiting window may send again once the socket has
   * room. While it doesn't, the host holds the window's frame callbacks and
   * folds new damage into one later frame: intermediate frames are dropped
   * at the source, never queued here.
   */
  private ackWhenDrained(s: LiveSession): void {
    if (s.ackTimer) return;
    const tryAck = () => {
      if (!this.live.has(s.id) || !s.ws) return;
      if (s.ws.bufferedAmount > FRAME_ACK_LOW_WATER) {
        s.ackTimer = setTimeout(tryAck, FRAME_ACK_POLL_MS);
        return;
      }
      s.ackTimer = null;
      for (const toplevel of s.awaitingAck) {
        this.host.send({ type: "frame_ack", session: s.id, toplevel });
      }
      s.awaitingAck.clear();
    };
    tryAck();
  }

  private onClientMessage(s: LiveSession, data: RawData, isBinary: boolean): void {
    if (isBinary) return;
    let msg: unknown;
    try {
      msg = JSON.parse(rawText(data));
    } catch {
      return;
    }
    if (!msg || typeof msg !== "object") return;
    const m = msg as Record<string, unknown>;
    if (m.type === "cover") {
      if (typeof m.covered === "boolean") this.freeze(s, { covered: m.covered });
      return;
    }
    for (const h of this.hooks) if (h.tabMessage?.(s.id, m)) return;
    const forHost = toHostMessage(s.id, m);
    if (forHost) this.host.send(forHost);
  }

  private safeSend(s: LiveSession, text: string): void {
    if (s.ws?.readyState === s.ws?.OPEN) s.ws?.send(text);
  }

  /** The session's apps, started from Start and connected from a Terminal, and its bus. */
  private groupsOf(s: LiveSession): number[] {
    return [...new Set([...this.apps.groups(s.id), ...clientGroups(s.clientPids)])];
  }

  /**
   * The cover screen came up or lifted, or the tab stayed away or came back:
   * freeze the session's apps, or wake them, and tell the host so it neither
   * waits on them nor sends their windows meanwhile, and redraws them after.
   * They are awake before the host hears it, so it never takes a frozen app
   * for one that hangs.
   */
  private freeze(s: LiveSession, change: { covered: boolean } | { away: boolean }): void {
    const was = s.covered || s.away;
    Object.assign(s, change);
    const frozen = s.covered || s.away;
    if (frozen === was) return;
    if (frozen) this.stopApps(s);
    else this.wakeApps(s);
    this.host.send({ type: "freeze", session: s.id, frozen });
  }

  /**
   * Stop the session's apps that run; one that connects while the others are frozen joins them. The session's bus
   * stays awake, so a Terminal's job that needs it goes on. An app with windows that the bus started shares its
   * group, and stops by itself.
   */
  private stopApps(s: LiveSession): void {
    const bus = this.apps.bus(s.id);
    const running = this.groupsOf(s).filter((group) => group !== bus && !s.stopped.has(group));
    for (const group of signalGroups(running, "SIGSTOP")) s.stopped.add(group);
    if (bus === null) return;
    for (const pid of s.clientPids) if (procGroups(pid)?.pgrp === bus) stopProcess(pid);
  }

  private wakeApps(s: LiveSession): void {
    signalGroups([...new Set([...s.stopped, ...this.groupsOf(s)])], "SIGCONT");
    s.stopped.clear();
  }

  /**
   * End a session: its socket, its apps, its display in the host.
   * Idempotent. The apps' groups get SIGTERM (woken first, if frozen), then
   * SIGKILL {@link WAYLAND_KILL_AFTER_MS} later; then the host removes the
   * session's socket, which disconnects whatever is left.
   */
  private end(s: LiveSession, code?: number, reason?: string): void {
    if (this.live.get(s.id) !== s) return;
    this.live.delete(s.id);
    if (s.ackTimer) clearTimeout(s.ackTimer);
    this.desktops.gone(s.id, s.part);
    const ws = s.ws;
    s.ws = null;
    if (code !== undefined && ws?.readyState === ws?.OPEN) ws?.close(code, reason);
    this.wakeApps(s);
    const groups = this.groupsOf(s);
    if (groups.length === 0) {
      this.finish(s.id);
      return;
    }
    signalGroups(groups, "SIGTERM");
    this.ending.add(s.id);
    setTimeout(() => {
      signalGroups(liveGroups(groups), "SIGKILL");
      this.finish(s.id);
    }, this.killAfterMs).unref();
  }

  private finish(id: string): void {
    this.ending.delete(id);
    this.apps.forget(id);
    this.host.close(id);
  }

  /** Close each socket whose sign-in has ended. Its session waits for the next one. */
  private async sweepRevoked(): Promise<void> {
    for (const s of [...this.live.values()]) {
      const { ws } = s;
      if (!ws) continue;
      const still = await this.signedIn(s.cookie);
      if (still || s.ws !== ws) continue;
      this.detach(s, ws);
      ws.close(CLOSE_REVOKED, "session-revoked");
    }
  }

  /** Whether the sign-in of a socket that was let in is still valid. */
  private async signedIn(cookie: string | undefined): Promise<boolean> {
    const caller = await authorizeUpgrade({ headers: { cookie } }, this.identity, this.config.get("FRONTEND_URL"));
    return caller !== null;
  }
}

function parseQuery(url: string | undefined): URLSearchParams {
  const q = url?.includes("?") ? url.slice(url.indexOf("?") + 1) : "";
  return new URLSearchParams(q);
}

function rawText(data: RawData): string {
  if (Buffer.isBuffer(data)) return data.toString("utf8");
  if (Array.isArray(data)) return Buffer.concat(data).toString("utf8");
  return Buffer.from(data).toString("utf8");
}
