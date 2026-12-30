process.env.DB_PATH = ":memory:";
process.env.FILES_MAX_UPLOAD_BYTES = "2048";

import { Test, type TestingModule } from "@nestjs/testing";
import { type INestApplication, ValidationPipe } from "@nestjs/common";
import type { Server } from "http";
import request from "supertest";
import * as fs from "fs/promises";
import * as os from "os";
import { join } from "path";
import { ConfigModule } from "../src/config/config.module";
import { DbModule } from "../src/db/db.module";
import { IdentityTestModule, TEST_COOKIE } from "../src/modules/identity/testing";
import { FilesModule } from "../src/modules/files/files.module";

interface UploadResponse {
  path: string;
}
interface HttpErrorResponse {
  statusCode: number;
}

function binaryParser(res: unknown, cb: (err: Error | null, body: Buffer) => void) {
  const stream = res as NodeJS.ReadableStream;
  const chunks: Buffer[] = [];
  stream.on("data", (c: Buffer) => chunks.push(Buffer.from(c)));
  stream.on("end", () => cb(null, Buffer.concat(chunks)));
}

describe("Files (e2e) — auth + binary round-trip", () => {
  let app: INestApplication<Server>;
  let http: ReturnType<typeof request>;
  let jail: string;
  let cookie: string;

  beforeAll(async () => {
    jail = await fs.mkdtemp(join(os.tmpdir(), "imb-files-e2e-"));
    process.env.FILES_ROOT = jail;

    // global APP_GUARD from IdentityTestModule protects the FilesModule routes.
    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [ConfigModule, DbModule, IdentityTestModule, FilesModule],
    }).compile();

    app = moduleFixture.createNestApplication();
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

  describe("authentication", () => {
    it("rejects a read route with no session (401)", async () => {
      await http.get("/api/files?root=home").expect(401);
    });

    it("rejects a mutating route with no session (401)", async () => {
      await http.delete("/api/files?root=home&path=x").expect(401);
    });

    it("allows the read route with a valid session (200)", async () => {
      await http.get("/api/files?root=home").set("Cookie", cookie).expect(200);
    });
  });

  it("an upload and a new folder below a file are refused, and the file stays as it was", async () => {
    await fs.writeFile(join(jail, "plain.txt"), "as it was");
    const refused = [
      await http
        .post("/api/files/upload")
        .set("Cookie", cookie)
        .field("root", "home")
        .field("path", "plain.txt/a/b.bin")
        .attach("file", Buffer.from("new"), "b.bin"),
      await http.post("/api/files/directory").set("Cookie", cookie).send({ root: "home", path: "plain.txt/a" }),
    ];
    for (const res of refused) {
      expect(res.status).toBe(400);
      expect(res.body).toMatchObject({ message: "Not a folder" });
    }
    expect(await fs.readFile(join(jail, "plain.txt"), "utf8")).toBe("as it was");
  });

  describe("binary upload/download round-trip", () => {
    const bytes = Buffer.from([0x00, 0x10, 0xff, 0x80, 0x7f, 0x00, 0xde, 0xad]);

    it("uploads a binary file that lands on the real disk", async () => {
      await http
        .post("/api/files/upload")
        .set("Cookie", cookie)
        .field("root", "home")
        .field("path", "uploads/blob.bin")
        .attach("file", bytes, "blob.bin")
        .expect(201);

      const onDisk = await fs.readFile(join(jail, "uploads/blob.bin"));
      expect(onDisk.equals(bytes)).toBe(true);
    });

    it("downloads the same bytes back intact", async () => {
      const res = await http
        .get("/api/files/download?root=home&path=uploads/blob.bin")
        .set("Cookie", cookie)
        .buffer(true)
        .parse(binaryParser)
        .expect(200);
      expect((res.body as Buffer).equals(bytes)).toBe(true);
      expect(res.headers["accept-ranges"]).toBe("bytes");
    });

    it("serves a byte range as 206 Partial Content (media seek)", async () => {
      const res = await http
        .get("/api/files/download?root=home&path=uploads/blob.bin")
        .set("Cookie", cookie)
        .set("Range", "bytes=2-5")
        .buffer(true)
        .parse(binaryParser)
        .expect(206);
      expect(res.headers["content-range"]).toBe(`bytes 2-5/${bytes.length}`);
      expect(res.headers["content-length"]).toBe("4");
      expect((res.body as Buffer).equals(bytes.subarray(2, 6))).toBe(true);
    });

    it("answers 416 for a range past the end of the file", async () => {
      await http
        .get("/api/files/download?root=home&path=uploads/blob.bin")
        .set("Cookie", cookie)
        .set("Range", `bytes=${bytes.length}-${bytes.length + 10}`)
        .expect(416);
    });
  });

  describe("traversal refused over HTTP", () => {
    it("refuses ../ escape with 400", async () => {
      await http.get("/api/files?root=home&path=../../etc").set("Cookie", cookie).expect(400);
    });

    it("cannot escape the jail via the multipart filename (originalname)", async () => {
      const res = await http
        .post("/api/files/upload")
        .set("Cookie", cookie)
        .field("root", "home")
        .attach("file", Buffer.from("pwned"), "../../../../escape.txt");
      expect([201, 400]).toContain(res.status);

      await expect(fs.stat(join(jail, "..", "..", "..", "..", "escape.txt"))).rejects.toBeTruthy();

      if (res.status === 201) {
        const uploadBody = res.body as UploadResponse;
        expect(uploadBody.path).not.toContain("..");
        const landed = join(jail, uploadBody.path);
        expect(landed.startsWith(jail)).toBe(true);
        await expect(fs.stat(landed)).resolves.toBeTruthy();
      }
    });
  });

  describe("over-cap upload", () => {
    it("rejects an upload above the size cap with a clean 413", async () => {
      const tooBig = Buffer.alloc(4096, 0x41);
      const res = await http
        .post("/api/files/upload")
        .set("Cookie", cookie)
        .field("root", "home")
        .field("path", "big.bin")
        .attach("file", tooBig, "big.bin")
        .expect(413);
      expect((res.body as HttpErrorResponse).statusCode).toBe(413);
      await expect(fs.stat(join(jail, "big.bin"))).rejects.toBeTruthy();
    });

    it("still accepts an upload at/under the cap (201)", async () => {
      await http
        .post("/api/files/upload")
        .set("Cookie", cookie)
        .field("root", "home")
        .field("path", "small.bin")
        .attach("file", Buffer.alloc(1024, 0x42), "small.bin")
        .expect(201);
    });
  });

  describe("an upload over a file", () => {
    const upload = (content: string, replaced?: string) => {
      const call = http.post("/api/files/upload").set("Cookie", cookie).field("root", "home").field("path", "over.txt");
      if (replaced) void call.field("replaced", replaced);
      return call.attach("file", Buffer.from(content), "over.txt").expect(201);
    };
    const trashed = async () => {
      const res = await http.get("/api/files/trash").set("Cookie", cookie).expect(200);
      return (res.body as { originalPath: string }[]).map((e) => e.originalPath);
    };

    it("sends the old one to the Trash when it is asked to, and an editor's saves don't", async () => {
      await upload("first");
      for (let i = 0; i < 5; i++) {
        await upload(`saved ${i}`);
        await http
          .put("/api/files/content")
          .set("Cookie", cookie)
          .send({ root: "home", path: "over.txt", content: `typed ${i}` })
          .expect(200);
      }
      expect(await trashed()).toEqual([]);

      await upload("new", "trash");
      expect(await fs.readFile(join(jail, "over.txt"), "utf-8")).toBe("new");
      expect(await trashed()).toEqual(["over.txt"]);

      const back = await http.post("/api/files/trash/restore").set("Cookie", cookie).send({ id: "over.txt" });
      expect(back.body).toEqual({ path: "over (2).txt" });
      expect(await fs.readFile(join(jail, "over (2).txt"), "utf-8")).toBe("typed 4");
      expect(await trashed()).toEqual([]);
    });
  });

  it("twenty pastes of one file at the same moment give twenty names and twenty files", async () => {
    await fs.mkdir(join(jail, "pastes"));
    await fs.writeFile(join(jail, "pastes/plan.txt"), "the plan");
    const paste = () =>
      http
        .post("/api/files/copy")
        .set("Cookie", cookie)
        .send({ root: "home", from: "pastes/plan.txt", to: "pastes/plan.txt", numbered: true })
        .expect(201);
    // Supertest opens and closes a server of its own for each call unless this one listens.
    await app.listen(0, "127.0.0.1");
    const replies = await Promise.all(Array.from({ length: 20 }, paste));
    const names = replies.map((res) => (res.body as { name: string }).name);
    const expected = Array.from({ length: 20 }, (_, i) => `plan (${i + 2}).txt`);
    expect(names.sort()).toEqual([...expected].sort());
    expect((await fs.readdir(join(jail, "pastes"))).sort()).toEqual(["plan.txt", ...expected].sort());
    for (const name of names) expect(await fs.readFile(join(jail, "pastes", name), "utf-8")).toBe("the plan");
  });

  describe("saves detect external changes", () => {
    it("a stale expected token is 409 with the current one; the file is unchanged", async () => {
      const first = await http
        .put("/api/files/content")
        .set("Cookie", cookie)
        .send({ root: "home", path: "conflict.txt", content: "mine" })
        .expect(200);
      const opened = (first.body as { version: string }).version;
      await fs.appendFile(join(jail, "conflict.txt"), "\nterminal");

      const res = await http
        .put("/api/files/content")
        .set("Cookie", cookie)
        .send({
          root: "home",
          path: "conflict.txt",
          content: "mine!",
          expected: opened,
        })
        .expect(409);
      const read = await http.get("/api/files/content?root=home&path=conflict.txt").set("Cookie", cookie).expect(200);
      expect((res.body as { current: string }).current).toBe((read.body as { version: string }).version);
      expect(await fs.readFile(join(jail, "conflict.txt"), "utf-8")).toBe("mine\nterminal");
    });

    it("an upload with a stale token is 409; a download names the current token", async () => {
      await http
        .post("/api/files/upload")
        .set("Cookie", cookie)
        .field("root", "home")
        .field("path", "conflict.bin")
        .field("expected", "stale-0")
        .attach("file", Buffer.from("new"), "conflict.bin")
        .expect(409);
      const up = await http
        .post("/api/files/upload")
        .set("Cookie", cookie)
        .field("root", "home")
        .field("path", "conflict.bin")
        .attach("file", Buffer.from("new"), "conflict.bin")
        .expect(201);
      const dl = await http
        .get("/api/files/download?root=home&path=conflict.bin")
        .set("Cookie", cookie)
        .buffer(true)
        .parse(binaryParser)
        .expect(200);
      expect(dl.headers["x-file-version"]).toBe((up.body as { version: string }).version);
    });
  });
});
