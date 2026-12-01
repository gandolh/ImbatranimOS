import { required } from "../../lib/required";
import { Injectable, Logger, OnApplicationBootstrap, OnModuleDestroy } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { createReadStream, promises as fs } from "fs";
import { createServer, type IncomingMessage, type Server, type ServerResponse } from "http";
import type { Duplex } from "stream";
import { WebSocketServer, type WebSocket } from "ws";
import { logging, server as wisp } from "@mercuryworkshop/wisp-js/server";

import { browserProxyOriginOf, type Env } from "../../config/env.schema";
import { FRAME_EMBEDDER_POLICY } from "../../security-headers";
import { LocalIdentityService } from "../auth/ws-auth";
import { authorizeUpgrade } from "../pty/pty-upgrade";
import { GuardedTcpSocket, RefusedUdpSocket } from "./guarded-socket";
import { proxyAssets, type ProxyAsset } from "./proxy-assets";

export const WISP_PATH = "/wisp/";

export const MAX_RELAYS = 8;

const MAX_STREAMS_PER_RELAY = 96;

const REVOKE_SWEEP_MS = 30_000;

interface LiveRelay {
  ws: WebSocket;
  cookie: string | undefined;
}

@Injectable()
export class BrowserProxyServer implements OnApplicationBootstrap, OnModuleDestroy {
  private readonly logger = new Logger(BrowserProxyServer.name);
  private server: Server | null = null;
  private wss: WebSocketServer | null = null;
  private readonly live = new Set<LiveRelay>();
  private sweepTimer: NodeJS.Timeout | null = null;
  private assets: ReadonlyMap<string, ProxyAsset> = new Map();
  readonly origin: string | null;
  private readonly frontendOrigin: string;

  constructor(
    private readonly identity: LocalIdentityService,
    private readonly config: ConfigService<Env, true>,
  ) {
    const frontend = this.config.get("FRONTEND_URL", { infer: true });
    this.frontendOrigin = new URL(frontend).origin;
    this.origin = browserProxyOriginOf({
      FRONTEND_URL: frontend,
      BROWSER_PROXY_PORT: this.config.get("BROWSER_PROXY_PORT", {
        infer: true,
      }),
      BROWSER_PROXY_ORIGIN: this.config.get("BROWSER_PROXY_ORIGIN", {
        infer: true,
      }),
    });
  }

  async onApplicationBootstrap(): Promise<void> {
    const port = this.config.get("BROWSER_PROXY_PORT", { infer: true });
    if (port === undefined || !this.origin) return;

    wisp.options.allow_udp_streams = false;
    wisp.options.stream_limit_total = MAX_STREAMS_PER_RELAY;
    wisp.options.parse_real_ip = false;
    logging.set_level(logging.ERROR);

    this.assets = proxyAssets();
    this.wss = new WebSocketServer({ noServer: true });
    const server = createServer((req, res) => void this.serveAsset(req, res));
    server.on("upgrade", (req: IncomingMessage, socket: Duplex, head) => this.onUpgrade(req, socket, head));
    this.server = server;
    await new Promise<void>((resolve, reject) => {
      server.once("error", reject);
      server.listen(port, () => {
        server.off("error", reject);
        resolve();
      });
    });
    this.sweepTimer = setInterval(() => void this.sweepRevoked(), REVOKE_SWEEP_MS);
    this.logger.log(`Browser proxy origin ${this.origin} (port ${port})`);
  }

  private async serveAsset(req: IncomingMessage, res: ServerResponse): Promise<void> {
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader("Referrer-Policy", "no-referrer");
    res.setHeader("Cross-Origin-Opener-Policy", "same-origin");
    res.setHeader("Cross-Origin-Embedder-Policy", FRAME_EMBEDDER_POLICY);
    res.setHeader("Cross-Origin-Resource-Policy", "cross-origin");
    if (req.method !== "GET" && req.method !== "HEAD") {
      res.writeHead(405, { Allow: "GET, HEAD" }).end();
      return;
    }
    const path = (req.url ?? "/").split("?", 1)[0];
    const asset = this.assets.get(path);
    if (!asset) {
      res.writeHead(404).end();
      return;
    }
    let stat: { size: number; mtimeMs: number };
    try {
      stat = await fs.stat(asset.file);
    } catch {
      res.writeHead(404).end();
      return;
    }
    const etag = `"${stat.size.toString(36)}-${Math.floor(stat.mtimeMs).toString(36)}"`;
    res.setHeader("ETag", etag);
    res.setHeader("Cache-Control", "no-cache");
    if (path === "/host.html") {
      res.setHeader("Content-Security-Policy", this.hostPolicy());
    }
    if (req.headers["if-none-match"] === etag) {
      res.writeHead(304).end();
      return;
    }
    res.writeHead(200, {
      "Content-Type": asset.type,
      "Content-Length": stat.size,
    });
    if (req.method === "HEAD") {
      res.end();
      return;
    }
    createReadStream(asset.file)
      .on("error", () => res.destroy())
      .pipe(res);
  }

  private hostPolicy(): string {
    return [
      "default-src 'self'",
      "script-src 'self' 'unsafe-eval' 'wasm-unsafe-eval'",
      "style-src 'self' 'unsafe-inline'",
      "img-src 'self' data: blob:",
      "object-src 'none'",
      "base-uri 'none'",
      "form-action 'none'",
      `frame-ancestors ${this.frontendOrigin}`,
    ].join("; ");
  }

  private onUpgrade(req: IncomingMessage, socket: Duplex, head: Buffer): void {
    const onSocketError = () => socket.destroy();
    socket.on("error", onSocketError);

    const path = (req.url ?? "").split("?", 1)[0];
    if (path !== WISP_PATH || !this.origin) {
      socket.write("HTTP/1.1 404 Not Found\r\n\r\n");
      socket.destroy();
      return;
    }

    const origin = this.origin;
    void (async () => {
      const record =
        req.headers.origin === undefined || req.headers.origin === origin
          ? await authorizeUpgrade(req, this.identity, origin)
          : null;
      if (socket.destroyed) return;
      if (!record) {
        this.logger.warn("Rejected an unauthorized Browser relay upgrade");
        socket.write("HTTP/1.1 401 Unauthorized\r\n\r\n");
        socket.destroy();
        return;
      }
      if (this.live.size >= MAX_RELAYS) {
        socket.write("HTTP/1.1 503 Service Unavailable\r\n\r\n");
        socket.destroy();
        return;
      }
      socket.off("error", onSocketError);
      required(this.wss, "the relay server").handleUpgrade(req, socket, head, (ws) => {
        const entry: LiveRelay = { ws, cookie: req.headers.cookie };
        this.live.add(entry);
        ws.on("close", () => this.live.delete(entry));
        void this.runRelay(ws, req);
      });
    })();
  }

  private async runRelay(ws: WebSocket, req: IncomingMessage): Promise<void> {
    ws.binaryType = "arraybuffer";
    const conn = new wisp.ServerConnection(ws, WISP_PATH, {
      TCPSocket: GuardedTcpSocket,
      UDPSocket: RefusedUdpSocket,
      wisp_version: req.headers["sec-websocket-protocol"] ? 2 : 1,
    });
    try {
      await conn.setup();
      await conn.run();
    } catch {
      ws.close();
    }
  }

  private async sweepRevoked(): Promise<void> {
    if (!this.origin) return;
    for (const entry of [...this.live]) {
      const still = await authorizeUpgrade({ headers: { cookie: entry.cookie } }, this.identity, this.origin);
      if (!still) {
        entry.ws.close(4401, "session-revoked");
        this.live.delete(entry);
      }
    }
  }

  async onModuleDestroy(): Promise<void> {
    if (this.sweepTimer) clearInterval(this.sweepTimer);
    for (const entry of this.live) entry.ws.close(1001, "shutdown");
    this.live.clear();
    this.wss?.close();
    const server = this.server;
    if (server) {
      server.closeAllConnections();
      await new Promise<void>((resolve) => server.close(() => resolve()));
    }
  }

  boundPort(): number | null {
    const address = this.server?.address();
    return address && typeof address === "object" ? address.port : null;
  }
}
