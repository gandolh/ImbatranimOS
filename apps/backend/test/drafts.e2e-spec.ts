process.env.DB_PATH = ":memory:";

import { type INestApplication, ValidationPipe } from "@nestjs/common";
import { Test } from "@nestjs/testing";
import { randomBytes } from "crypto";
import { json } from "express";
import { rmSync } from "fs";
import type { Server } from "http";
import request from "supertest";

import { ConfigModule } from "../src/config/config.module";
import { DbModule } from "../src/db/db.module";
import { AppIdentityModule } from "../src/modules/app-identity/app-identity.module";
import { APP_TOKEN_HEADER } from "../src/modules/app-identity/app-identity.types";
import { DRAFTS_NEED_APP } from "../src/modules/drafts/drafts.controller";
import { DraftsModule } from "../src/modules/drafts/drafts.module";
import { draftsDir } from "../src/modules/drafts/drafts.paths";
import { IdentityTestModule, TEST_COOKIE } from "../src/modules/identity/testing";

const FILE = { root: "home", path: "Documents/plan.txt" };
const ID = "f".repeat(32);

describe("Drafts (e2e)", () => {
  let app: INestApplication<Server>;
  let http: ReturnType<typeof request>;

  beforeEach(async () => {
    const fixture = await Test.createTestingModule({
      imports: [ConfigModule, DbModule, IdentityTestModule, AppIdentityModule, DraftsModule],
    }).compile();
    app = fixture.createNestApplication({ bodyParser: false });
    app.use(json({ limit: "16mb" }));
    app.setGlobalPrefix("api");
    app.useGlobalPipes(new ValidationPipe({ whitelist: true, transform: true }));
    await app.init();
    http = request(app.getHttpServer());
  });

  afterEach(async () => {
    await app.close();
    rmSync(draftsDir(":memory:"), { recursive: true, force: true });
  });

  async function start(appId: string, instanceId: string): Promise<string> {
    const token = randomBytes(32).toString("hex");
    await http
      .post("/api/system/app-tokens")
      .set("Cookie", TEST_COOKIE)
      .send({ token, appId, instanceId, windowId: null })
      .expect(201);
    return token;
  }

  const save = (body: object) => http.put("/api/system/drafts").send(body);
  const load = (body: object) => http.post("/api/system/drafts/load").send(body);
  const drop = (query: object) => http.delete("/api/system/drafts").query(query);
  const by = (token: string, req: request.Test) => req.set("Cookie", TEST_COOKIE).set(APP_TOKEN_HEADER, token);

  it("saves, finds again from another window, and drops", async () => {
    const [one, two] = [await start("notepad", "w1"), await start("notepad", "w2")];
    await by(one, save({ ...FILE, text: "half a plan", version: "v1" })).expect(204);
    const found = await by(two, load({ root: "home", path: "/Documents//plan.txt" })).expect(200);
    expect(found.body).toMatchObject({ draft: { text: "half a plan", version: "v1", name: null } });
    await by(two, drop(FILE)).expect(204);
    expect((await by(one, load(FILE)).expect(200)).body).toEqual({ draft: null });
  });

  it("hands a new text on by its id, with the windows that are open", async () => {
    await by(await start("notepad", "w1"), save({ id: ID, text: "notes", name: "untitled.txt" })).expect(204);
    const next = await start("notepad", "w2");
    const other = "e".repeat(32);
    expect((await by(next, load({ id: other, open: ["w1", "w2"] })).expect(200)).body).toEqual({ draft: null });
    const taken = await by(next, load({ id: other, open: ["w2"] })).expect(200);
    expect(taken.body).toMatchObject({ draft: { text: "notes", name: "untitled.txt" } });
  });

  it("keeps a new text for the desktop whose window has it, until that desktop is logged off", async () => {
    const [desktop, page] = ["11111111-1111-4111-8111-111111111111", "22222222-2222-4222-8222-222222222222"];
    const next = await start("notepad", "w2");
    await by(await start("notepad", "w1"), save({ id: ID, text: "notes" })).expect(204);
    const kept = (method: "put" | "delete") =>
      http[method](`/api/desktop-sessions/${desktop}`).set("Cookie", TEST_COOKIE);
    await kept("put")
      .send({ tab: page, layout: JSON.stringify([{ savedState: ID }]), leaving: true })
      .expect(204);
    const ask = () => by(next, load({ id: "e".repeat(32), open: ["w2"] })).expect(200);
    expect((await ask()).body).toEqual({ draft: null });
    await kept("delete").expect(204);
    expect((await ask()).body).toMatchObject({ draft: { text: "notes" } });
  });

  it.each([
    ["PUT", () => save({ ...FILE, text: "x" })],
    ["POST", () => load(FILE)],
    ["DELETE", () => drop(FILE)],
  ])("refuses a %s with no session, from another site, and with no app", async (_method, call) => {
    await call().expect(401);
    const token = await start("notepad", "w1");
    await by(token, call()).set("Origin", "https://evil.example").expect(403);
    const noApp = await call().set("Cookie", TEST_COOKIE).expect(403);
    expect(noApp.body).toMatchObject({ code: DRAFTS_NEED_APP });
  });

  it("takes 1 MiB and refuses more", async () => {
    const token = await start("notepad", "w1");
    await by(token, save({ ...FILE, text: "x".repeat(1024 * 1024) })).expect(204);
    await by(token, save({ ...FILE, text: "x".repeat(1024 * 1024 + 1) })).expect(413);
  });

  it.each([
    ["a way out of the root", { root: "home", path: "../etc/passwd" }],
    ["the root itself", { root: "home", path: "/" }],
    ["an unknown root", { root: "etc", path: "passwd" }],
    ["a file and an id at once", { ...FILE, id: ID }],
    ["nothing", {}],
    ["an id that could be a path", { id: "../../../../../passwd" }],
  ])("refuses %s", async (_what, of) => {
    const token = await start("notepad", "w1");
    await by(token, save({ ...of, text: "x" })).expect(400);
    await by(token, load(of)).expect(400);
    await by(token, drop(of)).expect(400);
  });
});
