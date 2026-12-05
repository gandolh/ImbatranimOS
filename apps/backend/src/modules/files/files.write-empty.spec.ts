process.env.DB_PATH = ":memory:";

import { Test, type TestingModule } from "@nestjs/testing";
import { type INestApplication, ValidationPipe } from "@nestjs/common";
import type { Server } from "http";
import request from "supertest";
import * as fs from "fs/promises";
import * as os from "os";
import { join } from "path";
import { ConfigModule } from "../../config/config.module";
import { DbModule } from "../../db/db.module";
import { IdentityTestModule, TEST_COOKIE } from "../identity/testing";
import { FilesModule } from "./files.module";

describe("PUT /files/content with empty content", () => {
  let app: INestApplication<Server>;
  let http: ReturnType<typeof request>;
  let jail: string;

  beforeAll(async () => {
    jail = await fs.mkdtemp(join(os.tmpdir(), "imb-write-empty-"));
    process.env.FILES_ROOT = jail;

    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [ConfigModule, DbModule, IdentityTestModule, FilesModule],
    }).compile();

    app = moduleFixture.createNestApplication();
    app.setGlobalPrefix("api");
    app.useGlobalPipes(new ValidationPipe({ whitelist: true, transform: true }));
    await app.init();
    http = request(app.getHttpServer());
  });

  afterAll(async () => {
    await app.close();
    await fs.rm(jail, { recursive: true, force: true });
  });

  it("writes an empty file over a full one", async () => {
    const full = await http
      .put("/api/files/content")
      .set("Cookie", TEST_COOKIE)
      .send({ root: "home", path: "note.txt", content: "hello" });
    expect(full.status).toBe(200);

    const emptied = await http
      .put("/api/files/content")
      .set("Cookie", TEST_COOKIE)
      .send({ root: "home", path: "note.txt", content: "" });
    expect(emptied.status).toBe(200);
    expect(await fs.readFile(join(jail, "note.txt"), "utf-8")).toBe("");
  });

  it("makes a new empty file", async () => {
    const res = await http
      .put("/api/files/content")
      .set("Cookie", TEST_COOKIE)
      .send({ root: "home", path: "blank.txt", content: "" });
    expect(res.status).toBe(200);
    expect(await fs.readFile(join(jail, "blank.txt"), "utf-8")).toBe("");
  });

  it("still refuses a body with no content, or content that is not a string", async () => {
    const missing = await http
      .put("/api/files/content")
      .set("Cookie", TEST_COOKIE)
      .send({ root: "home", path: "missing.txt" });
    expect(missing.status).toBe(400);

    const notString = await http
      .put("/api/files/content")
      .set("Cookie", TEST_COOKIE)
      .send({ root: "home", path: "number.txt", content: 7 });
    expect(notString.status).toBe(400);
  });
});
