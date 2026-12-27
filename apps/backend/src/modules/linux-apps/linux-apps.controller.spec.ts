process.env.DB_PATH = ":memory:";

import { Test, type TestingModule } from "@nestjs/testing";
import type { INestApplication } from "@nestjs/common";
import type { Response } from "express";
import { mkdirSync, mkdtempSync, readdirSync, readlinkSync, realpathSync, rmSync, writeFileSync } from "fs";
import { IncomingMessage, ServerResponse, type Server } from "http";
import { Socket } from "net";
import { tmpdir } from "os";
import { join } from "path";
import request from "supertest";
import { ConfigModule } from "../../config/config.module";
import { DbModule } from "../../db/db.module";
import { IdentityTestModule, TEST_COOKIE } from "../identity/testing";
import { SessionApps } from "../wayland/session-apps";
import { WaylandGateway } from "../wayland/wayland.gateway";
import { LinuxAppUpdatesService } from "./linux-app-updates.service";
import { LinuxAppsController } from "./linux-apps.controller";
import { LinuxAppsService } from "./linux-apps.service";
import { SessionBusService } from "./session-bus.service";

const ICON_HEADERS = {
  "x-content-type-options": "nosniff",
  "content-security-policy": "default-src 'none'; style-src 'unsafe-inline'; sandbox",
  "cache-control": "private, max-age=300",
};

describe("Icon routes", () => {
  let app: INestApplication<Server>;
  let http: ReturnType<typeof request>;
  let store: string;

  const get = (path: string) => http.get(`/linux-apps/${path}`).set("Cookie", TEST_COOKIE);

  beforeAll(async () => {
    store = mkdtempSync(join(tmpdir(), "icon-routes-"));
    const share = join(store, "profile", "share");
    mkdirSync(join(share, "icons", "Flat", "128"), { recursive: true });
    mkdirSync(join(share, "icons", "hicolor", "128x128", "apps"), { recursive: true });
    mkdirSync(join(share, "applications"));
    writeFileSync(
      join(share, "icons", "Flat", "index.theme"),
      "[Icon Theme]\nName=Flat icons\nDirectories=128\n[128]\nSize=128\n",
    );
    writeFileSync(join(share, "icons", "Flat", "128", "web-browser.svg"), "<svg>browser</svg>");
    writeFileSync(join(share, "icons", "Flat", "128", "notepad++.png"), "png");
    writeFileSync(join(share, "icons", "Flat", "128", "firefox.svg"), "<svg>themed</svg>");
    writeFileSync(join(share, "icons", "hicolor", "128x128", "apps", "firefox.png"), "own");
    // "Sized" draws a file type at each of the route's sizes, and an app has the same name in the folder listed first.
    const sized = join(share, "icons", "Sized");
    mkdirSync(join(sized, "apps"), { recursive: true });
    writeFileSync(join(sized, "apps", "application-pdf.svg"), "<svg>app</svg>");
    const sizes = [16, 24, 32, 48, 128];
    for (const size of sizes) {
      mkdirSync(join(sized, `mimes-${size}`));
      writeFileSync(join(sized, `mimes-${size}`, "application-pdf.svg"), `<svg>document ${size}</svg>`);
      writeFileSync(join(sized, `mimes-${size}`, "text-plain.svg"), `<svg>text ${size}</svg>`);
    }
    writeFileSync(
      join(sized, "index.theme"),
      `[Icon Theme]\nName=Sized icons\nHidden=true\nDirectories=apps,${sizes.map((s) => `mimes-${s}`).join(",")}\n` +
        "[apps]\nSize=64\nType=Scalable\nMinSize=16\nMaxSize=512\nContext=Applications\n" +
        sizes.map((s) => `[mimes-${s}]\nSize=${s}\nType=Fixed\nContext=MimeTypes\n`).join(""),
    );
    writeFileSync(
      join(share, "applications", "firefox.desktop"),
      "[Desktop Entry]\nType=Application\nName=Firefox\nExec=firefox\nIcon=firefox\n",
    );

    const module: TestingModule = await Test.createTestingModule({
      imports: [ConfigModule, DbModule, IdentityTestModule],
      controllers: [LinuxAppsController],
      providers: [
        LinuxAppsService,
        SessionApps,
        { provide: LinuxAppUpdatesService, useValue: {} },
        { provide: WaylandGateway, useValue: {} },
        { provide: SessionBusService, useValue: {} },
      ],
    }).compile();
    module.get(LinuxAppsService).paths = {
      indexDir: join(store, "index"),
      pinFile: join(store, "pin.env"),
      profile: join(store, "profile"),
      cacheDir: join(store, "cache"),
      store,
      xwaylandProfile: join(store, "xwayland"),
    };
    app = module.createNestApplication();
    await app.init();
    http = request(app.getHttpServer());
  });

  afterAll(async () => {
    await app.close();
    rmSync(store, { recursive: true, force: true });
  });

  it("refuse a request with no session", async () => {
    await http.get("/linux-apps/icon-themes").expect(401);
    await http.get("/linux-apps/theme-icon?theme=Flat&names=web-browser").expect(401);
  });

  it("list the installed themes", async () => {
    const res = await get("icon-themes").expect(200);
    expect(res.body).toEqual([{ id: "Flat", name: "Flat icons" }]);
  });

  it("answer the first icon the theme has, with headers that let it run nothing", async () => {
    const svg = await get("theme-icon?theme=Flat&names=browser,web-browser,firefox").expect(200);
    expect(svg.headers).toMatchObject({ ...ICON_HEADERS, "content-type": "image/svg+xml" });
    expect((svg.body as Buffer).toString()).toBe("<svg>browser</svg>");
    const png = await get("theme-icon?theme=Flat&names=notepad%2B%2B").expect(200);
    expect(png.headers).toMatchObject({ ...ICON_HEADERS, "content-type": "image/png" });
  });

  it("answer 404 for a name, a theme or a request that finds nothing", async () => {
    await get("theme-icon?theme=Flat&names=imbatranim-paint").expect(404);
    await get("theme-icon?theme=NotInstalled&names=web-browser").expect(404);
    await get("theme-icon?theme=Flat&names=..%2F128%2Fweb-browser").expect(404);
    await get("theme-icon?theme=Flat").expect(404);
    await get("theme-icon?theme=Flat&theme=Flat&names=web-browser").expect(404);
  });

  const body = async (query: string) =>
    ((await get(`theme-icon?theme=Sized&${query}`).expect(200)).body as Buffer).toString();

  it("answer an icon at 128 and an app's before a document when size and kind are left out", async () => {
    expect(await body("names=text-plain")).toBe("<svg>text 128</svg>");
    expect(await body("names=application-pdf")).toBe("<svg>app</svg>");
  });

  it("answer the drawing for each size the desktop asks for", async () => {
    for (const size of [16, 24, 32, 48, 128])
      expect(await body(`names=text-plain&size=${size}`)).toBe(`<svg>text ${size}</svg>`);
  });

  it("answer the document for a file, and the app when kind says so", async () => {
    expect(await body("names=application-pdf&kind=file&size=16")).toBe("<svg>document 16</svg>");
    expect(await body("names=application-pdf&kind=file")).toBe("<svg>document 128</svg>");
    expect(await body("names=application-pdf&kind=app&size=16")).toBe("<svg>app</svg>");
  });

  it("refuse any other size or kind", async () => {
    for (const odd of [
      "size=20",
      "size=",
      "size=0",
      "size=016",
      "size=16.0",
      "size=16&size=24",
      "kind=",
      "kind=folder",
    ])
      await get(`theme-icon?theme=Sized&names=text-plain&${odd}`).expect(400);
  });

  it("close the icon's file when the browser left before the answer", async () => {
    const icon = realpathSync(join(store, "profile", "share", "icons", "Flat", "128", "web-browser.svg"));
    const isOpen = () =>
      readdirSync("/proc/self/fd").some((fd) => {
        try {
          return readlinkSync(`/proc/self/fd/${fd}`) === icon;
        } catch {
          return false;
        }
      });
    const gone = new ServerResponse(new IncomingMessage(new Socket()));
    gone.destroy();
    await app.get(LinuxAppsController).themeIcon(gone as Response, "Flat", "web-browser");
    for (let i = 0; i < 200 && isOpen(); i++) await new Promise((r) => setTimeout(r, 10));
    expect(isOpen()).toBe(false);
  });

  it("give a launcher the theme's icon when the desktop names one, else its own", async () => {
    const own = await get("launchers/firefox/icon").expect(200);
    expect(own.headers).toMatchObject({ ...ICON_HEADERS, "content-type": "image/png" });
    expect((own.body as Buffer).toString()).toBe("own");
    const themed = await get("launchers/firefox/icon?theme=Flat").expect(200);
    expect((themed.body as Buffer).toString()).toBe("<svg>themed</svg>");
    const odd = await get("launchers/firefox/icon?theme=Flat&theme=x").expect(200);
    expect((odd.body as Buffer).toString()).toBe("own");
  });
});
