import { ValidationPipe, type INestApplication } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { Test } from "@nestjs/testing";
import { randomBytes } from "crypto";
import { existsSync } from "fs";
import * as fs from "fs/promises";
import type { Server } from "http";
import { tmpdir } from "os";
import { dirname, join } from "path";
import request from "supertest";

import { AppModule } from "../src/app.module";
import { envSchema } from "../src/config/env.schema";
import { DbService } from "../src/db/db.service";
import { LogService } from "../src/modules/logs/log.service";

const PASSWORD = "correct horse battery";
const KEPT = ".imbatranim-rollback-5f0c";
const TOKENS: [string, string | undefined][] = [
  ["without a SETUP_TOKEN", undefined],
  ["with a SETUP_TOKEN", "printed-on-the-console"],
];

/** The whole backend, started on a home the test makes. */
describe("a machine whose database is missing (e2e)", () => {
  let home: string;
  let app: INestApplication<Server> | undefined;
  const prevRoot = process.env.FILES_ROOT;
  const at = (...parts: string[]) => join(home, ...parts);
  const database = () => at(".imbatranim", "db.sqlite");

  beforeEach(async () => {
    home = await fs.mkdtemp(join(tmpdir(), "imb-no-db-home-"));
    await fs.mkdir(dirname(database()), { recursive: true });
    process.env.FILES_ROOT = home;
    jest.spyOn(console, "error").mockImplementation(() => undefined);
  });

  afterEach(async () => {
    await app?.close();
    app = undefined;
    jest.restoreAllMocks();
    if (prevRoot === undefined) delete process.env.FILES_ROOT;
    else process.env.FILES_ROOT = prevRoot;
    await fs.rm(home, { recursive: true, force: true });
  });

  const start = async (setupToken?: string): Promise<ReturnType<typeof request>> => {
    const env = envSchema.parse({
      DB_PATH: database(),
      NOTES_DIR: at("notes"),
      CONFIGS_DIR: at(".imbatranim", "configs"),
      SETUP_TOKEN: setupToken,
    });
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(ConfigService)
      .useValue({ get: (key: keyof typeof env) => env[key] })
      .compile();
    app = moduleRef.createNestApplication<INestApplication<Server>>();
    app.setGlobalPrefix("api");
    app.useGlobalPipes(new ValidationPipe({ whitelist: true, transform: true }));
    await app.init();
    return request(app.getHttpServer());
  };
  const claim = (http: ReturnType<typeof request>, setupToken?: string) =>
    http.post("/api/identity/local/setup").send({ username: "Ana", password: PASSWORD, setupToken });
  const messageOf = (res: request.Response) => (res.body as { message: string }).message;

  const expectClosed = async (http: ReturnType<typeof request>, setupToken?: string): Promise<void> => {
    const identity = await http.get("/api/identity");
    expect({ status: identity.status, setUp: (identity.body as { setUp?: boolean }).setUp }).toEqual({ status: 503 });
    expect(messageOf(identity)).toContain(KEPT);
    expect((await claim(http, setupToken)).status).toBe(503);
    expect(messageOf(await http.post("/api/identity/local/sign-in").send({ password: PASSWORD }))).toContain(KEPT);
    expect(existsSync(database())).toBe(false);
  };

  it("starts, and stays closed, when the file is not a database", async () => {
    await fs.writeFile(database(), randomBytes(8192));

    const http = await start();

    expect(messageOf(await http.get("/api/identity").expect(503))).toContain("the database could not be opened");
    await claim(http).expect(503);
  });

  /** What a stop leaves right after a restore moved the system's folder away. */
  const cutShort = async (undoFile: string) => {
    await fs.mkdir(at(KEPT));
    await fs.writeFile(at(KEPT, ".imbatranim-undo.json"), undoFile);
    await fs.rename(at(".imbatranim"), at(KEPT, ".imbatranim"));
    await fs.mkdir(at(".imbatranim-restore-5f0c", ".imbatranim"), { recursive: true });
  };

  it("undoes a restore that was cut short, opens with the owner's database, and says so once", async () => {
    await claim(await start()).expect(204);
    await app?.close();
    await cutShort(
      JSON.stringify({
        staging: ".imbatranim-restore-5f0c",
        entries: [{ name: ".imbatranim", existed: true }],
        database: null,
      }),
    );

    const http = await start();

    expect((await http.get("/api/identity").expect(200)).body).toMatchObject({ setUp: true });
    const signedIn = await http.post("/api/identity/local/sign-in").send({ password: PASSWORD }).expect(204);
    const cookie = signedIn.get("Set-Cookie") ?? [];
    await http.post("/api/backup/notice/claim").expect(401);
    const ask = async () =>
      (await http.post("/api/backup/notice/claim").set("Cookie", cookie).expect(200)).body as unknown;
    expect(await ask()).toEqual({
      notice: { title: "A restore was interrupted", body: "Your files are as they were before it." },
    });
    expect(await ask()).toEqual({ notice: null });
    expect((await fs.readdir(home)).filter((name) => name.startsWith(".imbatranim-"))).toEqual([]);
  });

  it("stays closed when a restore can't be undone, also with a database in its place", async () => {
    await claim(await start()).expect(204);
    await app?.close();
    await cutShort("{");
    await fs.cp(at(KEPT, ".imbatranim"), at(".imbatranim"), { recursive: true });

    const http = await start();

    expect(messageOf(await http.get("/api/identity").expect(503))).toContain(KEPT);
    await claim(http).expect(503);
    expect((await fs.readdir(home)).filter((name) => name.startsWith(".imbatranim-")).sort()).toEqual([
      ".imbatranim-restore-5f0c",
      KEPT,
    ]);
  });

  describe.each(TOKENS)("%s", (_, setupToken) => {
    it("stays closed when a restore could not put the database back", async () => {
      const http = await start(setupToken);
      await claim(http, setupToken).expect(204);
      await fs.rename(at(".imbatranim"), at(KEPT));
      await fs.mkdir(at(".imbatranim"));
      try {
        app!.get(DbService).reopen();
      } catch {
        // The restore logs it; what the page may do now is the question here.
      }

      await expectClosed(http, setupToken);
    });

    it("stays closed when a restore was cut short before the start", async () => {
      await fs.mkdir(at(KEPT, ".imbatranim"), { recursive: true });
      await fs.writeFile(at(KEPT, ".imbatranim", "db.sqlite"), "the owner's database");
      await fs.mkdir(at(".imbatranim", "apps", "clock@b1"), { recursive: true });

      const http = await start(setupToken);

      await expectClosed(http, setupToken);
      expect(await fs.readFile(at(KEPT, ".imbatranim", "db.sqlite"), "utf8")).toBe("the owner's database");
      expect(await fs.readdir(at(".imbatranim", "apps"))).toEqual(["clock@b1"]);
      const logs = app!.get(LogService);
      await logs.flush();
      const { entries } = await logs.tail({ q: "db.closed" });
      expect(entries.map((e) => e.msg)).toEqual([expect.stringContaining(KEPT)]);
    });

    it("offers the setup when nothing was there before", async () => {
      const http = await start(setupToken);

      expect((await http.get("/api/identity").expect(200)).body).toEqual({
        setUp: false,
        setupTokenRequired: setupToken !== undefined,
      });
      await claim(http, setupToken).expect(204);
      expect(existsSync(database())).toBe(true);
    });
  });
});
