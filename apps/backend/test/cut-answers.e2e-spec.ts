import { Global, Module } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { Test } from "@nestjs/testing";
import type { NestExpressApplication } from "@nestjs/platform-express";
import { subscribe, unsubscribe } from "diagnostics_channel";
import { mkdirSync, mkdtempSync, promises as fs, readdirSync, readlinkSync, rmSync, writeFileSync } from "fs";
import { get, type Server, type ServerResponse } from "http";
import { connect, type AddressInfo } from "net";
import { tmpdir } from "os";
import { join } from "path";

import { DbModule } from "../src/db/db.module";
import { BrowserProxyServer } from "../src/modules/browser/browser-proxy.server";
import { FilesModule } from "../src/modules/files/files.module";
import { IdentityTestModule, TEST_COOKIE } from "../src/modules/identity/testing";
import { LinuxAppUpdatesService } from "../src/modules/linux-apps/linux-app-updates.service";
import { LinuxAppsController } from "../src/modules/linux-apps/linux-apps.controller";
import { LinuxAppsService } from "../src/modules/linux-apps/linux-apps.service";
import { MarketplaceServers } from "../src/modules/marketplace/marketplace-servers.service";
import { MarketplaceUrlApps } from "../src/modules/marketplace/marketplace-url.service";
import { MarketplaceController } from "../src/modules/marketplace/marketplace.controller";
import { MarketplaceService } from "../src/modules/marketplace/marketplace.service";
import { SessionApps } from "../src/modules/wayland/session-apps";
import { WaylandGateway } from "../src/modules/wayland/wayland.gateway";
import { precompressedAssets } from "../src/static-assets";

const home = mkdtempSync(join(tmpdir(), "cut-answers-"));
process.env.FILES_ROOT = home;

/** More than the sockets' own buffers hold, so an answer nobody reads can't end by itself. */
const SIZE = 16 * 1024 * 1024;
const sent = join(home, "big.bin");
const assets = join(home, "site", "assets");

jest.mock("../src/modules/browser/proxy-assets", () => ({
  proxyAssets: () => new Map([["/big.js", { file: sent, type: "text/javascript" }]]),
}));

const values: Record<string, unknown> = {
  DB_PATH: ":memory:",
  FRONTEND_URL: "http://localhost:5173",
  BROWSER_PROXY_PORT: 0,
};

@Global()
@Module({
  providers: [{ provide: ConfigService, useValue: { get: (key: string) => values[key] } }],
  exports: [ConfigService],
})
class TestConfig {}

/** How many of this process's open files are the one the routes send. */
function openFiles(): number {
  return readdirSync("/proc/self/fd").filter((fd) => {
    try {
      return [sent, join(assets, "main-abc.js.br")].includes(readlinkSync(`/proc/self/fd/${fd}`));
    } catch {
      return false;
    }
  }).length;
}

async function until(done: () => boolean): Promise<void> {
  for (let i = 0; i < 300 && !done(); i++) await new Promise((resolve) => setTimeout(resolve, 10));
}

type Leaves = "at once" | "after the first bytes";

/** A browser that asks for a path and closes the connection before it has the whole answer. */
function cut(port: number, path: string, headers: string[], leaves: Leaves): Promise<void> {
  return new Promise((resolve, reject) => {
    const socket = connect(port, "127.0.0.1", () => {
      socket.write([`GET ${path} HTTP/1.1`, "Host: 127.0.0.1", ...headers, "", ""].join("\r\n"), () => {
        if (leaves === "at once") socket.destroy();
      });
    });
    if (leaves === "after the first bytes") socket.once("data", () => socket.destroy());
    socket.once("close", () => resolve());
    socket.once("error", reject);
  });
}

function wholeLength(port: number, path: string, headers: string[]): Promise<number> {
  return new Promise((resolve, reject) => {
    const pairs = headers.map((line) => line.split(": ") as [string, string]);
    get({ host: "127.0.0.1", port, path, headers: Object.fromEntries(pairs), agent: false }, (res) => {
      let length = 0;
      res.on("data", (chunk: Buffer) => (length += chunk.length));
      res.on("end", () => resolve(length));
      res.on("error", reject);
    }).on("error", reject);
  });
}

describe("answers cut by the browser (e2e)", () => {
  let app: NestExpressApplication;
  let ports: { desktop: number; proxy: number };
  /** Requests a server here has seen, and how many of their answers are over. */
  let seen: number;
  let over: number;
  const logged: unknown[] = [];

  const count = (message: unknown) => {
    seen++;
    (message as { response: ServerResponse }).response.once("close", () => over++);
  };

  beforeAll(async () => {
    writeFileSync(sent, Buffer.alloc(SIZE, "x"));
    mkdirSync(assets, { recursive: true });
    writeFileSync(join(assets, "main-abc.js"), "the script itself");
    writeFileSync(join(assets, "main-abc.js.br"), Buffer.alloc(SIZE, "x"));

    const moduleRef = await Test.createTestingModule({
      imports: [TestConfig, DbModule, IdentityTestModule, FilesModule],
      controllers: [MarketplaceController, LinuxAppsController],
      providers: [
        BrowserProxyServer,
        { provide: MarketplaceService, useValue: { servedFile: async () => (await fs.stat(sent), sent) } },
        { provide: MarketplaceServers, useValue: {} },
        { provide: MarketplaceUrlApps, useValue: {} },
        {
          provide: LinuxAppsService,
          useValue: { themeIcon: async () => ({ file: await fs.open(sent), type: "image/png" }) },
        },
        { provide: LinuxAppUpdatesService, useValue: {} },
        { provide: SessionApps, useValue: {} },
        { provide: WaylandGateway, useValue: {} },
      ],
    }).compile();
    app = moduleRef.createNestApplication<NestExpressApplication>({
      logger: {
        log: () => undefined,
        warn: (...line: unknown[]) => logged.push(line),
        error: (...line: unknown[]) => logged.push(line),
      },
    });
    app.use(precompressedAssets(join(home, "site")));
    app.setGlobalPrefix("api");
    await app.listen(0, "127.0.0.1");
    const server = app.getHttpServer() as Server;
    ports = {
      desktop: (server.address() as AddressInfo).port,
      proxy: Number(app.get(BrowserProxyServer).boundPort()),
    };
    subscribe("http.server.request.start", count);
  });

  afterAll(async () => {
    unsubscribe("http.server.request.start", count);
    await app.close();
    rmSync(home, { recursive: true, force: true });
  });

  beforeEach(() => {
    seen = 0;
    over = 0;
    logged.length = 0;
  });

  const session = `Cookie: ${TEST_COOKIE}`;
  const routes: [string, keyof typeof ports, string, string[], number][] = [
    ["a download", "desktop", "/api/files/download?root=home&path=big.bin", [session], SIZE],
    ["a range", "desktop", "/api/files/download?root=home&path=big.bin", [session, "Range: bytes=1-"], SIZE - 1],
    ["an app's file", "desktop", "/api/marketplace/apps/demo/b/b1/big.wasm", [session], SIZE],
    ["a compressed file of the desktop", "desktop", "/assets/main-abc.js", ["Accept-Encoding: br"], SIZE],
    ["an icon", "desktop", "/api/linux-apps/theme-icon?theme=Flat&names=big", [session], SIZE],
    ["a file of the Browser", "proxy", "/big.js", [], SIZE],
  ];
  const cases = routes.flatMap((route) =>
    (["at once", "after the first bytes"] as const).map((leaves) => [route[0], leaves, route] as const),
  );

  it.each(cases)(
    "%s: no file stays open when 50 browsers leave %s",
    async (_name, leaves, route) => {
      const [, server, path, headers, length] = route;
      const before = openFiles();
      await Promise.all(Array.from({ length: 50 }, () => cut(ports[server], path, headers, leaves)));
      await until(() => over === 50);
      expect({ seen, over }).toEqual({ seen: 50, over: 50 });

      // The next browser gets all of it, by when the route has dealt with those before.
      await expect(wholeLength(ports[server], path, headers)).resolves.toBe(length);
      await until(() => openFiles() === before);
      expect(openFiles()).toBe(before);
      expect(logged).toEqual([]);
    },
    20_000,
  );
});
