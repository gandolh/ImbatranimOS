process.env.DB_PATH = ":memory:";

import { NotFoundException, type INestApplication } from "@nestjs/common";
import { Test } from "@nestjs/testing";
import { once } from "events";
import { createServer, get, request, type IncomingMessage, type Server, type ServerResponse } from "http";
import type { AddressInfo } from "net";

import { ConfigModule } from "../../config/config.module";
import { DbModule } from "../../db/db.module";
import { IdentityTestModule, TEST_COOKIE } from "../identity/testing";
import { MarketplaceServers } from "./marketplace-servers.service";
import { MarketplaceUrlApps } from "./marketplace-url.service";
import { MarketplaceController } from "./marketplace.controller";
import { MarketplaceService } from "./marketplace.service";

const portOf = (server: Server) => (server.address() as AddressInfo).port;

async function until(done: () => boolean): Promise<void> {
  for (let i = 0; i < 200 && !done(); i++) await new Promise((resolve) => setTimeout(resolve, 10));
}

describe("the way to an app's own server", () => {
  let app: INestApplication<Server>;
  let appServer: Server;
  let appPort: number;
  /** The app's side of each request, in order. The test answers. */
  let asked: { req: IncomingMessage; res: ServerResponse; over: boolean }[];
  const logged: unknown[] = [];

  /** A browser's request for a path of the app's server. */
  const ask = (path: string) =>
    get({
      host: "127.0.0.1",
      port: portOf(app.getHttpServer()),
      path: `/api/marketplace/apps/sim/server/${path}`,
      headers: { cookie: TEST_COOKIE },
      agent: false,
    });
  const answered = async (request: ReturnType<typeof ask>) => {
    const [res] = (await once(request, "response")) as [IncomingMessage];
    let body = "";
    for await (const chunk of res) body += String(chunk);
    return { status: res.statusCode, type: res.headers["content-type"], cookie: res.headers["set-cookie"], body };
  };
  const connections = () =>
    new Promise<number>((resolve, reject) =>
      app.getHttpServer().getConnections((err, open) => (err ? reject(err) : resolve(open))),
    );

  beforeAll(async () => {
    appServer = createServer((req, res) => {
      const one = { req, res, over: false };
      res.once("close", () => (one.over = true));
      asked.push(one);
    });
    appServer.listen(0, "127.0.0.1");
    await once(appServer, "listening");
    appPort = portOf(appServer);
    const moduleRef = await Test.createTestingModule({
      imports: [ConfigModule, DbModule, IdentityTestModule],
      controllers: [MarketplaceController],
      providers: [
        { provide: MarketplaceService, useValue: { refuseUnlessNative: () => undefined } },
        { provide: MarketplaceServers, useValue: { portFor: () => appPort } },
        { provide: MarketplaceUrlApps, useValue: {} },
      ],
    }).compile();
    app = moduleRef.createNestApplication({
      logger: {
        log: () => undefined,
        warn: (...line: unknown[]) => logged.push(line),
        error: (...line: unknown[]) => logged.push(line),
      },
    });
    app.setGlobalPrefix("api");
    await app.listen(0, "127.0.0.1");
  });

  afterAll(async () => {
    app.getHttpServer().closeAllConnections();
    await app.close();
    appServer.closeAllConnections();
    appServer.close();
  });

  beforeEach(() => {
    asked = [];
    logged.length = 0;
  });

  it("passes the app's answer on, without the headers that are the desktop's", async () => {
    const browser = answered(ask("scores?top=3"));
    await until(() => asked.length === 1);
    expect(asked[0].req.url).toBe("/scores?top=3");
    expect(asked[0].req.headers.cookie).toBeUndefined();
    asked[0].res.writeHead(201, { "Content-Type": "text/x-scores", "Set-Cookie": "theirs=1" });
    asked[0].res.end("three scores");
    expect(await browser).toEqual({ status: 201, type: "text/x-scores", cookie: undefined, body: "three scores" });
  });

  it("goes on when the browser leaves before the app has answered, and ends the app's request", async () => {
    const browser = ask("slow");
    browser.on("error", () => undefined);
    await until(() => asked.length === 1);
    browser.destroy();
    let open = 1;
    for (let i = 0; i < 200 && open > 0; i++) {
      await new Promise((resolve) => setTimeout(resolve, 10));
      open = await connections();
    }
    expect(open).toBe(0);
    await until(() => asked[0].over);
    const ended = asked[0].over;
    asked[0].res.end("too late");

    const next = answered(ask("next"));
    await until(() => asked.length === 2);
    asked[1].res.end("here");
    expect(await next).toMatchObject({ status: 200, body: "here" });
    expect(ended).toBe(true);
    expect(logged).toEqual([]);
  });

  it("ends the app's request when the browser leaves in the middle of the answer", async () => {
    const browser = ask("stream");
    await until(() => asked.length === 1);
    asked[0].res.write("the first part");
    const [res] = (await once(browser, "response")) as [IncomingMessage];
    await once(res, "data");
    expect(asked[0].over).toBe(false);
    browser.on("error", () => undefined);
    res.on("error", () => undefined);
    browser.destroy();
    await until(() => asked[0].over);
    expect(asked[0].over).toBe(true);
    expect(logged).toEqual([]);
  });

  it("cuts the answer short when the app's server does, and says 502 when nobody listens there", async () => {
    const browser = ask("broken");
    await until(() => asked.length === 1);
    asked[0].res.writeHead(200, { "Content-Length": "100" });
    asked[0].res.write("the first part");
    const [res] = (await once(browser, "response")) as [IncomingMessage];
    const ended = once(res, "error");
    res.resume();
    asked[0].res.destroy();
    expect(((await ended) as [Error & { code: string }])[0].code).toBe("ECONNRESET");

    const nobody = createServer().listen(0, "127.0.0.1");
    await once(nobody, "listening");
    appPort = portOf(nobody);
    nobody.close();
    await once(nobody, "close");
    expect(await answered(ask("health"))).toMatchObject({
      status: 502,
      body: JSON.stringify({ statusCode: 502, message: "The app server did not answer" }),
    });
    appPort = portOf(appServer);
    expect(logged).toEqual([]);
  });
});

describe("the way to end the row of a failed install", () => {
  let app: INestApplication<Server>;
  const failures = new Set(["sim", "tides"]);
  const dismissFailure = (id: string) => {
    if (!failures.delete(id)) throw new NotFoundException();
  };

  const dismiss = async (id: string, headers: Record<string, string>) => {
    const { port } = app.getHttpServer().address() as AddressInfo;
    const path = `/api/marketplace/apps/${id}/failure`;
    const asked = request({ host: "127.0.0.1", port, path, method: "DELETE", headers, agent: false }).end();
    const [res] = (await once(asked, "response")) as [IncomingMessage];
    res.resume();
    return res.statusCode;
  };

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [ConfigModule, DbModule, IdentityTestModule],
      controllers: [MarketplaceController],
      providers: [
        { provide: MarketplaceService, useValue: { dismissFailure } },
        { provide: MarketplaceServers, useValue: {} },
        { provide: MarketplaceUrlApps, useValue: {} },
      ],
    }).compile();
    app = moduleRef.createNestApplication({ logger: false });
    app.setGlobalPrefix("api");
    await app.listen(0, "127.0.0.1");
  });

  afterAll(() => app.close());

  it("asks for a sign-in, forgets the failure of the app that is named, and says 404 when there is none", async () => {
    expect(await dismiss("sim", {})).toBe(401);
    expect([...failures]).toEqual(["sim", "tides"]);
    expect(await dismiss("sim", { cookie: TEST_COOKIE })).toBe(204);
    expect([...failures]).toEqual(["tides"]);
    expect(await dismiss("sim", { cookie: TEST_COOKIE })).toBe(404);
  });
});
