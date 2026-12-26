import { promises } from "fs";
import * as fs from "fs/promises";
import { type IncomingMessage, request, type Server } from "http";
import type { AddressInfo, Socket } from "net";
import { tmpdir } from "os";
import { dirname, join } from "path";
import { type INestApplication, PayloadTooLargeException, ValidationPipe } from "@nestjs/common";
import { Test } from "@nestjs/testing";
import { backUp, homeOf, type Place, startMachine } from "../../../test/fixtures/stopped-restore";
import { ConfigModule } from "../../config/config.module";
import { ArchiveService } from "../archive/archive.service";
import { IdentityTestModule, TEST_COOKIE } from "../identity/testing";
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
      providers: [{ provide: BackupService, useValue: machine.service }],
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
    machine.db.onModuleDestroy();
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
  const apply = (id: string) => send("POST", "/restore/apply", { id, confirm: "RESTORE" });
  const stateOf = (id: string) => send("GET", `/restore/${id}`).answer;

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

  /** Start the restore of a new upload, cut its request while it unpacks, and wait until it is over. */
  const cutAndFinish = async () => {
    const id = await upload();
    const reached = holdUnpacking();
    const { sent, answer } = apply(id);
    await reached;
    const [connection] = connections;
    const gone = new Promise((resolve) => connection.once("close", resolve));
    sent.destroy();
    await gone;
    await expect(answer).rejects.toThrow();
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

  it.each([
    ["the server's sentence", new PayloadTooLargeException("The disk is full"), "The disk is full"],
    ["no more than its answer would", new Error("EIO: i/o error, open '/home/x'"), "Internal server error"],
  ])("says %s when it failed", async (_, error, message) => {
    const id = await upload();
    jest.spyOn(ArchiveService.prototype, "stageTarExtraction").mockRejectedValueOnce(error);

    const { body } = await apply(id).answer;

    expect(body).toMatchObject({ message });
    expect(await stateOf(id)).toEqual({ status: 200, body: { state: "failed", message } });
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

  it("tells nobody without a session", async () => {
    const id = await upload();
    await apply(id).answer;

    expect((await send("GET", `/restore/${id}`, undefined, "").answer).status).toBe(401);
  });
});
