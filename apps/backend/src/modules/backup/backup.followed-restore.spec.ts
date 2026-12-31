import { execFileSync } from "child_process";
import { promises } from "fs";
import * as fs from "fs/promises";
import { type IncomingMessage, request, type Server } from "http";
import type { AddressInfo, Socket } from "net";
import { tmpdir } from "os";
import { dirname, join } from "path";
import {
  BadRequestException,
  ConsoleLogger,
  type INestApplication,
  Logger,
  PayloadTooLargeException,
  ValidationPipe,
} from "@nestjs/common";
import { APP_FILTER } from "@nestjs/core";
import { Test } from "@nestjs/testing";
import { backUp, homeOf, type Place, startMachine } from "../../../test/fixtures/stopped-restore";
import { ConfigModule } from "../../config/config.module";
import { ArchiveService } from "../archive/archive.service";
import { IdentityTestModule, TEST_COOKIE } from "../identity/testing";
import { LocalIdentityService } from "../local-identity/local-identity.service";
import { AuditExceptionFilter } from "../logs/audit-exception.filter";
import { LogService } from "../logs/log.service";
import { BackupController } from "./backup.controller";
import { BackupService, type RestoreResult } from "./backup.service";

const NEVER_SEEN = "3f0c6a52-6f0e-4b7e-9d53-0f8f5f0c1d2e";

/** A proxy may cut the one request that a restore answers. The page then asks what became of it. */
describe("a restore whose request is cut", () => {
  let place: Place;
  let machine: Awaited<ReturnType<typeof startMachine>>;
  let app: INestApplication<Server>;
  let port: number;
  let connections: Socket[];
  let tarball: string;
  let letGo: () => void;
  const prevRoot = process.env.FILES_ROOT;
  const at = (...parts: string[]) => join(homeOf(place), ...parts);

  const write = async (rel: string, text: string): Promise<void> => {
    await fs.mkdir(dirname(at(rel)), { recursive: true });
    await fs.writeFile(at(rel), text);
  };

  beforeEach(async () => {
    place = { root: await fs.mkdtemp(join(tmpdir(), "imb-followed-")), db: "home/.imbatranim/db.sqlite" };
    await write("Documents/letter.txt", "dear world");
    await fs.mkdir(at(".imbatranim"));
    machine = await startMachine(place);
    tarball = join(place.root, "backup.tar.gz");
    await backUp(machine.service, tarball);
    await write("Documents/letter.txt", "edited since");

    const module = await Test.createTestingModule({
      imports: [ConfigModule, IdentityTestModule],
      controllers: [BackupController],
      providers: [
        { provide: BackupService, useValue: machine.service },
        { provide: LogService, useValue: machine.logs },
        { provide: APP_FILTER, useClass: AuditExceptionFilter },
      ],
    }).compile();
    app = module.createNestApplication<INestApplication<Server>>({ logger: false });
    app.setGlobalPrefix("api");
    app.useGlobalPipes(new ValidationPipe({ whitelist: true, transform: true }));
    connections = [];
    letGo = () => undefined;
    app.getHttpServer().on("connection", (socket) => connections.push(socket));
    await app.listen(0, "127.0.0.1");
    ({ port } = app.getHttpServer().address() as AddressInfo);
  });

  afterEach(async () => {
    letGo();
    jest.restoreAllMocks();
    await app.close();
    machine.db.onApplicationShutdown();
    if (prevRoot === undefined) delete process.env.FILES_ROOT;
    else process.env.FILES_ROOT = prevRoot;
    await fs.rm(place.root, { recursive: true, force: true });
  });

  const send = (method: string, path: string, body?: object, cookie = TEST_COOKIE) => {
    const headers = { cookie, "content-type": "application/json" };
    const sent = request({ host: "127.0.0.1", port, path: `/api/backup${path}`, method, headers, agent: false });
    const answer = new Promise<{ status: number; body: unknown }>((resolve, reject) => {
      sent.on("error", reject);
      sent.on("response", (res: IncomingMessage) => {
        let text = "";
        res.on("data", (chunk: Buffer) => (text += chunk.toString()));
        res.on("end", () => resolve({ status: res.statusCode ?? 0, body: JSON.parse(text) }));
      });
    });
    answer.catch(() => undefined);
    sent.end(body && JSON.stringify(body));
    return { sent, answer };
  };
  const upload = async () => {
    const copy = join(place.root, "upload.tar.gz");
    await fs.copyFile(tarball, copy);
    return (await machine.service.inspect(copy)).id;
  };
  const nth = (attempt?: number) => (attempt === undefined ? "" : `?attempt=${attempt}`);
  const apply = (id: string, attempt?: number) =>
    send("POST", `/restore/apply${nth(attempt)}`, { id, confirm: "RESTORE" });
  const stateOf = (id: string, attempt?: number) => send("GET", `/restore/${id}${nth(attempt)}`).answer;

  /** From here on the unpacking waits for {@link letGo}. Resolves when a restore has come that far. */
  const holdUnpacking = () => {
    const gate = new Promise<void>((resolve) => (letGo = resolve));
    return new Promise<void>((reached) => {
      jest.spyOn(ArchiveService.prototype, "stageTarExtraction").mockImplementationOnce(async function (
        this: ArchiveService,
        opts,
      ) {
        reached();
        await gate;
        return this.stageTarExtraction(opts);
      });
    });
  };

  /** Cut the newest request, and wait until the server has seen that. */
  const cut = async ({ sent, answer }: ReturnType<typeof apply>) => {
    const connection = connections[connections.length - 1];
    const gone = new Promise((resolve) => connection.once("close", resolve));
    sent.destroy();
    await gone;
    await expect(answer).rejects.toThrow();
  };

  /** Start the restore of an upload, cut its request while it unpacks, and wait until it is over. */
  const cutAndFinish = async (uploaded?: string) => {
    const id = uploaded ?? (await upload());
    const reached = holdUnpacking();
    const started = apply(id);
    await reached;
    await cut(started);
    expect(await stateOf(id)).toEqual({ status: 200, body: { state: "running" } });
    letGo();
    let state = await stateOf(id);
    while ((state.body as { state: string }).state === "running") state = await stateOf(id);
    return { id, state };
  };

  /** A new file whose way back the disk refuses. */
  const keepOneFile = async () => {
    await write("Documents/new.txt", "since");
    const { rename } = promises;
    jest
      .spyOn(promises, "rename")
      .mockImplementation((from, to) =>
        String(from).includes(".imbatranim-rollback-") && String(from).endsWith("new.txt")
          ? Promise.reject(Object.assign(new Error("EIO: i/o error, rename"), { code: "EIO" }))
          : rename(from, to),
      );
  };
  const keptFolder = async () =>
    (await fs.readdir(homeOf(place))).filter((name) => name.startsWith(".imbatranim-rollback-"));

  it("goes on, and its state says that it runs and then that it is done, with its answer", async () => {
    const { state } = await cutAndFinish();

    const { result, ...rest } = state.body as { state: string; result: RestoreResult };
    expect(rest).toEqual({ state: "done" });
    expect(result.restored.sort()).toEqual([".imbatranim", "Documents"]);
    expect(result).not.toHaveProperty("keptIn");
    expect(await fs.readFile(at("Documents/letter.txt"), "utf8")).toBe("dear world");
    expect(machine.service.claimNotice()).toBeNull();
  });

  it("has the folder with files that could not go back told to the next desktop, once", async () => {
    await keepOneFile();

    const { state } = await cutAndFinish();

    const [folder] = await keptFolder();
    expect(state.body).toMatchObject({ state: "done", result: { keptIn: folder } });
    expect(await send("POST", "/notice/claim").answer).toEqual({
      status: 200,
      body: {
        notice: {
          title: "Restore complete",
          body: `Some newer files could not go back. They are in ${folder}, in your home folder.`,
        },
      },
    });
    expect(machine.service.claimNotice()).toBeNull();
  });

  it("leaves that folder to the page when the page got the answer", async () => {
    await keepOneFile();

    const { status, body } = await apply(await upload()).answer;

    const [folder] = await keptFolder();
    expect({ status, body }).toMatchObject({ status: 200, body: { keptIn: folder } });
    expect(machine.service.claimNotice()).toBeNull();
  });

  const EIO = new Error("EIO: i/o error, open '/srv/x'");

  it.each<[string, Error, string, { retry?: true }]>([
    ["the server's sentence", new PayloadTooLargeException("Too many entries"), "Too many entries", {}],
    ["no more than its answer would", EIO, "Internal server error", { retry: true }],
  ])("says %s when it failed, and whether the backup is still there", async (_, error, message, retry) => {
    const id = await upload();
    jest.spyOn(ArchiveService.prototype, "stageTarExtraction").mockRejectedValueOnce(error);

    const { body } = await apply(id).answer;

    expect(body).toMatchObject({ message });
    expect(await stateOf(id)).toEqual({ status: 200, body: { state: "failed", message, ...retry } });
  });

  it.each<[string, Error, number, object]>([
    [
      "a full disk",
      Object.assign(new Error("write"), { code: "ENOSPC" }),
      413,
      {
        message:
          "The disk filled up while restoring. Your home directory was left unchanged. Free some space and try again.",
        error: "Payload Too Large",
        statusCode: 413,
        retry: true,
      },
    ],
    ["an error without words", EIO, 500, { statusCode: 500, message: "Internal server error", retry: true }],
    [
      "a refused backup",
      new BadRequestException("That backup is damaged"),
      400,
      { message: "That backup is damaged", error: "Bad Request", statusCode: 400 },
    ],
  ])("answers for %s as ever, with `retry` where the backup is still there", async (_, error, status, body) => {
    const id = await upload();
    jest.spyOn(ArchiveService.prototype, "stageTarExtraction").mockRejectedValueOnce(error);

    expect(await apply(id).answer).toEqual({ status, body });
  });

  it("has the error without words in the server's log and in the system log", async () => {
    const logged: string[] = [];
    const keep = (message: unknown) => logged.push(String(message));
    Logger.overrideLogger({ log: keep, warn: keep, error: keep });
    const id = await upload();
    jest.spyOn(ArchiveService.prototype, "stageTarExtraction").mockRejectedValueOnce(EIO);

    await apply(id).answer;
    Logger.overrideLogger(new ConsoleLogger());

    expect(logged).toEqual([String(EIO)]);
    await machine.logs.flush();
    expect(await fs.readFile(at(".imbatranim/logs/system.log"), "utf8")).toContain("EIO: i/o error, open");
  });

  it("is refused with `retry` while a backup is made, and without for an upload that isn't there", async () => {
    const id = await upload();
    const backup = await machine.service.openBackupStream();

    const answers = [await apply(id).answer, await apply(NEVER_SEEN).answer];
    backup.stream.resume();
    await backup.done;
    await backup.dispose();

    const body = { message: "A backup is already running", error: "Conflict", statusCode: 409 };
    expect(answers).toEqual([
      { status: 409, body: { ...body, retry: true } },
      { status: 409, body },
    ]);
    expect((await stateOf(id)).status).toBe(404);
  });

  it("is followed as well at the second try with the same upload", async () => {
    const id = await upload();
    jest.spyOn(ArchiveService.prototype, "stageTarExtraction").mockRejectedValueOnce(EIO);
    await apply(id).answer;
    expect((await stateOf(id)).body).toMatchObject({ state: "failed" });

    const { state } = await cutAndFinish(id);

    expect(state.body).toMatchObject({ state: "done" });
    expect(await fs.readFile(at("Documents/letter.txt"), "utf8")).toBe("dear world");
  });

  it("isn't mixed up with the same request sent twice", async () => {
    const id = await upload();
    const reached = holdUnpacking();
    const { answer } = apply(id);
    await reached;

    expect((await apply(id).answer).status).toBe(409);
    expect((await stateOf(id)).body).toEqual({ state: "running" });
    letGo();
    expect((await answer).status).toBe(200);
    expect((await apply(id).answer).status).toBe(404);

    expect((await stateOf(id)).body).toMatchObject({ state: "done" });
  });

  it("is known until the next restore, and an id that the server never saw isn't", async () => {
    const first = await upload();
    await apply(first).answer;
    expect((await stateOf(NEVER_SEEN)).status).toBe(404);
    expect((await stateOf(first)).status).toBe(200);

    const second = await upload();
    await apply(second).answer;

    expect(await stateOf(first)).toMatchObject({ status: 404, body: { statusCode: 404 } });
    expect((await stateOf(second)).status).toBe(200);
  });

  const FULL =
    "The disk filled up while restoring. Your home directory was left unchanged. Free some space and try again.";
  const failed = { title: "Restore failed", body: FULL };

  /** The disk refuses a step after the one that ends every session. Tells what the home was like by then. */
  const failAfterTheSessionsEnded = () => {
    const ended = jest.spyOn(LocalIdentityService.prototype, "revokeAll");
    const seen: { letter: string; sessionsEnded: boolean }[] = [];
    const { rm } = promises;
    jest.spyOn(promises, "rm").mockImplementation(async (path, options) => {
      if (path !== at(".imbatranim/backup-staging")) return rm(path, options);
      seen.push({
        letter: await fs.readFile(at("Documents/letter.txt"), "utf8"),
        sessionsEnded: ended.mock.calls.length === 1,
      });
      throw Object.assign(new Error("write"), { code: "ENOSPC" });
    });
    return seen;
  };

  it("has a failure after the sessions ended told to the next desktop, once, in the sentence of its state", async () => {
    const id = await upload();
    const seen = failAfterTheSessionsEnded();

    const { state } = await cutAndFinish(id);

    expect(seen).toEqual([{ letter: "dear world", sessionsEnded: true }]);
    expect(await fs.readFile(at("Documents/letter.txt"), "utf8")).toBe("edited since");
    expect(state.body).toEqual({ state: "failed", message: FULL, retry: true });
    expect(await send("POST", "/notice/claim").answer).toEqual({ status: 200, body: { notice: failed } });
    expect(machine.service.claimNotice()).toBeNull();
  });

  it("leaves a failure to the page when the page got the answer", async () => {
    const id = await upload();
    failAfterTheSessionsEnded();

    expect((await apply(id).answer).body).toMatchObject({ message: FULL });

    expect(machine.service.claimNotice()).toBeNull();
  });

  it("tells no failure of a request that started nothing", async () => {
    const { statfs } = promises;
    let goOn: () => void = () => undefined;
    const gate = new Promise<void>((resolve) => (goOn = resolve));
    const reached = new Promise<void>((resolve) => {
      jest.spyOn(promises, "statfs").mockImplementationOnce((async (path: string) => {
        resolve();
        await gate;
        return statfs(path);
      }) as typeof statfs);
    });
    const refused = jest.spyOn(machine.service, "apply");
    const started = apply(NEVER_SEEN);
    await reached;

    await cut(started);
    goOn();

    await expect(refused.mock.results[0].value).rejects.toThrow("That upload has expired");
    expect(machine.service.claimNotice()).toBeNull();
  });

  it("tells no older failure once the next restore has started", async () => {
    const id = await upload();
    failAfterTheSessionsEnded();
    await cutAndFinish(id);
    jest.restoreAllMocks();

    expect((await apply(id).answer).status).toBe(200);

    expect(machine.service.claimNotice()).toBeNull();
  });

  it("still tells the folder of an older restore after the next one", async () => {
    await keepOneFile();
    await cutAndFinish();
    const [folder] = await keptFolder();
    jest.restoreAllMocks();

    expect((await apply(await upload()).answer).status).toBe(200);

    expect(machine.service.claimNotice()?.body).toContain(folder);
  });

  const claim = async () => (await send("POST", "/notice/claim").answer).body;
  const keptIn = (folder: string) => ({
    title: "Restore complete",
    body: `Some newer files could not go back. They are in ${folder}, in your home folder.`,
  });

  it("has the folders of two restores told, one after the other", async () => {
    await keepOneFile();
    await cutAndFinish();
    const [older] = await keptFolder();
    jest.restoreAllMocks();
    await keepOneFile();
    await cutAndFinish();
    const [newer] = (await keptFolder()).filter((folder) => folder !== older);

    expect(await claim()).toEqual({ notice: keptIn(older), more: true });
    expect(await claim()).toEqual({ notice: keptIn(newer) });
    expect(await claim()).toEqual({ notice: null });
  });

  /** A restore that fails late, whose undo can't move the old Documents back. Nobody is told. */
  const failAndKeepDocuments = async (): Promise<string> => {
    const id = await upload();
    failAfterTheSessionsEnded();
    const { rename } = promises;
    jest
      .spyOn(promises, "rename")
      .mockImplementation((from, to) =>
        String(from).includes(".imbatranim-rollback-") && to === at("Documents")
          ? Promise.reject(Object.assign(new Error("EIO: i/o error, rename"), { code: "EIO" }))
          : rename(from, to),
      );
    const { state } = await cutAndFinish(id);
    jest.restoreAllMocks();
    const [folder] = await keptFolder();
    expect((state.body as { message: string }).message).toContain(folder);
    return folder;
  };

  it("still tells the folder of an older one that failed, and not that it failed, once the next one is done", async () => {
    const folder = await failAndKeepDocuments();

    expect((await apply(await upload()).answer).status).toBe(200);

    expect(await claim()).toEqual({ notice: keptIn(folder) });
    expect(await claim()).toEqual({ notice: null });
  });

  it("tells that folder in the same way when the machine starts before anybody asks", async () => {
    const folder = await failAndKeepDocuments();
    expect((await apply(await upload()).answer).status).toBe(200);
    machine.db.onApplicationShutdown();

    machine = await startMachine(place);

    expect(machine.service.claimNotice()).toEqual(keptIn(folder));
    expect(machine.service.claimNotice()).toBeNull();
  });

  describe("and a word that has to be told", () => {
    const NOTICE_FILE = ".imbatranim-undo-notice";
    const undone = { title: "A restore was interrupted", body: "Your files are as they were before it." };
    const failedAway = (folder: string) => ({
      title: "Restore failed",
      body: `The restore failed, and some of your files could not go back. They are in ${folder}, in your home folder.`,
    });

    /** The old Documents can't go back after a restore that fails late. */
    const keepDocuments = () => {
      failAfterTheSessionsEnded();
      const { rename } = promises;
      jest
        .spyOn(promises, "rename")
        .mockImplementation((from, to) =>
          String(from).includes(".imbatranim-rollback-") && to === at("Documents")
            ? Promise.reject(Object.assign(new Error("EIO: i/o error, rename"), { code: "EIO" }))
            : rename(from, to),
        );
    };

    /** Send a restore whose answer waits for {@link letGo} when all its work is done. Resolves when it has come that far. */
    const holdAnswer = async () => {
      const id = await upload();
      const { service } = machine;
      const gate = new Promise<void>((resolve) => (letGo = resolve));
      const ended = new Promise<void>((resolve) => {
        jest.spyOn(service, "apply").mockImplementationOnce(async (...args) => {
          try {
            return await service.apply(...args);
          } finally {
            resolve();
            await gate;
          }
        });
      });
      const started = apply(id);
      await ended;
      return started;
    };
    const wordFiles = async (folder: string) =>
      (await fs.readdir(at(folder))).filter((name) => name.startsWith(".imbatranim-undo"));
    const until = async (isSo: () => Promise<boolean>) => {
      while (!(await isSo())) await new Promise((resolve) => setTimeout(resolve, 5));
    };
    const startAgain = async () => {
      jest.restoreAllMocks();
      machine.db.onApplicationShutdown();
      machine = await startMachine(place);
    };

    it.each<[string, () => unknown, (folder: string) => object]>([
      ["was done", keepOneFile, keptIn],
      ["failed", keepDocuments, failedAway],
    ])("has it from the next start when a stop came before the answer of one that %s", async (_, refuse, told) => {
      await refuse();
      await holdAnswer();
      const [folder] = await keptFolder();

      await startAgain();

      expect(machine.service.claimNotice()).toEqual(told(folder));
      expect(machine.service.claimNotice()).toBeNull();
    });

    it.each<[string, () => unknown, (folder: string) => object]>([
      ["was done", keepOneFile, keptIn],
      ["failed", keepDocuments, failedAway],
      ["failed and left nothing behind", failAfterTheSessionsEnded, () => failed],
    ])("has it from the next desktop when only the answer was lost of one that %s", async (_, refuse, told) => {
      await refuse();
      const started = await holdAnswer();
      const [folder] = await keptFolder();

      await cut(started);
      letGo();

      await until(() => Promise.resolve(machine.service.hasNotice()));
      expect(await claim()).toEqual({ notice: told(folder) });
      expect(await claim()).toEqual({ notice: null });
    });

    it.each<[string, () => unknown, number]>([
      ["was done", keepOneFile, 200],
      ["failed", keepDocuments, 500],
    ])("has it from no other once the page got the answer of one that %s", async (_, refuse, status) => {
      await refuse();
      const { answer } = await holdAnswer();
      const [folder] = await keptFolder();
      expect(await wordFiles(folder)).toHaveLength(1);

      letGo();

      expect((await answer).status).toBe(status);
      await until(async () => (await wordFiles(folder)).length === 0);
      await startAgain();
      expect(machine.service.claimNotice()).toBeNull();
    });

    /** Two words wait: an earlier restore was undone, and another one left a file behind. */
    const FOLDER = ".imbatranim-rollback-1";
    const twoWait = async () => {
      await write(NOTICE_FILE, "");
      await write(`${FOLDER}/Documents/new.txt`, "since");
      await write(`${FOLDER}/.imbatranim-undo-kept`, "");
      await machine.service.onApplicationBootstrap();
    };

    it("has it once more from the next start when a stop came before a desktop's answer", async () => {
      await twoWait();
      const stops: string[] = [];
      const { service } = machine;
      const stopInTheAnswer = () =>
        jest.spyOn(service, "hasNotice").mockImplementationOnce(() => {
          stops.push(`${place.root}-stopped-${stops.length}`);
          execFileSync("cp", ["-a", place.root, stops[stops.length - 1]]);
          return service.hasNotice();
        });

      stopInTheAnswer();
      expect(await claim()).toEqual({ notice: undone, more: true });
      await until(async () => !(await fs.readdir(homeOf(place))).includes(NOTICE_FILE));
      stopInTheAnswer();
      expect(await claim()).toEqual({ notice: keptIn(FOLDER) });
      await until(async () => (await wordFiles(FOLDER)).length === 0);

      const told: unknown[] = [];
      for (const root of stops) {
        const stopped = await startMachine({ ...place, root });
        told.push(stopped.service.claimNotice());
        stopped.db.onApplicationShutdown();
        await fs.rm(root, { recursive: true });
      }
      expect(told).toEqual([undone, keptIn(FOLDER)]);
    });

    it("has it once more for the next desktop when the answer to one was lost", async () => {
      await twoWait();
      const { service } = machine;
      jest.spyOn(service, "hasNotice").mockImplementationOnce(() => {
        connections[connections.length - 1].destroy();
        return true;
      });

      await expect(claim()).rejects.toThrow();

      expect(await claim()).toEqual({ notice: undone, more: true });
      expect(await claim()).toEqual({ notice: keptIn(FOLDER) });
      expect(await claim()).toEqual({ notice: null });
    });
  });

  it("is told apart from an earlier try with the same upload", async () => {
    const id = await upload();
    jest.spyOn(ArchiveService.prototype, "stageTarExtraction").mockRejectedValueOnce(EIO);
    await apply(id, 1).answer;
    const unknown = { message: "No such restore", error: "Not Found", statusCode: 404 };

    expect((await stateOf(id, 1)).body).toMatchObject({ state: "failed" });
    // The second request never came: the backup is still there, and nothing is known of that try.
    expect(await stateOf(id, 2)).toEqual({ status: 404, body: { ...unknown, retry: true } });

    expect((await apply(id, 2).answer).status).toBe(200);

    expect((await stateOf(id, 2)).body).toMatchObject({ state: "done" });
    expect(await stateOf(id, 1)).toEqual({ status: 404, body: unknown });
  });

  it("tells nobody without a session", async () => {
    const id = await upload();
    await apply(id).answer;

    expect((await send("GET", `/restore/${id}`, undefined, "").answer).status).toBe(401);
  });
});
