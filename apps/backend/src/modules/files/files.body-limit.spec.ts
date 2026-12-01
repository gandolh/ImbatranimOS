process.env.DB_PATH = ":memory:";

import { Test, type TestingModule } from "@nestjs/testing";
import { type INestApplication, ValidationPipe } from "@nestjs/common";
import type { Server } from "http";
import { json } from "express";
import request from "supertest";
import * as fs from "fs/promises";
import * as os from "os";
import { join } from "path";
import { ConfigModule } from "../../config/config.module";
import { DbModule } from "../../db/db.module";
import { IdentityTestModule, TEST_COOKIE } from "../identity/testing";
import { FilesModule } from "./files.module";

describe("Files body-size cap (T0-4)", () => {
  let app: INestApplication<Server>;
  let http: ReturnType<typeof request>;
  let jail: string;
  let cookie: string;

  beforeAll(async () => {
    jail = await fs.mkdtemp(join(os.tmpdir(), "imb-bodylimit-"));
    process.env.FILES_ROOT = jail;

    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [ConfigModule, DbModule, IdentityTestModule, FilesModule],
    }).compile();

    app = moduleFixture.createNestApplication();
    app.use(json({ limit: "16mb" }));
    app.setGlobalPrefix("api");
    app.useGlobalPipes(new ValidationPipe({ whitelist: true, transform: true }));
    await app.init();
    http = request(app.getHttpServer());

    cookie = TEST_COOKIE;
  });

  afterAll(async () => {
    await app.close();
    await fs.rm(jail, { recursive: true, force: true });
  });

  it("accepts a >1 MB JSON body on PUT /files/content (not 413)", async () => {
    const content = "x".repeat(2 * 1024 * 1024);
    const res = await http
      .put("/api/files/content")
      .set("Cookie", cookie)
      .send({ root: "home", path: "big.txt", content });

    expect(res.status).not.toBe(413);
    expect(res.status).toBe(200);
    const onDisk = await fs.readFile(join(jail, "big.txt"), "utf-8");
    expect(onDisk.length).toBe(content.length);
  });
});
