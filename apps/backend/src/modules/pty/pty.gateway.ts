import { required } from "../../lib/required";
import { Injectable, Logger, OnApplicationBootstrap, OnModuleDestroy } from "@nestjs/common";
import { HttpAdapterHost } from "@nestjs/core";
import { ConfigService } from "@nestjs/config";
import type { IncomingMessage, Server as HttpServer } from "http";
import type { Duplex } from "stream";
import { WebSocketServer, type WebSocket } from "ws";
import * as pty from "node-pty";
import type { Env } from "../../config/env.schema";
import { LocalIdentityService } from "../auth/ws-auth";
import { PtySession } from "./pty-session";
import { isPtyUpgrade, authorizeUpgrade } from "./pty-upgrade";
import {
  CLOSE_REVOKED,
  CLOSE_SHELL_ATTACHED,
  DEFAULT_COLS,
  DEFAULT_ROWS,
  isShellToken,
  MAX_COLS,
  MAX_ROWS,
  MAX_SESSIONS,
  PTY_PATH,
  RESUME_PROBE_MS,
  SHELL_KILL_AFTER_MS,
  resolveHome,
  resolveShell,
  startDirectory,
  terminalEnv,
} from "./pty.constants";
import { childEnv } from "../../child-env";
import { UpgradeRoutes } from "../../upgrade-routes";
import { raiseOomScore } from "../linux-apps/oom";
import { osVersion } from "../../lib/os-version";
import { DesktopSessions, type DesktopPart } from "../desktop-sessions/desktop-sessions.service";
import { signalGroups, terminalGroups } from "../wayland/session-apps";
import { WaylandGateway } from "../wayland/wayland.gateway";
import { isValidSessionId } from "../wayland/wayland.protocol";
import { FilesService } from "../files/files.service";

const REVOKE_SWEEP_MS = 30_000;

/** A shell a tab can come back to, by its desktop's id and the token its window keeps. */
interface NamedShell {
  desktop: string;
  key: string;
}

interface LiveSession {
  session: PtySession;
  /** The shell's process, which leads its terminal's session. */
  pid: number;
  /**
   * The cookie header of the upgrade that shows the shell. The whole header rather than a parsed token:
   * which cookie names the session is `LocalIdentityService`'s business, and a
   * second copy of that knowledge here is how the terminal ends up honouring
   * a session the REST guard refuses.
   */
  cookie: string | undefined;
  /** Null for a socket that named no shell: its shell ends with it. */
  named: NamedShell | null;
  /** The shell as its desktop holds it. */
  part: DesktopPart;
}

const PREVIOUS_ENDED = "\x1b[2m[the previous shell had ended; this is a new one]\x1b[0m\r\n";

/**
 * Terminal WebSocket gateway. Attaches a raw `ws` server to Nest's underlying
 * HTTP server via the `upgrade` event (`noServer: true`) — no change to
 * main.ts required. Every upgrade is authenticated through the shared
 * `LocalIdentityService`, the same check the REST guard uses, before a pty is
 * spawned as the current process user.
 *
 * A Terminal window names its shell with a token it keeps across a reload:
 * `shell=<token>` for a new window, `resume=<token>` coming back. A socket that
 * ends without the tab's `close` frame leaves its shell running for as long as
 * {@link DesktopSessions} keeps it, and a `resume` that names the same desktop
 * gets it back, whatever sign-in it comes with: there is one owner, and both
 * names are random and known only to the tab. A shell another live socket holds
 * refuses with {@link CLOSE_SHELL_ATTACHED}: a duplicated tab starts its own.
 */
@Injectable()
export class PtyGateway implements OnApplicationBootstrap, OnModuleDestroy {
  private readonly logger = new Logger(PtyGateway.name);
  private wss: WebSocketServer | null = null;
  private httpServer: HttpServer | null = null;
  /** Every shell, attached or detached: what the cap counts and the revocation sweep checks. */
  private readonly live = new Set<LiveSession>();
  /** The shells a tab named, by {@link NamedShell.key}. */
  private readonly byKey = new Map<string, LiveSession>();
  private revokeTimer: NodeJS.Timeout | null = null;
  private upgradeHandler: ((req: IncomingMessage, socket: Duplex, head: Buffer) => void) | null = null;
  /** The OS's version, for the shell's `TERM_PROGRAM_VERSION`; read once. */
  private readonly version = osVersion();

  constructor(
    private readonly adapterHost: HttpAdapterHost,
    private readonly identity: LocalIdentityService,
    private readonly config: ConfigService<Env, true>,
    private readonly upgrades: UpgradeRoutes,
    private readonly wayland: WaylandGateway,
    private readonly files: FilesService,
    private readonly desktops: DesktopSessions,
  ) {}

  onApplicationBootstrap(): void {
    const server = this.adapterHost.httpAdapter?.getHttpServer?.() as HttpServer | undefined;
    if (!server) {
      this.logger.error("No HTTP server available; terminal WS not attached");
      return;
    }
    this.httpServer = server;
    this.wss = new WebSocketServer({ noServer: true });

    this.upgradeHandler = (req, socket, head) => {
      if (!isPtyUpgrade(req.url)) {
        const route = this.upgrades.find(req.url);
        if (route) {
          route.handle(req, socket, head);
          return;
        }
        socket.write("HTTP/1.1 404 Not Found\r\n\r\n");
        socket.destroy();
        return;
      }

      const onSocketError = (err: Error) => {
        this.logger.debug(`Terminal upgrade socket error: ${err.message}`);
        socket.destroy();
      };
      socket.on("error", onSocketError);

      void (async () => {
        const record = await authorizeUpgrade(req, this.identity, this.config.get("FRONTEND_URL"));
        if (socket.destroyed) return;
        if (!record) {
          this.logger.warn("Rejected unauthorized terminal upgrade");
          socket.write("HTTP/1.1 401 Unauthorized\r\n\r\n");
          socket.destroy();
          return;
        }

        const named = namedShell(req.url);
        if (!(named && this.byKey.has(named.key)) && !this.hasRoom(named)) {
          this.logger.warn(`Terminal session cap reached (${MAX_SESSIONS})`);
          socket.write("HTTP/1.1 503 Service Unavailable\r\n\r\n");
          socket.destroy();
          return;
        }

        const cwd = await this.startDir(req.url);
        const still = await this.signedIn(req.headers.cookie);
        if (socket.destroyed) return;
        if (!still) {
          socket.write("HTTP/1.1 401 Unauthorized\r\n\r\n");
          socket.destroy();
          return;
        }
        socket.off("error", onSocketError);
        required(this.wss, "the relay server").handleUpgrade(req, socket, head, (ws) => {
          // ws closes a socket that errors. PtySession listens only once the socket has a shell.
          ws.on("error", () => undefined);
          this.onConnection(ws, req, cwd);
        });
      })();
    };
    server.on("upgrade", this.upgradeHandler);

    this.revokeTimer = setInterval(() => void this.sweepRevoked(), REVOKE_SWEEP_MS);
    this.desktops.addSignInCheck(() => this.sweepRevoked());
    this.logger.log(`Terminal WS listening on ${PTY_PATH}`);
  }

  /**
   * Where a new shell starts: `cwd=<absolute path>` (a Terminal opening another where it is), or
   * `root=<a Files root>&path=<a path in it>` (Files' Open in Terminal), resolved through the same jail the
   * Files API uses. Anything that doesn't name an enterable folder starts in the home folder.
   */
  private async startDir(url: string | undefined): Promise<string> {
    const home = resolveHome();
    const root = queryParam(url, "root");
    if (root === null) return startDirectory(queryParam(url, "cwd"), home);
    try {
      const { abs } = await this.files.resolveSafe(root, queryParam(url, "path") ?? "");
      return await startDirectory(abs, home);
    } catch {
      return home;
    }
  }

  /** Whether one more shell may start. On a full machine the desktop left the longest ago makes way for it. */
  private hasRoom(named: NamedShell | null): boolean {
    return this.live.size < MAX_SESSIONS || this.desktops.makeRoom("shell", named?.desktop ?? null);
  }

  private onConnection(ws: WebSocket, req: IncomingMessage, cwd: string): void {
    const { cols, rows } = parseGeometry(req.url);
    const desktopSession = queryParam(req.url, "session");
    const named = namedShell(req.url);
    const existing = named ? this.byKey.get(named.key) : undefined;
    if (existing) {
      this.resume(existing, ws, req.headers.cookie, cols, rows);
      return;
    }
    if (!this.hasRoom(named)) {
      ws.close(1013, "session-cap");
      return;
    }
    let ptyProcess: pty.IPty;
    try {
      ptyProcess = pty.spawn(resolveShell(), [], {
        name: "xterm-256color",
        cols,
        rows,
        cwd,
        env: terminalEnv(
          childEnv(),
          desktopSession,
          desktopSession ? this.wayland.x11Display(desktopSession) : null,
          this.version,
        ),
      });
      raiseOomScore(ptyProcess.pid);
    } catch (err) {
      this.logger.error(`Failed to spawn shell: ${(err as Error).message}`);
      try {
        ws.send("\r\n[failed to start shell]\r\n");
      } catch {
        /* noop */
      }
      ws.close(1011, "spawn-failed");
      return;
    }

    if (named && queryParam(req.url, "resume") !== null) {
      try {
        ws.send(PREVIOUS_ENDED);
      } catch {
        /* noop */
      }
    }
    const part: DesktopPart = { kind: "shell", end: () => this.endShell(entry) };
    const session = new PtySession(ptyProcess, ws, {
      kept: named !== null,
      onDetached: () => named && this.desktops.left(named.desktop, part),
      onDispose: () => this.forget(entry),
    });
    const entry: LiveSession = { session, pid: ptyProcess.pid, cookie: req.headers.cookie, named, part };
    this.live.add(entry);
    if (named) {
      this.byKey.set(named.key, entry);
      this.desktops.shown(named.desktop, part);
    }
    this.logger.log(`Terminal opened (${this.live.size} live)`);
  }

  /**
   * A tab comes back for its shell. Detached: it attaches. Held by a socket that still answers: that is another
   * tab, refused with {@link CLOSE_SHELL_ATTACHED}. Held by one that doesn't: a half-open connection the tab left
   * behind, dropped, and the shell attaches. The sign-in may end during that wait, so it is looked at again.
   *
   * For the page the socket is open all that time, so what it sends is kept, and counts once the shell is its own.
   */
  private resume(entry: LiveSession, ws: WebSocket, cookie: string | undefined, cols: number, rows: number): void {
    const sent: unknown[] = [];
    const attach = (): void => {
      if (ws.readyState !== ws.OPEN) {
        entry.session.gaveUp(sent);
        return;
      }
      if (!entry.session.attach(ws)) {
        ws.close(CLOSE_SHELL_ATTACHED, "shell-attached");
        return;
      }
      entry.cookie = cookie;
      if (entry.named) this.desktops.shown(entry.named.desktop, entry.part);
      entry.session.resize(cols, rows);
      entry.session.hear(sent);
      this.logger.log(`Terminal reattached (${this.live.size} live)`);
    };
    if (!entry.session.attached) {
      attach();
      return;
    }
    const keep = (raw: unknown): void => void sent.push(raw);
    ws.on("message", keep);
    void entry.session.probe(RESUME_PROBE_MS).then(async (held) => {
      const still = await this.signedIn(cookie);
      ws.off("message", keep);
      if (!still) ws.close(CLOSE_REVOKED, "session-revoked");
      else if (held) ws.close(CLOSE_SHELL_ATTACHED, "shell-attached");
      else attach();
    });
  }

  /**
   * The person closed this shell's window while its page had no connection, and the page says so now. A shell that no
   * socket shows ends as with a `close` frame. One that a socket shows is asked for with the ping of {@link resume}: a
   * tab that answers keeps it, as does one that asked for it first. False when the page's sign-in ended meanwhile.
   */
  async endClosed(desktop: string, token: string, cookie: string | undefined): Promise<boolean> {
    const entry = this.byKey.get(shellKey(desktop, token));
    if (!entry) return true;
    await entry.session.probe(RESUME_PROBE_MS);
    if (!(await this.signedIn(cookie))) return false;
    if (!entry.session.attached) entry.session.dispose();
    return true;
  }

  private forget(entry: LiveSession): void {
    this.live.delete(entry);
    if (!entry.named) return;
    if (this.byKey.get(entry.named.key) === entry) this.byKey.delete(entry.named.key);
    this.desktops.gone(entry.named.desktop, entry.part);
  }

  /** The shell's desktop ended: the shell and its jobs are hung up, and a job that ignores that is killed. */
  private endShell(entry: LiveSession): void {
    entry.session.dispose(1000, "desktop-ended");
    setTimeout(() => signalGroups(terminalGroups(entry.pid), "SIGKILL"), SHELL_KILL_AFTER_MS).unref();
  }

  /**
   * Close the socket of any shell whose sign-in has stopped being valid. The
   * shell itself waits with its desktop for the next one.
   *
   * This is what makes a sign-out reach a terminal that is already open: an
   * HTTP guard only runs on requests, and a shell makes none. The local
   * session's cookie does not rotate, so the upgrade's cookie is the one to
   * check. The sweep only reads; nothing here extends a session's life.
   */
  private async sweepRevoked(): Promise<void> {
    for (const entry of [...this.live]) {
      if (!entry.session.attached) continue;
      const { cookie } = entry;
      const still = await this.signedIn(cookie);
      if (!still && entry.cookie === cookie) entry.session.release(CLOSE_REVOKED, "session-revoked");
    }
  }

  /** Whether the sign-in of a socket that was let in is still valid. */
  private async signedIn(cookie: string | undefined): Promise<boolean> {
    const caller = await authorizeUpgrade({ headers: { cookie } }, this.identity, this.config.get("FRONTEND_URL"));
    return caller !== null;
  }

  onModuleDestroy(): void {
    if (this.revokeTimer) clearInterval(this.revokeTimer);
    if (this.upgradeHandler && this.httpServer) {
      this.httpServer.off("upgrade", this.upgradeHandler);
    }
    for (const entry of [...this.live]) entry.session.dispose(1001, "shutdown");
    this.live.clear();
    this.byKey.clear();
    this.wss?.close();
  }
}

function queryParam(url: string | undefined, name: string): string | null {
  const q = url?.includes("?") ? url.slice(url.indexOf("?") + 1) : "";
  return q ? new URLSearchParams(q).get(name) : null;
}

function namedShell(url: string | undefined): NamedShell | null {
  const desktop = queryParam(url, "session");
  const token = queryParam(url, "resume") ?? queryParam(url, "shell");
  if (!isValidSessionId(desktop) || !isShellToken(token)) return null;
  return { desktop, key: shellKey(desktop, token) };
}

function shellKey(desktop: string, token: string): string {
  return `${desktop}:${token}`;
}

function parseGeometry(url: string | undefined): {
  cols: number;
  rows: number;
} {
  let cols = DEFAULT_COLS;
  let rows = DEFAULT_ROWS;
  const q = url?.includes("?") ? url.slice(url.indexOf("?") + 1) : "";
  if (q) {
    const params = new URLSearchParams(q);
    const c = Number(params.get("cols"));
    const r = Number(params.get("rows"));
    if (Number.isFinite(c) && c > 0) cols = Math.min(Math.floor(c), MAX_COLS);
    if (Number.isFinite(r) && r > 0) rows = Math.min(Math.floor(r), MAX_ROWS);
  }
  return { cols, rows };
}
