process.env.DB_PATH = ":memory:";

import { Test } from "@nestjs/testing";
import type { INestApplication } from "@nestjs/common";
import type { Server } from "http";
import request from "supertest";
import { ConfigModule } from "../../config/config.module";
import { AppTokens } from "../app-identity/app-tokens";
import { APP_TOKEN_HEADER } from "../app-identity/app-identity.types";
import { IdentityTestModule, TEST_COOKIE } from "../identity/testing";
import { DesktopSessionsModule } from "./desktop-sessions.module";
import { DesktopSessions } from "./desktop-sessions.service";

const MINE = "desktop-of-tab-1";
const OTHER = "desktop-of-tab-2";

describe("DELETE /desktop-sessions/:id", () => {
  let app: INestApplication<Server>;
  let ended: string[];

  beforeEach(async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [ConfigModule, IdentityTestModule, DesktopSessionsModule],
    }).compile();
    app = moduleRef.createNestApplication({ logger: false });
    await app.init();
    ended = [];
    for (const id of [MINE, OTHER]) {
      app.get(DesktopSessions).shown(id, { kind: "shell", end: () => ended.push(id) });
    }
  });

  afterEach(() => app.close());

  const del = (id: string) => request(app.getHttpServer()).delete(`/desktop-sessions/${id}`);

  it("ends the desktop a signed-in tab names, and no other", async () => {
    await del(MINE).set("Cookie", TEST_COOKIE).expect(204);
    expect(ended).toEqual([MINE]);
    await del("desktop-never-was").set("Cookie", TEST_COOKIE).expect(204);
    expect(ended).toEqual([MINE]);
  });

  it("refuses a request with no sign-in", async () => {
    await del(MINE).expect(401);
    expect(ended).toEqual([]);
  });

  it("refuses a request another site's page makes", async () => {
    await del(MINE).set("Cookie", TEST_COOKIE).set("Origin", "https://other.example").expect(403);
    expect(ended).toEqual([]);
  });

  it("refuses an app, which may not end the desktop it runs in", async () => {
    const token = "ab".repeat(32);
    app.get(AppTokens).register(token, "sid_test-session", {
      appId: "notes",
      instanceId: "window-1",
      windowId: "window-1",
      groups: ["notes"],
    });
    const res = await del(MINE).set("Cookie", TEST_COOKIE).set(APP_TOKEN_HEADER, token).expect(403);
    expect((res.body as { code: string }).code).toBe("USER_ONLY");
    expect(ended).toEqual([]);
  });

  it("refuses what is no desktop's id", async () => {
    await del("..%2Fetc").set("Cookie", TEST_COOKIE).expect(400);
  });
});
