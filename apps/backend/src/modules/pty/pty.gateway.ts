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
  CLOSE_SHELL_ATTACHED,
  DEFAULT_COLS,
  DEFAULT_ROWS,
  DETACH_MS,
  isShellToken,
  MAX_COLS,
  MAX_ROWS,
  MAX_SESSIONS,
  PTY_PATH,
  RESUME_PROBE_MS,
  resolveHome,
  resolveShell,
  startDirectory,
  terminalEnv,
} from "./pty.constants";
import type { Caller } from "../auth/ws-auth";
import { childEnv } from "../../child-env";
import { UpgradeRoutes } from "../../upgrade-routes";
import { raiseOomScore } from "../linux-apps/oom";
import { osVersion } from "../../lib/os-version";
import { WaylandGateway } from "../wayland/wayland.gateway";
import { FilesService } from "../files/files.service";

const REVOKE_SWEEP_MS = 30_000;

interface LiveSession {
  session: PtySession;
  cookie: string | undefined;
  key: string | null;
}

const PREVIOUS_ENDED = "\x1b[2m[the previous shell had ended; this is a new one]\x1b[0m\r\n";

@Injectable()
export class PtyGateway implements OnApplicationBootstrap, OnModuleDestroy {
  private readonly logger = new Logger(PtyGateway.name);
  private wss: WebSocketServer | null = null;
  private httpServer: HttpServer | null = null;
  private readonly live = new Set<LiveSession>();
  private readonly byKey = new Map<string, LiveSession>();
  private revokeTimer: NodeJS.Timeout | null = null;
  private upgradeHandler: ((req: IncomingMessage, socket: Duplex, head: Buffer) => void) | null = null;
  private readonly version = osVersion();

  constructor(
    private readonly adapterHost: HttpAdapterHost,
    private readonly identity: LocalIdentityService,
    private readonly config: ConfigService<Env, true>,
    private readonly upgrades: UpgradeRoutes,
    private readonly wayland: WaylandGateway,
    private readonly files: FilesService,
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

        const named = shellKey(record, req.url);
        if (!(named && this.byKey.has(named.key)) && this.live.size >= MAX_SESSIONS) {
          this.logger.warn(`Terminal session cap reached (${MAX_SESSIONS})`);
          socket.write("HTTP/1.1 503 Service Unavailable\r\n\r\n");
          socket.destroy();
          return;
        }

        const cwd = await this.startDir(req.url);
        if (socket.destroyed) return;
        socket.off("error", onSocketError);
        required(this.wss, "the relay server").handleUpgrade(req, socket, head, (ws) => {
          this.onConnection(ws, req, record, cwd);
        });
      })();
    };
    server.on("upgrade", this.upgradeHandler);

    this.revokeTimer = setInterval(() => void this.sweepRevoked(), REVOKE_SWEEP_MS);
    this.logger.log(`Terminal WS listening on ${PTY_PATH}`);
  }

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

  private onConnection(ws: WebSocket, req: IncomingMessage, caller: Caller, cwd: string): void {
    const { cols, rows } = parseGeometry(req.url);
    const desktopSession = queryParam(req.url, "session");
    const named = shellKey(caller, req.url);
    const existing = named ? this.byKey.get(named.key) : undefined;
    if (existing) {
      this.resume(existing, ws, cols, rows);
      return;
    }
    if (this.live.size >= MAX_SESSIONS) {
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

    if (named?.resuming) {
      try {
        ws.send(PREVIOUS_ENDED);
      } catch {
        /* noop */
      }
    }
    const key = named?.key ?? null;
    const session: PtySession = new PtySession(ptyProcess, ws, {
      detachMs: key ? DETACH_MS : 0,
      onDispose: () => this.forget(session),
    });
    const entry: LiveSession = { session, cookie: req.headers.cookie, key };
    this.live.add(entry);
    if (key) this.byKey.set(key, entry);
    this.logger.log(`Terminal opened (${this.live.size} live)`);
  }

  private resume(entry: LiveSession, ws: WebSocket, cols: number, rows: number): void {
    const attach = (): void => {
      if (ws.readyState !== ws.OPEN) return;
      if (!entry.session.attach(ws)) {
        ws.close(CLOSE_SHELL_ATTACHED, "shell-attached");
        return;
      }
      entry.session.resize(cols, rows);
      this.logger.log(`Terminal reattached (${this.live.size} live)`);
    };
    if (!entry.session.attached) {
      attach();
      return;
    }
    void entry.session.probe(RESUME_PROBE_MS).then((held) => {
      if (held) {
        ws.close(CLOSE_SHELL_ATTACHED, "shell-attached");
        return;
      }
      attach();
    });
  }

  private forget(session: PtySession): void {
    for (const entry of this.live) {
      if (entry.session !== session) continue;
      this.live.delete(entry);
      if (entry.key && this.byKey.get(entry.key) === entry) this.byKey.delete(entry.key);
    }
  }

  private async sweepRevoked(): Promise<void> {
    for (const entry of [...this.live]) {
      const still = await authorizeUpgrade(
        { headers: { cookie: entry.cookie } },
        this.identity,
        this.config.get("FRONTEND_URL"),
      );
      if (!still) {
        entry.session.dispose(4401, "session-revoked");
        this.forget(entry.session);
      }
    }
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

function shellKey(caller: Caller, url: string | undefined): { key: string; resuming: boolean } | null {
  const desktopSession = queryParam(url, "session") ?? "";
  const resume = queryParam(url, "resume");
  if (isShellToken(resume)) return { key: `${caller.sid}:${desktopSession}:${resume}`, resuming: true };
  const fresh = queryParam(url, "shell");
  if (isShellToken(fresh)) return { key: `${caller.sid}:${desktopSession}:${fresh}`, resuming: false };
  return null;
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
