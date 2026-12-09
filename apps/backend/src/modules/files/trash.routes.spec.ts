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
import { TRASH_DIR } from "./trash.service";

/**
 * The id of a trash entry is the trashed file's name, so a trashed dotfile has an id that starts with a dot. The proxy
 * refuses any URL path with a dot segment, so restoring and deleting take the id in a JSON body.
 */
describe("Trash routes with a dotfile id", () => {
  let app: INestApplication<Server>;
  let http: ReturnType<typeof request>;
  let jail: string;

  beforeAll(async () => {
    jail = await fs.mkdtemp(join(os.tmpdir(), "imb-trash-routes-"));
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

  async function trashDotfile(name: string, body: string): Promise<string> {
    await fs.writeFile(join(jail, name), body);
    const res = await http
      .delete(`/api/files?root=home&path=${encodeURIComponent(name)}&trash=1`)
      .set("Cookie", TEST_COOKIE);
    expect(res.status).toBe(204);
    const list = await http.get("/api/files/trash").set("Cookie", TEST_COOKIE);
    const ids = (list.body as { id: string; originalPath: string }[]).filter((e) => e.originalPath === name);
    expect(ids).toHaveLength(1);
    return ids[0].id;
  }

  it("restores a trashed .bashrc by an id in the body", async () => {
    const id = await trashDotfile(".bashrc", "alias ll='ls -l'\n");
    expect(id).toBe(".bashrc");

    const res = await http.post("/api/files/trash/restore").set("Cookie", TEST_COOKIE).send({ id });
    expect(res.status).toBe(201);
    expect(res.body).toEqual({ path: ".bashrc" });
    expect(await fs.readFile(join(jail, ".bashrc"), "utf-8")).toBe("alias ll='ls -l'\n");
  });

  it("deletes a trashed .bashrc for good by an id in the body", async () => {
    const id = await trashDotfile(".bashrc", "x\n");

    const res = await http.post("/api/files/trash/remove").set("Cookie", TEST_COOKIE).send({ id });
    expect(res.status).toBe(204);
    await expect(fs.lstat(join(jail, TRASH_DIR, "files", id))).rejects.toThrow();
    await expect(fs.lstat(join(jail, ".bashrc"))).rejects.toThrow();
    const list = await http.get("/api/files/trash").set("Cookie", TEST_COOKIE);
    expect(list.body).toEqual([]);
  });

  it("refuses a missing id, a non-string id and a path-like id, and leaves the trash alone", async () => {
    const id = await trashDotfile(".profile", "p\n");

    for (const route of ["restore", "remove"]) {
      const url = `/api/files/trash/${route}`;
      expect((await http.post(url).set("Cookie", TEST_COOKIE).send({})).status).toBe(400);
      expect((await http.post(url).set("Cookie", TEST_COOKIE).send({ id: 7 })).status).toBe(400);
      expect((await http.post(url).set("Cookie", TEST_COOKIE).send({ id: ".." })).status).toBe(400);
      expect((await http.post(url).set("Cookie", TEST_COOKIE).send({ id: "a/b" })).status).toBe(400);
    }
    const list = await http.get("/api/files/trash").set("Cookie", TEST_COOKIE);
    expect((list.body as { id: string }[]).map((e) => e.id)).toEqual([id]);
  });

  it("no longer takes the id in the path", async () => {
    const id = ".profile";
    expect((await http.post(`/api/files/trash/${id}/restore`).set("Cookie", TEST_COOKIE)).status).toBe(404);
    expect((await http.delete(`/api/files/trash/${id}`).set("Cookie", TEST_COOKIE)).status).toBe(404);
    const list = await http.get("/api/files/trash").set("Cookie", TEST_COOKIE);
    expect((list.body as { id: string }[]).map((e) => e.id)).toEqual([id]);
  });
});
