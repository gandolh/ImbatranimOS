import type { ConfigService } from "@nestjs/config";
import { once } from "events";
import { createServer, type IncomingMessage, type Server } from "http";
import type { AddressInfo, Socket } from "net";
import { WebSocket, WebSocketServer } from "ws";
import type { Env } from "../../config/env.schema";
import { UpgradeRoutes } from "../../upgrade-routes";
import type { LocalIdentityService } from "../auth/ws-auth";
import type { MarketplaceServers } from "./marketplace-servers.service";
import { MarketplaceWsProxy } from "./marketplace-ws.proxy";
import type { MarketplaceService } from "./marketplace.service";

const DESKTOP = "http://localhost:5173";
const COOKIE = "imb_session=good";

const listen = async (server: Server) => {
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  return (server.address() as AddressInfo).port;
};

describe("MarketplaceWsProxy", () => {
  /** The cookies that are signed in. */
  let signIns: Set<string>;
  /** An app's own server. It answers a handshake once `answer` is called. */
  let appServer: Server;
  let answer: () => void;
  let asked: Promise<unknown>;
  /** The app's end of each connection, and what came in on it. */
  let atApp: { ws: WebSocket; heard: string[] }[];
  /** The connections the app's server holds. */
  let openAtApp: Set<Socket>;
  let desktop: Server;
  let port: number;
  let proxy: MarketplaceWsProxy;
  const clients: WebSocket[] = [];

  beforeEach(async () => {
    jest.useFakeTimers({ doNotFake: ["nextTick", "setImmediate", "setTimeout", "clearTimeout", "queueMicrotask"] });
    signIns = new Set([COOKIE]);
    atApp = [];
    const connections = (openAtApp = new Set<Socket>());

    const wss = new WebSocketServer({ noServer: true });
    const answered = new Promise<void>((resolve) => (answer = resolve));
    appServer = createServer();
    appServer.on("connection", (socket) => {
      connections.add(socket);
      socket.on("close", () => connections.delete(socket));
    });
    appServer.on("upgrade", (req: IncomingMessage, socket, head) => {
      void answered.then(() =>
        wss.handleUpgrade(req, socket, head, (ws) => {
          const entry = { ws, heard: [] as string[] };
          atApp.push(entry);
          ws.on("message", (data: Buffer) => entry.heard.push(data.toString()));
          ws.send("hello from the app");
        }),
      );
    });
    asked = once(appServer, "upgrade");
    const appPort = await listen(appServer);

    const upgrades = new UpgradeRoutes();
    const identity = {
      authenticate: (cookie: string | undefined) =>
        signIns.has(cookie ?? "")
          ? Promise.resolve({ subject: "s", username: "owner", sid: "sid" })
          : Promise.reject(new Error("no session")),
    };
    proxy = new MarketplaceWsProxy(
      upgrades,
      identity as unknown as LocalIdentityService,
      { get: () => DESKTOP } as unknown as ConfigService<Env, true>,
      {
        portFor: () => appPort,
        socketOpened: () => undefined,
        socketClosed: () => undefined,
      } as unknown as MarketplaceServers,
      { refuseUnlessNative: () => undefined } as unknown as MarketplaceService,
    );
    proxy.onApplicationBootstrap();
    desktop = createServer();
    desktop.on("upgrade", (req, socket, head) => upgrades.find(req.url)?.handle(req, socket, head));
    port = await listen(desktop);
  });

  afterEach(async () => {
    for (const ws of clients.splice(0)) ws.terminate();
    proxy.onModuleDestroy();
    for (const server of [desktop, appServer]) {
      server.closeAllConnections();
      await new Promise((resolve) => server.close(resolve));
    }
    jest.useRealTimers();
  });

  /** A tab's socket to the app's server: what it heard, and how the desktop answered its handshake. */
  const open = () => {
    const ws = new WebSocket(`ws://127.0.0.1:${port}/api/marketplace/apps/some-app/server/live`, {
      headers: { cookie: COOKIE, origin: DESKTOP },
    });
    clients.push(ws);
    ws.on("error", () => undefined);
    const heard: string[] = [];
    ws.on("message", (data: Buffer) => heard.push(data.toString()));
    const result = new Promise<string>((resolve) => {
      ws.once("open", () => resolve("open"));
      ws.once("unexpected-response", (_req, res) => resolve(`refused ${res.statusCode}`));
    });
    return { ws, heard, result };
  };

  const until = async (what: () => boolean) => {
    for (let i = 0; i < 300 && !what(); i++) await new Promise((r) => setTimeout(r, 10));
    expect(what()).toBe(true);
  };

  it("refuses a sign-in that ended while the app's server was slow to answer, and ends the app's connection", async () => {
    const tab = open();
    await asked;
    expect(openAtApp.size).toBe(1);

    signIns.delete(COOKIE);
    answer();

    await expect(tab.result).resolves.toBe("refused 401");
    await until(() => openAtApp.size === 0);
    expect(tab.heard).toEqual([]);
  });

  it("passes messages both ways for a sign-in that holds while the app's server is slow to answer", async () => {
    const tab = open();
    await asked;
    answer();

    await expect(tab.result).resolves.toBe("open");
    await until(() => tab.heard.length === 1);
    expect(tab.heard).toEqual(["hello from the app"]);
    tab.ws.send("hello from the tab");
    await until(() => atApp[0].heard.length === 1);
    expect(atApp[0].heard).toEqual(["hello from the tab"]);
  });

  it("closes an open socket with 4401 within 30 seconds of its sign-in's end, and the app's connection with it", async () => {
    const tab = open();
    await asked;
    answer();
    await expect(tab.result).resolves.toBe("open");
    const closed = once(tab.ws, "close");

    signIns.delete(COOKIE);
    jest.advanceTimersByTime(30_000);

    expect((await closed)[0]).toBe(4401);
    await until(() => openAtApp.size === 0);
  });
});
