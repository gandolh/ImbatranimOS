process.env.DB_PATH = ":memory:";

import { type INestApplication, ValidationPipe } from "@nestjs/common";
import { Test } from "@nestjs/testing";
import * as fs from "fs/promises";
import type { Server } from "http";
import * as os from "os";
import { dirname, join, relative } from "path";
import request from "supertest";
import { ConfigModule } from "../../config/config.module";
import { DbModule } from "../../db/db.module";
import { IdentityTestModule, TEST_COOKIE } from "../identity/testing";
import { FilesModule } from "./files.module";
import { TRASH_DIR } from "./trash.service";

/**
 * A path means the file with exactly that name. The calls are the ones the desktop makes, through the real
 * routes, so that a second decode anywhere on the way shows.
 */
describe("a name in the files routes", () => {
  let app: INestApplication<Server>;
  let home: string;
  const prev = process.env.FILES_ROOT;

  beforeAll(async () => {
    const module = await Test.createTestingModule({
      imports: [ConfigModule, DbModule, IdentityTestModule, FilesModule],
    }).compile();
    app = module.createNestApplication();
    app.setGlobalPrefix("api");
    app.useGlobalPipes(new ValidationPipe({ whitelist: true, transform: true }));
    await app.init();
  });

  afterAll(() => app.close());

  beforeEach(async () => {
    home = await fs.mkdtemp(join(os.tmpdir(), "imb-names-"));
    process.env.FILES_ROOT = home;
  });

  afterEach(async () => {
    process.env.FILES_ROOT = prev;
    await fs.rm(home, { recursive: true, force: true });
  });

  async function put(path: string, content: string): Promise<void> {
    await fs.mkdir(dirname(path), { recursive: true });
    await fs.writeFile(path, content);
  }

  /** The text of every file in the home, by path, without the Trash. */
  async function texts(): Promise<Record<string, string>> {
    const out: Record<string, string> = {};
    for (const d of await fs.readdir(home, { recursive: true, withFileTypes: true })) {
      const path = relative(home, join(d.parentPath, d.name));
      if (d.isFile() && !path.startsWith(TRASH_DIR)) out[path] = await fs.readFile(join(home, path), "utf8");
    }
    return out;
  }

  type Reply = { status: number; body: unknown; headers: Record<string, string> };
  const http = () => request(app.getHttpServer());
  const send = async (call: request.Test): Promise<Reply> => await call.set("Cookie", TEST_COOKIE);
  const query = (path: string) => `root=home&path=${encodeURIComponent(path)}`;

  const api = {
    list: (path: string) => send(http().get(`/api/files?${query(path)}`)),
    stat: (path: string) => send(http().get(`/api/files/stat?${query(path)}`)),
    size: (path: string) => send(http().get(`/api/files/size?${query(path)}`)),
    read: (path: string) => send(http().get(`/api/files/content?${query(path)}`)),
    download: (path: string) =>
      send(
        http()
          .get(`/api/files/download?${query(path)}`)
          .buffer()
          .responseType("blob"),
      ),
    save: (path: string, content = "saved") =>
      send(http().put("/api/files/content").send({ root: "home", path, content })),
    upload: (path: string) =>
      send(
        http()
          .post("/api/files/upload")
          .field("root", "home")
          .field("path", path)
          .attach("file", Buffer.from("saved"), "f"),
      ),
    makeFolder: (path: string) => send(http().post("/api/files/directory").send({ root: "home", path })),
    move: (from: string, to: string) => send(http().post("/api/files/move").send({ root: "home", from, to })),
    copy: (from: string, to: string) => send(http().post("/api/files/copy").send({ root: "home", from, to })),
    remove: (path: string) => send(http().delete(`/api/files?${query(path)}`)),
    trash: (path: string) => send(http().delete(`/api/files?${query(path)}&trash=1`)),
    trashed: () => send(http().get("/api/files/trash")),
    restore: (id: string) => send(http().post("/api/files/trash/restore").send({ id })),
    removeTrashed: (id: string) => send(http().post("/api/files/trash/remove").send({ id })),
  };

  // Each beside the file that a second decode, or a cut backslash, would lead to.
  describe.each([
    ["docs%2Fplan.txt", "docs/plan.txt"],
    ["100%.txt", "100%25.txt"],
    ["a%20b.txt", "a b.txt"],
    ["\\notes.md", "notes.md"],
    ["a\\b.txt", "a/b.txt"],
    ["%2e%2e", "%252e%252e"],
  ])("the file %s beside %s", (name, neighbour) => {
    beforeEach(async () => {
      await put(join(home, neighbour), "neighbour");
      await put(join(home, name), "named");
    });

    /** The files there are beside the neighbour, which is as it was. */
    async function rest(): Promise<Record<string, string>> {
      const { [neighbour]: theirs, ...others } = await texts();
      expect(theirs).toBe("neighbour");
      return others;
    }

    it("is listed, read and saved", async () => {
      expect((await api.list("")).body).toContainEqual(expect.objectContaining({ name, path: name, size: 5 }));
      expect((await api.stat(name)).body).toMatchObject({ name, size: 5 });
      expect((await api.size(name)).body).toMatchObject({ bytes: 5, files: 1 });
      expect((await api.read(name)).body).toMatchObject({ path: name, content: "named" });
      expect(String((await api.download(name)).body)).toBe("named");
      expect((await api.save(name)).status).toBe(200);
      expect(await rest()).toEqual({ [name]: "saved" });
    });

    it("is uploaded over", async () => {
      expect((await api.upload(name)).status).toBe(201);
      expect(await rest()).toEqual({ [name]: "saved" });
    });

    it("is renamed away and back", async () => {
      expect((await api.move(name, "x.txt")).status).toBe(201);
      expect(await rest()).toEqual({ "x.txt": "named" });
      expect((await api.move("x.txt", name)).body).toMatchObject({ name });
      expect(await rest()).toEqual({ [name]: "named" });
    });

    it("is copied, and is copied to", async () => {
      expect((await api.copy(name, "x.txt")).status).toBe(201);
      expect(await rest()).toEqual({ [name]: "named", "x.txt": "named" });
      await fs.rm(join(home, name));
      expect((await api.copy("x.txt", name)).status).toBe(201);
      expect(await rest()).toEqual({ [name]: "named", "x.txt": "named" });
    });

    it("goes to the Trash and comes back", async () => {
      expect((await api.trash(name)).status).toBe(204);
      expect(await rest()).toEqual({});
      expect((await api.trashed()).body).toEqual([expect.objectContaining({ id: name, name, originalPath: name })]);
      expect((await api.restore(name)).body).toEqual({ path: name });
      expect(await rest()).toEqual({ [name]: "named" });
    });

    it("is deleted for good, from its place and from the Trash", async () => {
      await api.trash(neighbour);
      await put(join(home, neighbour), "neighbour");
      await api.trash(name);
      expect((await api.removeTrashed(name)).status).toBe(204);
      expect(((await api.trashed()).body as { originalPath: string }[]).map((e) => e.originalPath)).toEqual([
        neighbour,
      ]);
      await put(join(home, name), "named");
      expect((await api.remove(name)).status).toBe(204);
      expect(await rest()).toEqual({});
    });
  });

  describe.each([
    ["docs%2Fsub", "docs/sub"],
    ["\\sub", "sub"],
  ])("the folder %s beside %s", (name, neighbour) => {
    it("is made, listed and deleted", async () => {
      await put(join(home, neighbour, "theirs.txt"), "neighbour");
      expect((await api.makeFolder(name)).status).toBe(201);
      await put(join(home, name, "mine.txt"), "named");
      expect((await api.list(name)).body).toEqual([expect.objectContaining({ path: `${name}/mine.txt` })]);
      expect((await api.remove(name)).status).toBe(204);
      expect(await fs.readFile(join(home, neighbour, "theirs.txt"), "utf8")).toBe("neighbour");
      await expect(fs.lstat(join(home, name))).rejects.toThrow();
    });
  });

  it.each([
    'a"b.txt',
    "100%.txt",
    "a%22b.txt",
    "a\nb.txt",
    "a\r\nX-Other: 1.txt",
    "a\\b.txt",
    "a\x7fb.txt",
    "Rețetă 🎉.txt",
  ])("downloads %j under its own name", async (name) => {
    await put(join(home, name), "named");
    const res = await api.download(name);
    expect(res.status).toBe(200);
    expect(String(res.body)).toBe("named");
    const [, given] = /filename\*=UTF-8''(\S+)$/.exec(res.headers["content-disposition"]) ?? [];
    expect(decodeURIComponent(given)).toBe(name);
    expect(res.headers["content-disposition"]).toMatch(/^attachment; filename="[ !#-[\]-~]*"; /);
    expect(res.headers["x-other"]).toBeUndefined();
  });
});
