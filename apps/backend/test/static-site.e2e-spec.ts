import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "fs";
import { tmpdir } from "os";
import { join } from "path";

const SITE = mkdtempSync(join(tmpdir(), "imb-static-"));
const PAGE = "<!doctype html><title>The desktop</title>";
mkdirSync(join(SITE, "licenses"));
mkdirSync(join(SITE, "assets"));
writeFileSync(join(SITE, "index.html"), PAGE);
writeFileSync(join(SITE, "licenses", "TEXT.txt"), "a licence");
writeFileSync(join(SITE, "assets", "app.js"), "export {};");

process.env.DB_PATH = ":memory:";
process.env.STATIC_ROOT = SITE;

import { NestFactory } from "@nestjs/core";
import type { INestApplication } from "@nestjs/common";
import type { Server } from "http";
import request from "supertest";
import { AppModule } from "./../src/app.module";

describe("the built desktop's files (e2e)", () => {
  let app: INestApplication<Server>;

  beforeAll(async () => {
    // Not `Test.createTestingModule`: it builds the modules before there is an HTTP server, and the
    // static server then registers nothing.
    app = await NestFactory.create(AppModule, { logger: false });
    app.setGlobalPrefix("api");
    await app.init();
  });

  afterAll(async () => {
    await app.close();
    rmSync(SITE, { recursive: true, force: true });
  });

  it.each([
    ["/licenses/TEXT.txt", /^text\/plain/, "a licence"],
    ["/assets/app.js", /^(?:text|application)\/javascript/, "export {};"],
  ])("sends %s as the file it is", async (path, type, body) => {
    const answer = await request(app.getHttpServer()).get(path).expect(200);
    expect(answer.headers["content-type"]).toMatch(type);
    expect(answer.text ?? String(answer.body)).toBe(body);
  });

  it.each(["/licenses/GONE.txt", "/licenses/", "/assets/gone.js", "/assets/deeper/gone.js"])(
    "says that there is no %s",
    async (path) => {
      const answer = await request(app.getHttpServer()).get(path).expect(404);
      expect(answer.text).not.toContain(PAGE);
    },
  );

  it.each(["/", "/nowhere", "/licenses-of-mine"])("sends the desktop's page for %s", async (path) => {
    const answer = await request(app.getHttpServer()).get(path).expect(200);
    expect(answer.text).toBe(PAGE);
  });
});
