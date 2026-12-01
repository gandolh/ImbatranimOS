process.env.DB_PATH = ":memory:";

import { Test, type TestingModule } from "@nestjs/testing";
import { type INestApplication, ValidationPipe } from "@nestjs/common";
import type { Server } from "http";
import request from "supertest";
import { AppModule } from "./../src/app.module";
import { EMBEDDER_POLICY, securityHeaders } from "../src/security-headers";

describe("Security hardening (e2e)", () => {
  let app: INestApplication<Server>;
  let http: ReturnType<typeof request>;

  beforeAll(async () => {
    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    app = moduleFixture.createNestApplication();
    app.use(securityHeaders);
    app.setGlobalPrefix("api");
    app.useGlobalPipes(new ValidationPipe({ whitelist: true, transform: true }));
    app
      .getHttpAdapter()
      .get("/health", (_req: unknown, res: { json: (d: unknown) => void }) => res.json({ status: "ok" }));
    await app.init();
    http = request(app.getHttpServer());
  });

  afterAll(async () => {
    await app.close();
  });

  describe("security headers", () => {
    it("sets nosniff / frame-deny / referrer / CSP on responses", async () => {
      const res = await http.get("/health").expect(200);
      expect(res.headers["x-content-type-options"]).toBe("nosniff");
      expect(res.headers["x-frame-options"]).toBe("DENY");
      expect(res.headers["referrer-policy"]).toBe("no-referrer");
      const csp = res.headers["content-security-policy"];
      expect(csp).toContain("default-src 'self'");
      expect(csp).toContain("frame-ancestors 'none'");
      expect(csp).not.toContain("fonts.googleapis.com");
      expect(csp).not.toContain("fonts.gstatic.com");
      expect(csp).toContain("font-src 'self'");
      expect(csp).toMatch(/style-src 'self' 'unsafe-inline'(;|$)/);
      expect(csp).toContain("connect-src");
      expect(csp).toMatch(/connect-src 'self'(;|$)/);
      expect(csp).not.toMatch(/connect-src[^;]*\bwss?:/);
    });

    it("makes the desktop cross-origin isolated, and lets its scripts compile WASM", async () => {
      const res = await http.get("/health").expect(200);
      expect(res.headers["cross-origin-opener-policy"]).toBe("same-origin");
      expect(res.headers["cross-origin-embedder-policy"]).toBe(EMBEDDER_POLICY);
      expect(res.headers["content-security-policy"]).toContain("script-src 'self' 'wasm-unsafe-eval';");
    });

    it("does NOT set HSTS in-app (that is the reverse proxy job)", async () => {
      const res = await http.get("/health").expect(200);
      expect(res.headers["strict-transport-security"]).toBeUndefined();
    });
  });

  describe("auth surface edges", () => {
    it("rejects a HEAD request to a protected route (guard runs on HEAD)", async () => {
      await http.head("/api/sticky-notes").expect(401);
    });

    it("returns 404 (not the SPA / not 401) for an unknown /api path", async () => {
      await http.get("/api/nope/not/a/route").expect(404);
    });

    it("serves the public /health handler without a session", async () => {
      const res = await http.get("/health").expect(200);
      expect(res.body).toEqual({ status: "ok" });
    });

    it("keeps /health free of the api guard even with a bogus cookie", async () => {
      await http.get("/health").set("Cookie", "imb_session=garbage").expect(200);
    });
  });
});
