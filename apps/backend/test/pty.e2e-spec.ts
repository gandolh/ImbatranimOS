import { Test } from "@nestjs/testing";
import type { INestApplication } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import type { AddressInfo, Server } from "net";
import { WebSocket } from "ws";
import { PtyGateway } from "../src/modules/pty/pty.gateway";
import { FilesService } from "../src/modules/files/files.service";
import { LocalIdentityService } from "../src/modules/auth/ws-auth";
import { UpgradeRoutes } from "../src/upgrade-routes";
import { WaylandGateway } from "../src/modules/wayland/wayland.gateway";
import { DesktopSessions } from "../src/modules/desktop-sessions/desktop-sessions.service";

describe("PtyGateway (e2e)", () => {
  let app: INestApplication<Server>;
  let url: string;

  const fakeSession = {
    subject: "subject_owner",
    username: "owner",
    sid: "sid_good",
  };
  const identityMock = {
    onSignInsEnded: () => undefined,
    authenticate: (cookieHeader: string | undefined) =>
      cookieHeader?.includes("imb_session=good")
        ? Promise.resolve(fakeSession)
        : Promise.reject(new Error("session is not active")),
  };

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      providers: [
        PtyGateway,
        FilesService,
        DesktopSessions,
        UpgradeRoutes,
        { provide: LocalIdentityService, useValue: identityMock },
        { provide: WaylandGateway, useValue: { x11Display: () => null } },
        {
          provide: ConfigService,
          useValue: {
            get: (key: string) =>
              key === "FRONTEND_URL" ? "http://localhost:5173" : key === "DESKTOP_KEEP_HOURS" ? 24 : undefined,
          },
        },
      ],
    }).compile();

    app = moduleRef.createNestApplication();
    await app.listen(0);
    const addr = app.getHttpServer().address() as AddressInfo;
    url = `ws://127.0.0.1:${addr.port}/api/pty`;
  });

  afterAll(async () => {
    await app.close();
  });

  it("refuses an unauthenticated upgrade (no cookie)", async () => {
    const ws = new WebSocket(url);
    const status = await new Promise<number | string>((resolve) => {
      ws.on("unexpected-response", (_req, res) => resolve(res.statusCode ?? 0));
      ws.on("open", () => resolve("opened"));
      ws.on("error", (e) => resolve(String(e)));
    });
    ws.close();
    expect(status).toBe(401);
  });

  it("opens a real shell for an authenticated upgrade and echoes input", async () => {
    const ws = new WebSocket(url, { headers: { cookie: "imb_session=good" } });
    const output = await new Promise<string>((resolve, reject) => {
      let buf = "";
      const timer = setTimeout(() => reject(new Error(`no echo; got: ${buf}`)), 8000);
      ws.on("open", () => {
        ws.send(JSON.stringify({ type: "input", data: "echo IMBATRANIM_OK\r" }));
      });
      ws.on("message", (data) => {
        // eslint-disable-next-line @typescript-eslint/no-base-to-string
        buf += data.toString();
        if (buf.includes("IMBATRANIM_OK")) {
          clearTimeout(timer);
          resolve(buf);
        }
      });
      ws.on("error", reject);
    });
    ws.close();
    expect(output).toContain("IMBATRANIM_OK");
  }, 15000);

  it("runs two independent shells at once", async () => {
    async function shellPid(cookie: string): Promise<string> {
      const ws = new WebSocket(url, { headers: { cookie } });
      return new Promise((resolve, reject) => {
        let buf = "";
        const timer = setTimeout(() => reject(new Error("timeout")), 8000);
        ws.on("open", () => ws.send(JSON.stringify({ type: "input", data: "echo PID=$$\r" })));
        ws.on("message", (d) => {
          // eslint-disable-next-line @typescript-eslint/no-base-to-string
          buf += d.toString();
          const m = buf.match(/PID=(\d+)/);
          if (m) {
            clearTimeout(timer);
            ws.close();
            resolve(m[1]);
          }
        });
        ws.on("error", reject);
      });
    }
    const [a, b] = await Promise.all([shellPid("imb_session=good"), shellPid("imb_session=good")]);
    expect(a).not.toBe(b);
  }, 20000);

  it("keeps SETUP_TOKEN out of the shell's environment", async () => {
    const before = process.env.SETUP_TOKEN;
    process.env.SETUP_TOKEN = "e2e-secret-setup-token";
    try {
      const ws = new WebSocket(url, {
        headers: { cookie: "imb_session=good" },
      });
      const m = await new Promise<RegExpMatchArray>((resolve, reject) => {
        let buf = "";
        const timer = setTimeout(() => reject(new Error(`no output; got: ${buf}`)), 8000);
        ws.on("open", () =>
          ws.send(
            JSON.stringify({
              type: "input",
              data: `printf 'K=[%s] H=%s P=%s\\n' "$SETUP_TOKEN" "\${HOME:+set}" "\${PATH:+set}"\r`,
            }),
          ),
        );
        ws.on("message", (d) => {
          // eslint-disable-next-line @typescript-eslint/no-base-to-string
          buf += d.toString();
          const found = buf.match(/K=\[([^\]%]*)\] H=(\w+) P=(\w+)/);
          if (found) {
            clearTimeout(timer);
            ws.close();
            resolve(found);
          }
        });
        ws.on("error", reject);
      });
      expect(m[1]).toBe("");
      expect(m[2]).toBe("set");
      expect(m[3]).toBe("set");
      expect(process.env.SETUP_TOKEN).toBe("e2e-secret-setup-token");
    } finally {
      if (before === undefined) delete process.env.SETUP_TOKEN;
      else process.env.SETUP_TOKEN = before;
    }
  }, 15000);
});
