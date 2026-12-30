import { Controller, Get, Global, Module, Post, Res, type OnModuleDestroy } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import type { NestExpressApplication } from "@nestjs/platform-express";
import { Test } from "@nestjs/testing";
import Database from "better-sqlite3";
import type { Response } from "express";
import { existsSync, mkdtempSync, rmSync, statSync } from "fs";
import { Agent, request, type Server } from "http";
import { connect, type AddressInfo } from "net";
import { tmpdir } from "os";
import { join } from "path";
import { pipeline, Readable } from "stream";
import { setTimeout as after } from "timers/promises";
import { WebSocket, WebSocketServer } from "ws";

import { DbModule } from "../src/db/db.module";
import { DbService } from "../src/db/db.service";
import { serverOptions } from "../src/server-options";

const home = mkdtempSync(join(tmpdir(), "shutdown-"));
process.env.FILES_ROOT = home;
const file = join(home, "db.sqlite");

/** 32 MB, more than the sockets' own buffers hold, so an answer nobody reads can't end by itself. */
function* film(): Generator<Buffer> {
  for (let piece = 0; piece < 512; piece++) yield Buffer.alloc(64 * 1024, "x");
}

/** Another service that needs a moment to end, as one that waits for an app's server does. */
class SlowToEnd implements OnModuleDestroy {
  async onModuleDestroy(): Promise<void> {
    await after(500);
  }
}

/** Global and imported before `DbModule`, so NestJS ends the slow service after that module's own. */
@Global()
@Module({
  providers: [{ provide: ConfigService, useValue: { get: () => file } }, SlowToEnd],
  exports: [ConfigService],
})
class TestConfig {}

/** Every answer takes a moment before it needs the database, as one whose sign-in is checked first does. */
@Controller()
class Routes {
  constructor(private readonly dbs: DbService) {}

  @Get("todos")
  async count(): Promise<unknown> {
    await after(20);
    return this.dbs.db.prepare("SELECT count(*) AS todos FROM todos").get();
  }

  @Post("todos")
  async add(): Promise<{ id: number }> {
    await after(20);
    return { id: Number(this.dbs.db.prepare("INSERT INTO todos (text) VALUES ('kept')").run().lastInsertRowid) };
  }

  @Get("film")
  film(@Res() res: Response): void {
    pipeline(Readable.from(film()), res, () => undefined);
  }
}

interface Answer {
  status: number;
  body: string;
}

function ask(port: number, method: string, agent: Agent): Promise<Answer> {
  return new Promise((resolve, reject) => {
    const req = request({ host: "127.0.0.1", port, method, path: "/todos", agent }, (res) => {
      let body = "";
      res.on("data", (chunk: Buffer) => (body += chunk.toString()));
      res.on("end", () => resolve({ status: res.statusCode ?? 0, body }));
      res.on("error", reject);
    });
    req.on("error", reject);
    req.end();
  });
}

/** Ask over one kept connection, again and again, until the server is gone. */
async function keepAsking(port: number, method: string, agent: Agent, answers: Answer[]): Promise<void> {
  for (;;) {
    try {
      answers.push(await ask(port, method, agent));
    } catch {
      return;
    }
  }
}

/** Three pages that keep asking, out of step, so one of them always waits for an answer. */
async function threePages(port: number, method: string, agents: Agent[], answers: Answer[]): Promise<void> {
  const pages: Promise<void>[] = [];
  for (const agent of agents) {
    pages.push(keepAsking(port, method, agent, answers));
    await after(7);
  }
  await Promise.all(pages);
}

describe("the server's stop (e2e)", () => {
  let app: NestExpressApplication;
  let port: number;
  let agents: Agent[];
  /** Ends what the test's client still holds, for a server that waits for it. */
  let hangUp: () => void;

  beforeEach(async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [TestConfig, DbModule],
      controllers: [Routes],
    }).compile();
    app = moduleRef.createNestApplication<NestExpressApplication>({ ...serverOptions, logger: false });
    await app.listen(0, "127.0.0.1");
    port = ((app.getHttpServer() as Server).address() as AddressInfo).port;
    agents = [1, 2, 3].map(() => new Agent({ keepAlive: true, maxSockets: 1 }));
    hangUp = () => undefined;
  });

  afterEach(() => {
    for (const suffix of ["", "-wal", "-shm"]) rmSync(file + suffix, { force: true });
  });

  afterAll(() => rmSync(home, { recursive: true, force: true }));

  /** Close the app, and say whether that ended within three seconds. */
  async function closed(): Promise<string> {
    const closing = app.close();
    const how = await Promise.race([
      closing.then(() => "closed"),
      after(3000, "still open after 3 seconds", { ref: false }),
    ]);
    for (const agent of agents) agent.destroy();
    hangUp();
    await closing;
    return how;
  }

  it("ends while pages keep asking, and answers none of them with an error", async () => {
    const answers: Answer[] = [];
    const pages = threePages(port, "GET", agents, answers);
    await after(100);
    const before = answers.length;

    const how = await closed();
    await pages;

    expect({ how, statuses: [...new Set(answers.map((answer) => answer.status))] }).toEqual({
      how: "closed",
      statuses: [200],
    });
    expect(answers.length).toBeGreaterThan(before);
  });

  it("keeps every row that it said was saved, in the database's own file", async () => {
    const answers: Answer[] = [];
    const pages = threePages(port, "POST", agents, answers);
    await after(100);

    await closed();
    await pages;

    const log = `${file}-wal`;
    expect(existsSync(log) ? statSync(log).size : 0).toBe(0);
    const db = new Database(file, { readonly: true });
    const kept = db.prepare("SELECT id FROM todos").pluck().all();
    db.close();
    const told = answers
      .filter((answer) => answer.status === 201)
      .map((answer) => (JSON.parse(answer.body) as { id: number }).id);
    expect(told.length).toBeGreaterThan(0);
    expect(kept).toEqual(expect.arrayContaining(told));
  });

  it("ends when a client reads nothing of a large answer", async () => {
    const socket = connect(port, "127.0.0.1");
    hangUp = () => socket.destroy();
    socket.on("error", () => undefined);
    socket.pause();
    socket.write("GET /film HTTP/1.1\r\nHost: 127.0.0.1\r\n\r\n");
    await after(200);

    await expect(closed()).resolves.toBe("closed");
  });

  it("ends when a WebSocket is open that nobody closes", async () => {
    const server = new WebSocketServer({ server: app.getHttpServer() as Server });
    const socket = new WebSocket(`ws://127.0.0.1:${port}`);
    hangUp = () => socket.terminate();
    socket.on("error", () => undefined);
    await new Promise((resolve) => server.once("connection", resolve));

    await expect(closed()).resolves.toBe("closed");
  });
});
