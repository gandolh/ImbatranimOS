process.env.DB_PATH = ":memory:";

import { type INestApplication, ValidationPipe } from "@nestjs/common";
import { Test } from "@nestjs/testing";
import { randomBytes } from "crypto";
import * as fs from "fs/promises";
import type { Server } from "http";
import { tmpdir } from "os";
import { delimiter, join } from "path";
import request from "supertest";

import { ConfigModule } from "../src/config/config.module";
import { DbModule } from "../src/db/db.module";
import { APP_TOKEN_HEADER } from "../src/modules/app-identity/app-identity.types";
import { IdentityTestModule, TEST_COOKIE } from "../src/modules/identity/testing";
import { ThumbnailsModule } from "../src/modules/thumbnails/thumbnails.module";

describe("Thumbnails (e2e)", () => {
  const before = { root: process.env.FILES_ROOT, path: process.env.PATH };
  let app: INestApplication<Server>;
  let http: ReturnType<typeof request>;
  let work: string;

  beforeEach(async () => {
    work = await fs.mkdtemp(join(tmpdir(), "imb-thumbnails-e2e-"));
    await fs.mkdir(join(work, "home"));
    await fs.mkdir(join(work, "bin"));
    // A stand-in for the program: a file that says "broken" is one.
    await fs.writeFile(
      join(work, "bin", "vipsthumbnail"),
      '#!/bin/sh\nread -r text; [ "$text" = broken ] && exit 1; printf "small $text"\n',
      { mode: 0o755 },
    );
    process.env.FILES_ROOT = join(work, "home");
    process.env.PATH = `${join(work, "bin")}${delimiter}${before.path}`;
    await fs.writeFile(join(work, "home", "a.png"), "picture");
    await fs.writeFile(join(work, "home", "broken.png"), "broken");
    const fixture = await Test.createTestingModule({
      imports: [ConfigModule, DbModule, IdentityTestModule, ThumbnailsModule],
    }).compile();
    app = fixture.createNestApplication();
    app.setGlobalPrefix("api");
    app.useGlobalPipes(new ValidationPipe({ whitelist: true, transform: true }));
    await app.init();
    http = request(app.getHttpServer());
  });

  afterEach(async () => {
    await app.close();
    process.env.PATH = before.path;
    if (before.root === undefined) delete process.env.FILES_ROOT;
    else process.env.FILES_ROOT = before.root;
    await fs.rm(work, { recursive: true, force: true });
  });

  const get = (path: string) => http.get("/api/thumbnails").query({ root: "home", path }).set("Cookie", TEST_COOKIE);

  it("answers a WebP that the browser asks about again, and 304 while it is the same", async () => {
    const res = await get("a.png")
      .expect(200)
      .expect("Content-Type", /^image\/webp/);
    expect(String(res.body as Buffer)).toBe("small picture");
    expect(res.headers["cache-control"]).toBe("private, no-cache");
    await get("a.png").set("If-None-Match", res.headers.etag).expect(304);
    await fs.writeFile(join(work, "home", "a.png"), "another picture");
    await get("a.png").set("If-None-Match", res.headers.etag).expect(200);
  });

  it("answers 404 for what can't be made, and 400 for a way out of the home", async () => {
    await get("broken.png").expect(404);
    await get("gone.png").expect(404);
    await get("../bin/vipsthumbnail").expect(400);
    await http.get("/api/thumbnails").query({ root: "home" }).set("Cookie", TEST_COOKIE).expect(400);
  });

  it("asks for a sign-in, and refuses an app that wasn't given the file", async () => {
    await http.get("/api/thumbnails").query({ root: "home", path: "a.png" }).expect(401);
    const token = randomBytes(32).toString("hex");
    await http
      .post("/api/system/app-tokens")
      .set("Cookie", TEST_COOKIE)
      .send({ token, appId: "notepad", instanceId: "w1", windowId: "w1" })
      .expect(201);
    await get("a.png").set(APP_TOKEN_HEADER, token).expect(403);
  });
});
