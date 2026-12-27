process.env.DB_PATH = ":memory:";

import { Test } from "@nestjs/testing";
import { ValidationPipe, type INestApplication } from "@nestjs/common";
import { json } from "express";
import type { Server } from "http";
import request from "supertest";
import { ConfigModule } from "../../config/config.module";
import { DbModule } from "../../db/db.module";
import { AppTokens } from "../app-identity/app-tokens";
import { APP_TOKEN_HEADER } from "../app-identity/app-identity.types";
import { type FakeIdentityService, IdentityTestModule, TEST_COOKIE } from "../identity/testing";
import { LocalIdentityService } from "../local-identity/local-identity.service";
import { DesktopSessionsModule } from "./desktop-sessions.module";
import { DesktopSessions } from "./desktop-sessions.service";

const MINE = "desktop-of-tab-1";
const OTHER = "desktop-of-tab-2";

describe("/desktop-sessions", () => {
  let app: INestApplication<Server>;
  let ended: string[];

  beforeEach(async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [ConfigModule, DbModule, IdentityTestModule, DesktopSessionsModule],
    }).compile();
    app = moduleRef.createNestApplication({ logger: false, bodyParser: false });
    app.use(json({ limit: "16mb" }));
    app.useGlobalPipes(new ValidationPipe({ whitelist: true, transform: true }));
    await app.init();
    ended = [];
    for (const id of [MINE, OTHER]) {
      app.get(DesktopSessions).shown(id, { kind: "shell", end: () => ended.push(id) });
    }
  });

  afterEach(() => app.close());

  const del = (id: string) => request(app.getHttpServer()).delete(`/desktop-sessions/${id}`);

  const PAGE = "page-of-the-test-1";
  const NEXT = "page-of-the-test-2";
  const put = (id: string, body: object) => request(app.getHttpServer()).put(`/desktop-sessions/${id}`).send(body);
  const left = (tab: string) => request(app.getHttpServer()).post("/desktop-sessions/left").send({ tab });
  /** A signed-in page takes the desktop that was left last. */
  const take = async (tab: string) =>
    (await left(tab).set("Cookie", TEST_COOKIE).expect(200)).body as { desktop: { id: string; layout: string } | null };
  const asApp = () => {
    const token = "cd".repeat(32);
    app.get(AppTokens).register(token, "sid_test-session", {
      appId: "notes",
      instanceId: "window-2",
      windowId: "window-2",
      groups: ["notes"],
    });
    return token;
  };

  it("gives a left desktop to one of two tabs that ask together", async () => {
    await put(MINE, { tab: PAGE, layout: "{}", leaving: true }).set("Cookie", TEST_COOKIE).expect(204);
    await app.listen(0);
    const answers = await Promise.all([take(NEXT), take("page-of-the-test-3")]);
    expect(answers.map((a) => a.desktop?.id ?? "none").sort()).toEqual([MINE, "none"]);
  });

  it("gives the windows back as they were written, whatever version wrote them, and none after the end", async () => {
    const old = '[{"appId":"notes","title":"Naïve ☂"}]';
    await put(MINE, { tab: PAGE, layout: old, leaving: true }).set("Cookie", TEST_COOKIE).expect(204);
    expect(await take(NEXT)).toEqual({ desktop: { id: MINE, layout: old } });
    await del(MINE).set("Cookie", TEST_COOKIE).expect(204);
    await put(OTHER, { tab: PAGE, layout: null }).set("Cookie", TEST_COOKIE).expect(204);
    expect(await take(NEXT)).toEqual({ desktop: null });
  });

  it("refuses windows over 256 KiB, counted in bytes, and keeps the ones it had", async () => {
    const most = "é".repeat(128 * 1024);
    await put(MINE, { tab: PAGE, layout: most, leaving: true }).set("Cookie", TEST_COOKIE).expect(204);
    await put(MINE, { tab: PAGE, layout: `${most}.`, leaving: true })
      .set("Cookie", TEST_COOKIE)
      .expect(413);
    expect((await take(NEXT)).desktop?.layout.length).toBe(128 * 1024);
  });

  it("refuses the windows of a page while another one has the desktop", async () => {
    await put(MINE, { tab: PAGE, layout: "first" }).set("Cookie", TEST_COOKIE).expect(204);
    await put(MINE, { tab: NEXT, layout: "second" }).set("Cookie", TEST_COOKIE).expect(409);
    await put(MINE, { tab: PAGE, layout: "first", leaving: true }).set("Cookie", TEST_COOKIE).expect(204);
    expect((await take(NEXT)).desktop?.layout).toBe("first");
  });

  it("asks and writes for the signed-in owner's own shell alone: no sign-in, another site and an app are refused", async () => {
    await put(MINE, { tab: PAGE, layout: "mine", leaving: true }).set("Cookie", TEST_COOKIE).expect(204);
    const written = { tab: PAGE, layout: "theirs", leaving: true };
    await left(NEXT).expect(401);
    await put(MINE, written).expect(401);
    await left(NEXT).set("Cookie", TEST_COOKIE).set("Origin", "https://other.example").expect(403);
    await put(MINE, written).set("Cookie", TEST_COOKIE).set("Origin", "https://other.example").expect(403);
    const token = asApp();
    await left(NEXT).set("Cookie", TEST_COOKIE).set(APP_TOKEN_HEADER, token).expect(403);
    await put(MINE, written).set("Cookie", TEST_COOKIE).set(APP_TOKEN_HEADER, token).expect(403);
    expect(await take(NEXT)).toEqual({ desktop: { id: MINE, layout: "mine" } });
  });

  it("gives a left desktop to no tab whose sign-in has ended", async () => {
    await put(MINE, { tab: PAGE, layout: "mine", leaving: true }).set("Cookie", TEST_COOKIE).expect(204);
    const identity = app.get<FakeIdentityService>(LocalIdentityService);
    identity.forget();
    await left(NEXT).set("Cookie", TEST_COOKIE).expect(401);
    identity.signInAs("next-session", "subject_test");
    const next = await left(NEXT).set("Cookie", TEST_COOKIE.replace("test-session", "next-session")).expect(200);
    expect(next.body).toEqual({ desktop: { id: MINE, layout: "mine" } });
  });

  it("refuses a page or a desktop without a proper id, and windows that are no text", async () => {
    await left("short").set("Cookie", TEST_COOKIE).expect(400);
    await put("..%2Fetc", { tab: PAGE, layout: "a" }).set("Cookie", TEST_COOKIE).expect(400);
    await put(MINE, { tab: PAGE, layout: { windows: [] } })
      .set("Cookie", TEST_COOKIE)
      .expect(400);
    await put(MINE, { tab: PAGE }).set("Cookie", TEST_COOKIE).expect(400);
  });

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
