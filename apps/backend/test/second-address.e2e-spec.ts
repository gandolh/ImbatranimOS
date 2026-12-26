import { Global, Module, ValidationPipe, type INestApplication } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { Test } from "@nestjs/testing";
import { mkdtempSync, rmSync } from "fs";
import type { Server } from "http";
import type { AddressInfo } from "net";
import { tmpdir } from "os";
import { join } from "path";
import request from "supertest";
import WebSocket from "ws";

import { envSchema } from "../src/config/env.schema";
import { DbModule } from "../src/db/db.module";
import { required } from "../src/lib/required";
import { BrowserModule } from "../src/modules/browser/browser.module";
import { BrowserProxyServer } from "../src/modules/browser/browser-proxy.server";
import { IdentityModule } from "../src/modules/identity/identity.module";
import { MarketplaceModule } from "../src/modules/marketplace/marketplace.module";
import { PtyModule } from "../src/modules/pty/pty.module";
import { WaylandHostService } from "../src/modules/wayland/wayland-host.service";
import { UpgradeRoutesModule } from "../src/upgrade-routes";

const MAIN = "https://os.example.com";
const MAIN_PROXY = "https://web.example.com";
const SECOND = "https://desk.example.ts.net";
const SECOND_PROXY = "https://desk.example.ts.net:8443";
/** Named in the setting without a proxy of its own. */
const NO_BROWSER = "https://quiet.example.net";
const UNKNOWN = "https://other.example.org";
const PASSWORD = "correct horse battery";
const WITH_REAL_HASHING_MS = 20_000;

const hostOf = (origin: string) => origin.slice("https://".length);

interface Machine {
  app: INestApplication<Server>;
  http: ReturnType<typeof request>;
  /** The desktop's port and the Browser proxy's, on 127.0.0.1. */
  port: number;
  proxyPort: number;
  cookie: string;
  signInCookie: string;
  close(): Promise<void>;
}

async function boot(extraAddresses: string | undefined): Promise<Machine> {
  const home = mkdtempSync(join(tmpdir(), "imb-second-address-"));
  const before = process.env.FILES_ROOT;
  process.env.FILES_ROOT = home;
  const values: Record<string, unknown> = {
    ...envSchema.parse({
      DB_PATH: ":memory:",
      FRONTEND_URL: MAIN,
      BROWSER_PROXY_PORT: "8081",
      BROWSER_PROXY_ORIGIN: MAIN_PROXY,
      EXTRA_ADDRESSES: extraAddresses,
      MARKETPLACE_DIR: join(home, "catalog"),
    }),
    BROWSER_PROXY_PORT: 0,
  };

  @Global()
  @Module({
    providers: [{ provide: ConfigService, useValue: { get: (key: string) => values[key] } }],
    exports: [ConfigService],
  })
  class TestConfig {}

  const moduleRef = await Test.createTestingModule({
    imports: [TestConfig, DbModule, IdentityModule, UpgradeRoutesModule, PtyModule, MarketplaceModule, BrowserModule],
  })
    .overrideProvider(WaylandHostService)
    .useValue({ open: () => null, close: () => undefined, send: () => undefined })
    .compile();
  const app = moduleRef.createNestApplication<INestApplication<Server>>({ logger: false });
  app.setGlobalPrefix("api");
  app.useGlobalPipes(new ValidationPipe({ whitelist: true, transform: true }));
  await app.listen(0);
  const http = request(app.getHttpServer());
  await http.post("/api/identity/local/setup").send({ username: "Ana", password: PASSWORD }).expect(204);
  const signedIn = await http
    .post("/api/identity/local/sign-in")
    .set("Host", hostOf(SECOND))
    .set("Origin", SECOND)
    .send({ password: PASSWORD })
    .expect(204);
  const signInCookie = required(
    [signedIn.headers["set-cookie"]].flat().find((c) => c?.startsWith("imb_session=")),
    "the session's cookie",
  );
  return {
    app,
    http,
    port: (app.getHttpServer().address() as AddressInfo).port,
    proxyPort: required(app.get(BrowserProxyServer).boundPort(), "the Browser proxy's port"),
    cookie: signInCookie.split(";")[0],
    signInCookie,
    close: async () => {
      await app.close();
      rmSync(home, { recursive: true, force: true });
      if (before === undefined) delete process.env.FILES_ROOT;
      else process.env.FILES_ROOT = before;
    },
  };
}

/** 101 when the socket opens, else the status it was refused with. */
function upgrade(port: number, path: string, headers: Record<string, string>): Promise<number> {
  return new Promise((resolve) => {
    const ws = new WebSocket(`ws://127.0.0.1:${port}${path}`, { headers });
    ws.on("open", () => {
      ws.close();
      resolve(101);
    });
    ws.on("unexpected-response", (_req, res) => resolve(res.statusCode ?? 0));
    ws.on("error", () => resolve(0));
  });
}

/** Every header of a response but the ones that name the moment, the connection or the file's size and time. */
function lastingHeaders(headers: Record<string, unknown>): Record<string, unknown> {
  const rest = { ...headers };
  for (const name of ["date", "connection", "keep-alive", "etag", "content-length"]) delete rest[name];
  return rest;
}

const HOST_PAGE_HEADERS = {
  "x-content-type-options": "nosniff",
  "referrer-policy": "no-referrer",
  "cross-origin-opener-policy": "same-origin",
  "cross-origin-embedder-policy": "require-corp",
  "cross-origin-resource-policy": "cross-origin",
  "cache-control": "no-cache",
  "content-type": "text/html; charset=utf-8",
  "content-security-policy":
    "default-src 'self'; script-src 'self' 'unsafe-eval' 'wasm-unsafe-eval'; style-src 'self' 'unsafe-inline'; " +
    "img-src 'self' data: blob:; object-src 'none'; base-uri 'none'; form-action 'none'; frame-ancestors https://os.example.com",
};

describe("a desktop with a second address (e2e)", () => {
  let machine: Machine;
  const proxy = () => request(`http://127.0.0.1:${machine.proxyPort}`);

  beforeAll(async () => {
    machine = await boot(`${SECOND}|${SECOND_PROXY}, ${NO_BROWSER}`);
  }, WITH_REAL_HASHING_MS);
  afterAll(() => machine.close());

  describe("asks for the page's own host at every address", () => {
    it.each([
      ["a change", 204, 403],
      ["the Terminal", 101, 401],
      ["the Linux windows", 101, 401],
      ["the Marketplace's proxy", 503, 401],
    ])("%s", async (what, allowed, refused) => {
      const ask = async (host: string, origin: string) => {
        const headers = { Host: hostOf(host), Origin: origin, Cookie: machine.cookie };
        if (what === "a change") {
          const res = await machine.http.put("/api/browser/profile").set(headers).send({ jar: "{}" });
          return res.status;
        }
        const paths: Record<string, string> = {
          "the Terminal": "/api/pty",
          "the Linux windows": "/api/wayland?session=abcdefghijklmnop&width=1000&height=700",
          "the Marketplace's proxy": "/api/marketplace/apps/no-such-app/server/",
        };
        return upgrade(machine.port, paths[what], headers);
      };
      expect(await ask(SECOND, SECOND)).toBe(allowed);
      expect(await ask(UNKNOWN, UNKNOWN)).toBe(allowed);
      expect(await ask(SECOND, UNKNOWN)).toBe(refused);
      expect(await ask(UNKNOWN, SECOND)).toBe(refused);
      expect(await ask(SECOND, SECOND_PROXY)).toBe(refused);
      expect(await ask(MAIN, SECOND)).toBe(refused);
    });
  });

  it("gives the session's cookie to the address that signed in, and to no other", () => {
    expect(machine.signInCookie).toMatch(/HttpOnly/i);
    expect(machine.signInCookie).toMatch(/SameSite=Lax/i);
    expect(machine.signInCookie).not.toMatch(/Domain/i);
  });

  it("names the Browser's proxy of the address asked, and the main one's to a host it doesn't know", async () => {
    const originAt = async (host: string) =>
      (await machine.http.get("/api/browser/config").set("Cookie", machine.cookie).set("Host", host).expect(200))
        .body as {
        origin: string | null;
      };
    expect(await originAt("os.example.com")).toEqual({ origin: MAIN_PROXY });
    expect(await originAt("desk.example.ts.net")).toEqual({ origin: SECOND_PROXY });
    expect(await originAt("DESK.example.ts.net:443")).toEqual({ origin: SECOND_PROXY });
    expect(await originAt("quiet.example.net")).toEqual({ origin: null });
    expect(await originAt("other.example.org")).toEqual({ origin: MAIN_PROXY });
    expect(await originAt("desk.example.ts.net:8080")).toEqual({ origin: MAIN_PROXY });
  });

  it("lets each proxy be framed by its own desktop and by no other", async () => {
    const framedBy = async (host: string) => {
      const res = await proxy().get("/host.html").set("Host", host).expect(200);
      const again = await proxy()
        .get("/host.html")
        .set("Host", host)
        .set("If-None-Match", res.headers["etag"])
        .expect(304);
      expect(again.headers["content-security-policy"]).toBe(res.headers["content-security-policy"]);
      return /frame-ancestors (.*)$/.exec(res.headers["content-security-policy"])?.[1];
    };
    expect(await framedBy("web.example.com")).toBe(MAIN);
    expect(await framedBy("desk.example.ts.net:8443")).toBe(SECOND);
    expect(await framedBy("other.example.org")).toBe(MAIN);
    expect(await framedBy("desk.example.ts.net")).toBe(MAIN);
  });

  it("opens the Browser's relay to each proxy's own pages and to nobody else's", async () => {
    const relay = (host: string, origin: string, cookie = machine.cookie) =>
      upgrade(machine.proxyPort, "/wisp/", { Host: hostOf(host), Origin: origin, Cookie: cookie });
    expect(await relay(MAIN_PROXY, MAIN_PROXY)).toBe(101);
    expect(await relay(SECOND_PROXY, SECOND_PROXY)).toBe(101);
    expect(await relay(SECOND_PROXY, SECOND)).toBe(401);
    expect(await relay(SECOND_PROXY, MAIN_PROXY)).toBe(401);
    expect(await relay(MAIN_PROXY, SECOND_PROXY)).toBe(401);
    expect(await relay(UNKNOWN, UNKNOWN)).toBe(401);
    expect(await relay(SECOND_PROXY, SECOND_PROXY, "imb_session=forged")).toBe(401);
  });

  it("gives nothing to a request that says who sends it in Tailscale's headers", async () => {
    const said = {
      "Tailscale-User-Login": "ana@example.com",
      "Tailscale-User-Name": "Ana",
      "Tailscale-App-Capabilities": '{"example.com/cap/all":[{"role":"owner"}]}',
    };
    const at = (path: string, headers: Record<string, string>) =>
      machine.http.get(path).set({ Host: hostOf(SECOND), ...headers });

    expect((await at("/api/browser/config", said)).status).toBe(401);
    expect((await at("/api/me", said)).status).toBe(401);
    expect(await upgrade(machine.port, "/api/pty", { Host: hostOf(SECOND), Origin: SECOND, ...said })).toBe(401);
    for (const path of ["/api/identity", "/api/browser/config", "/api/me"]) {
      const cookie = { Cookie: machine.cookie };
      const [plain, withThem] = [await at(path, cookie), await at(path, { ...cookie, ...said })];
      expect(plain.status).toBe(200);
      expect(withThem.status).toBe(200);
      expect(withThem.body).toEqual(plain.body);
      expect(lastingHeaders(withThem.headers)).toEqual(lastingHeaders(plain.headers));
    }
  });
});

describe("a desktop with one address (e2e)", () => {
  let machine: Machine;
  beforeAll(async () => {
    machine = await boot(undefined);
  }, WITH_REAL_HASHING_MS);
  afterAll(() => machine.close());

  it("answers every host as it did, header for header", async () => {
    for (const host of ["web.example.com", "desk.example.ts.net:8443", "other.example.org"]) {
      const res = await request(`http://127.0.0.1:${machine.proxyPort}`)
        .get("/host.html")
        .set("Host", host)
        .expect(200);
      expect(lastingHeaders(res.headers)).toEqual(HOST_PAGE_HEADERS);
    }
    for (const host of ["os.example.com", "desk.example.ts.net", "other.example.org"]) {
      const res = await machine.http
        .get("/api/browser/config")
        .set("Cookie", machine.cookie)
        .set("Host", host)
        .expect(200);
      expect(res.body).toEqual({ origin: MAIN_PROXY });
    }
  });
});
