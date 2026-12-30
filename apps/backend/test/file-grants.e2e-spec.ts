process.env.DB_PATH = ":memory:";

import { type INestApplication, ValidationPipe } from "@nestjs/common";
import { Test, type TestingModule } from "@nestjs/testing";
import { randomBytes, randomUUID } from "crypto";
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  readlinkSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from "fs";
import type { Server } from "http";
import { tmpdir } from "os";
import { dirname, join } from "path";
import request from "supertest";

import { ConfigModule } from "../src/config/config.module";
import { DbModule } from "../src/db/db.module";
import { DbService } from "../src/db/db.service";
import { RecentService } from "../src/modules/files/recent.service";
import { AppIdentityModule } from "../src/modules/app-identity/app-identity.module";
import { APP_TOKEN_HEADER } from "../src/modules/app-identity/app-identity.types";
import { USER_ONLY } from "../src/modules/app-identity/calling-app";
import { ModeStore } from "../src/modules/app-identity/mode-store.service";
import { FILE_NOT_GRANTED } from "../src/modules/files/file-access";
import { FilesModule } from "../src/modules/files/files.module";
import { IdentityTestModule, TEST_COOKIE } from "../src/modules/identity/testing";

const mint = () => randomBytes(32).toString("hex");
const codeOf = (res: request.Response) => (res.body as { code?: string }).code;
const messageOf = (res: request.Response) => (res.body as { message?: string }).message ?? "";

describe("Files by grant (e2e)", () => {
  let app: INestApplication<Server>;
  let http: ReturnType<typeof request>;
  let home: string;
  const prevRoot = process.env.FILES_ROOT;

  beforeEach(async () => {
    home = mkdtempSync(join(tmpdir(), "imb-grants-e2e-"));
    process.env.FILES_ROOT = home;
    mkdirSync(join(home, "Documents/sub"), { recursive: true });
    writeFileSync(join(home, "Documents/plan.txt"), "the plan");
    writeFileSync(join(home, "Documents/other.txt"), "not given");
    writeFileSync(join(home, "Documents/sub/deep.txt"), "deep");

    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [ConfigModule, DbModule, IdentityTestModule, AppIdentityModule, FilesModule],
    }).compile();
    app = moduleFixture.createNestApplication();
    app.setGlobalPrefix("api");
    app.useGlobalPipes(new ValidationPipe({ whitelist: true, transform: true }));
    await app.init();
    http = request(app.getHttpServer());

    const insert = app.get(DbService).db.prepare(
      `INSERT INTO marketplace_apps (id, ref, build_id, root, entry, installed_at)
         VALUES (?, 'abc', 'b1', '/x', ?, 1)`,
    );
    insert.run("hollow", "dist/hollow.js");
    insert.run("quill", "dist/quill.js");
  });

  afterEach(async () => {
    await app.close();
    process.env.FILES_ROOT = prevRoot;
    rmSync(home, { recursive: true, force: true });
  });

  type Copy = { appId: string; instanceId: string; token: string };

  async function open(appId: string, instanceId: string = randomUUID()): Promise<Copy> {
    const token = mint();
    await http
      .post("/api/system/app-tokens")
      .set("Cookie", TEST_COOKIE)
      .send({ token, appId, instanceId, windowId: instanceId })
      .expect(201);
    return { appId, instanceId, token };
  }

  const give = (to: Copy, path: string, expect?: "file" | "folder", via?: Copy) => {
    const req = http
      .post("/api/files/grants")
      .set("Cookie", TEST_COOKIE)
      .send({
        instanceId: to.instanceId,
        appId: to.appId,
        root: "home",
        path,
        ...(expect ? { expect } : {}),
      });
    return via ? req.set(APP_TOKEN_HEADER, via.token) : req;
  };

  const as = (who: Copy | null) => {
    const sign = (req: request.Test) => {
      req.set("Cookie", TEST_COOKIE);
      return who ? req.set(APP_TOKEN_HEADER, who.token) : req;
    };
    return {
      read: (path: string) => sign(http.get("/api/files/content").query({ root: "home", path })),
      download: (path: string) => sign(http.get("/api/files/download").query({ root: "home", path })),
      list: (path: string) => sign(http.get("/api/files").query({ root: "home", path })),
      stat: (path: string) => sign(http.get("/api/files/stat").query({ root: "home", path })),
      write: (path: string, content: string) =>
        sign(http.put("/api/files/content").send({ root: "home", path, content })),
      upload: (path: string, bytes: string) =>
        sign(
          http
            .post("/api/files/upload")
            .field("root", "home")
            .field("path", path)
            .attach("file", Buffer.from(bytes), "blob"),
        ),
      mkdir: (path: string) => sign(http.post("/api/files/directory").send({ root: "home", path })),
      remove: (path: string) => sign(http.delete("/api/files").query({ root: "home", path })),
      search: (query: string, path = "") =>
        sign(http.get("/api/files/search").query({ root: "home", query, path, content: "1" })),
    };
  };

  it("an app, installed or built in, is refused what it was not given, by name", async () => {
    const hollow = await open("hollow");
    const quill = await open("quill");
    const notepad = await open("notepad");
    for (const who of [hollow, quill, notepad]) {
      const res = await as(who).read("Documents/plan.txt").expect(403);
      expect(codeOf(res)).toBe(FILE_NOT_GRANTED);
      expect(messageOf(res)).toContain("home:Documents/plan.txt");
      expect(messageOf(res)).not.toContain(home);
      expect(messageOf(await as(who).read("\\plan.txt").expect(403))).toContain("home:\\plan.txt");
      await as(who).list("Documents").expect(403);
      await as(who).write("Documents/plan.txt", "x").expect(403);
      await as(who).upload("Documents/new.txt", "x").expect(403);
    }
    await as(null).read("Documents/plan.txt").expect(200);
    await as(null).list("Documents").expect(200);
  });

  it.each(["Documents/plan.txt/new.txt", "Documents/plan.txt/a/new.txt"])(
    "%s, below a file, is refused to an app without a grant and to one given the file",
    async (path) => {
      const without = await open("hollow");
      const given = await open("quill");
      await give(given, "Documents/plan.txt").expect(204);
      for (const who of [without, given]) {
        for (const res of [await as(who).upload(path, "x"), await as(who).mkdir(path)]) {
          expect(res.status).toBe(403);
          expect(codeOf(res)).toBe(FILE_NOT_GRANTED);
        }
      }
      expect(messageOf(await as(null).upload(path, "x").expect(400))).toBe("Not a folder");
      expect(readFileSync(join(home, "Documents/plan.txt"), "utf8")).toBe("the plan");
    },
  );

  it("an app given a link saves the file behind it, again and again, and the link stays", async () => {
    symlinkSync("sub/deep.txt", join(home, "Documents/link.txt"));
    const hollow = await open("hollow");
    await give(hollow, "Documents/link.txt").expect(204);
    await as(hollow).write("Documents/link.txt", "first").expect(200);
    expect(readFileSync(join(home, "Documents/sub/deep.txt"), "utf8")).toBe("first");
    await as(hollow).write("Documents/link.txt", "second").expect(200);
    await as(hollow).upload("Documents/link.txt", "third").expect(201);
    expect(readFileSync(join(home, "Documents/sub/deep.txt"), "utf8")).toBe("third");
    expect(readlinkSync(join(home, "Documents/link.txt"))).toBe("sub/deep.txt");
    await as(hollow).write("Documents/other.txt", "no").expect(403);
  });

  it("an app given one file gets no copy with a number beside it; in a folder it was given it does", async () => {
    const editor = await open("code-editor");
    await give(editor, "Documents/plan.txt").expect(204);
    const copy = (path: string) => {
      const call = http.post("/api/files/copy").set("Cookie", TEST_COOKIE).set(APP_TOKEN_HEADER, editor.token);
      return call.send({ root: "home", from: path, to: path, numbered: true });
    };
    const res = await copy("Documents/plan.txt").expect(403);
    expect(codeOf(res)).toBe(FILE_NOT_GRANTED);
    expect(messageOf(res)).toContain("home:Documents/plan (2).txt");
    expect(existsSync(join(home, "Documents/plan (2).txt"))).toBe(false);

    await give(editor, "Documents/sub", "folder").expect(204);
    await copy("Documents/sub/deep.txt").expect(201);
    expect(existsSync(join(home, "Documents/sub/deep (2).txt"))).toBe(true);
  });

  it("a built-in reaches only what it is given: an opened file, a pick, its folder if it declares it", async () => {
    const notepad = await open("notepad");
    await http
      .post("/api/files/grants")
      .set("Cookie", TEST_COOKIE)
      .send({
        instanceId: notepad.instanceId,
        appId: "notepad",
        root: "home",
        path: "Documents/plan.txt",
        withFolder: true,
      })
      .expect(204);
    await as(notepad).write("Documents/plan.txt", "saved").expect(200);
    await as(notepad).read("Documents/other.txt").expect(200);
    await as(notepad).list("Documents").expect(200);
    await as(notepad).read("Documents/sub/deep.txt").expect(403);
    await as(notepad).upload("Documents/new.txt", "x").expect(403);
    await http
      .post("/api/files/recent")
      .set("Cookie", TEST_COOKIE)
      .set(APP_TOKEN_HEADER, notepad.token)
      .send({ root: "home", path: "Documents", appId: "notepad" })
      .expect(403);

    const editor = await open("code-editor");
    await as(editor).list("Documents").expect(403);
    await give(editor, "Documents/sub", "folder").expect(204);
    await as(editor).list("Documents/sub").expect(200);
    await as(editor).upload("Documents/sub/new.txt", "x").expect(201);
    await as(editor).read("Documents/plan.txt").expect(403);

    const again = await open("notepad");
    await as(again).read("Documents/plan.txt").expect(403);

    await give(again, "Documents/other.txt", undefined, notepad).expect(204);
    await as(again).read("Documents/other.txt").expect(200);
    await as(again).write("Documents/other.txt", "no").expect(403);
    await give(again, "Documents/plan.txt", undefined, notepad).expect(204);
    await as(again).write("Documents/plan.txt", "saved again").expect(200);
    await give(again, "Documents/sub/deep.txt", undefined, notepad).expect(403);
    await give(again, "Documents/fresh.txt", undefined, notepad).expect(403);
  });

  it("an app opening itself with a file it may only read gives the new window read only, recent or not", async () => {
    const first = await open("notepad");
    await http
      .post("/api/files/grants")
      .set("Cookie", TEST_COOKIE)
      .send({
        instanceId: first.instanceId,
        appId: "notepad",
        root: "home",
        path: "Documents/plan.txt",
        withFolder: true,
      })
      .expect(204);
    await http
      .post("/api/files/recent")
      .set("Cookie", TEST_COOKIE)
      .set(APP_TOKEN_HEADER, first.token)
      .send({ root: "home", path: "Documents/other.txt", appId: "notepad" })
      .expect(204);
    const second = await open("notepad");
    await give(second, "Documents/other.txt", undefined, first).expect(204);
    const kinds = app
      .get(DbService)
      .db.prepare(`SELECT kind FROM file_grants WHERE instance_id = ? AND path LIKE '%/other.txt'`)
      .all(second.instanceId);
    expect(kinds).toEqual([{ kind: "read" }]);
    await as(second).read("Documents/other.txt").expect(200);
    await as(second).write("Documents/other.txt", "laundered").expect(403);

    const third = await open("notepad");
    await give(third, "Documents/other.txt", undefined, third).expect(204);
    await as(third).write("Documents/other.txt", "laundered").expect(403);
    await as(third).read("Documents/other.txt").expect(200);
    expect(readFileSync(join(home, "Documents/other.txt"), "utf8")).toBe("not given");

    await http
      .post("/api/files/recent")
      .set("Cookie", TEST_COOKIE)
      .send({ root: "home", path: "Documents/other.txt", appId: "notepad" })
      .expect(204);
    const fourth = await open("notepad");
    await give(fourth, "Documents/other.txt", undefined, fourth).expect(204);
    await as(fourth).write("Documents/other.txt", "saved").expect(200);
  });

  it("a window may read and save the file it was opened with, and nothing beside it", async () => {
    const docs = await open("hollow");
    await give(docs, "Documents/plan.txt").expect(204);

    const read = await as(docs).read("Documents/plan.txt").expect(200);
    expect((read.body as { content: string }).content).toBe("the plan");
    await as(docs).download("Documents/plan.txt").expect(200);
    await as(docs).write("Documents/plan.txt", "edited").expect(200);
    await as(docs).upload("Documents/plan.txt", "saved").expect(201);
    expect(readFileSync(join(home, "Documents/plan.txt"), "utf8")).toBe("saved");
    const stat = await as(docs).stat("Documents/plan.txt").expect(200);
    expect((stat.body as { size: number }).size).toBe(5);

    await as(docs).read("Documents/other.txt").expect(403);
    await as(docs).list("Documents").expect(403);
    await as(docs).remove("Documents/plan.txt").expect(403);
  });

  it("Save as writes the picked path, which stays the user’s", async () => {
    const docs = await open("hollow");
    await give(docs, "Documents/new folder/report.txt", "file").expect(204);
    await as(docs).upload("Documents/new folder/report.txt", "hi").expect(201);
    expect(readFileSync(join(home, "Documents/new folder/report.txt"), "utf8")).toBe("hi");
    expect(app.get(ModeStore).stat(join(home, "Documents/new folder/report.txt"))).toBeNull();
    await as(docs).upload("Documents/new folder/other.txt", "no").expect(403);
  });

  it("a picked folder gives what is under it, but not the folder itself", async () => {
    const player = await open("hollow");
    await give(player, "Documents", "folder").expect(204);

    const listed = await as(player).list("Documents").expect(200);
    expect((listed.body as { name: string }[]).map((e) => e.name).sort()).toEqual(["other.txt", "plan.txt", "sub"]);
    await as(player).read("Documents/sub/deep.txt").expect(200);
    await as(player).mkdir("Documents/sub/more").expect(201);
    await as(player).write("Documents/sub/more/a.txt", "a").expect(200);
    await as(player).remove("Documents/sub/more").expect(204);
    await as(player).remove("Documents").expect(403);
    await as(player).list("").expect(403);

    const found = await as(player).search("deep", "Documents").expect(200);
    expect((found.body as { items: { path: string }[] }).items.map((i) => i.path)).toEqual(["Documents/sub/deep.txt"]);
    await as(player).search("deep").expect(403);
  });

  it("a picked folder stops at another app’s own folder", async () => {
    const editor = await open("code-editor");
    const owned = join(home, "Documents/sub");
    app.get(ModeStore).set(owned, {
      owner: "hollow",
      group: "hollow",
      mode: 0o700,
    });
    await give(editor, "Documents", "folder").expect(204);
    await as(editor).list("Documents").expect(200);
    await as(editor).list("Documents/sub").expect(403);
    await as(editor).read("Documents/sub/deep.txt").expect(403);
    const found = await as(editor).search("deep", "Documents").expect(200);
    expect((found.body as { items: unknown[] }).items).toEqual([]);
  });

  it("a second window of the same app holds nothing until it is given something", async () => {
    const first = await open("hollow");
    const second = await open("hollow");
    await give(first, "Documents/plan.txt").expect(204);
    await as(first).read("Documents/plan.txt").expect(200);
    await as(second).read("Documents/plan.txt").expect(403);
    await give(second, "Documents/plan.txt").expect(204);
    await as(second).read("Documents/plan.txt").expect(200);
  });

  it("grants die with the window, and outlive a new token for the same window", async () => {
    const instanceId = randomUUID();
    const before = await open("hollow", instanceId);
    await give(before, "Documents/plan.txt").expect(204);

    const after = await open("hollow", instanceId);
    await as(after).read("Documents/plan.txt").expect(200);

    await http
      .delete("/api/system/app-tokens/self")
      .set("Cookie", TEST_COOKIE)
      .set(APP_TOKEN_HEADER, after.token)
      .expect(204);
    const reopened = await open("hollow", instanceId);
    await as(reopened).read("Documents/plan.txt").expect(403);

    await give(reopened, "Documents/plan.txt").expect(204);
    await http.delete(`/api/files/grants/${instanceId}`).set("Cookie", TEST_COOKIE).expect(204);
    await as(reopened).read("Documents/plan.txt").expect(403);
  });

  it("an app hands on what it holds, and nothing more", async () => {
    const client = await open("hollow");
    const quill = await open("quill");

    await give(quill, "Documents/plan.txt", undefined, client).expect(403);
    await as(quill).read("Documents/plan.txt").expect(403);

    const own = join(home, ".local/share/imbatranim/hollow");
    mkdirSync(own, { recursive: true });
    writeFileSync(join(own, "collections.json"), "{}");
    const store = app.get(ModeStore);
    const asClient = {
      appId: "hollow",
      instanceId: client.instanceId,
      windowId: null,
      groups: ["hollow"],
    };
    store.create(asClient, own, "directory");
    store.create(asClient, join(own, "collections.json"), "file");
    const doc = ".local/share/imbatranim/hollow/collections.json";
    await as(quill).read(doc).expect(403);
    await give(quill, doc, undefined, client).expect(204);
    await as(quill).read(doc).expect(200);

    await give(client, "Documents/plan.txt").expect(204);
    await give(quill, "Documents", "folder", client).expect(403);
    await give(quill, "Documents/plan.txt", undefined, client).expect(204);
    await as(quill).read("Documents/plan.txt").expect(200);

    const ended = await http
      .delete(`/api/files/grants/${quill.instanceId}`)
      .set("Cookie", TEST_COOKIE)
      .set(APP_TOKEN_HEADER, client.token)
      .expect(403);
    expect(codeOf(ended)).toBe(USER_ONLY);
  });

  it("an OS-made open can give the file’s folder to read: the folder and the files directly in it", async () => {
    const viewer = await open("hollow");
    const withFolder = (to: Copy, path: string, via?: Copy) => {
      const req = http.post("/api/files/grants").set("Cookie", TEST_COOKIE).send({
        instanceId: to.instanceId,
        appId: to.appId,
        root: "home",
        path,
        withFolder: true,
      });
      return via ? req.set(APP_TOKEN_HEADER, via.token) : req;
    };
    await withFolder(viewer, "Documents/plan.txt").expect(204);
    await as(viewer).list("Documents").expect(200);
    await as(viewer).read("Documents/other.txt").expect(200);
    await as(viewer).write("Documents/plan.txt", "saved").expect(200);
    await as(viewer).write("Documents/other.txt", "no").expect(403);
    await as(viewer).upload("Documents/new.txt", "no").expect(403);
    await as(viewer).list("Documents/sub").expect(403);
    await as(viewer).read("Documents/sub/deep.txt").expect(403);
    await as(viewer).list("").expect(403);

    const other = await open("hollow");
    await withFolder(other, "Documents/plan.txt", viewer).expect(403);
    await as(other).list("Documents").expect(403);
    await withFolder(viewer, "Documents/sub").expect(400);
    const saver = await open("quill");
    await withFolder(saver, "Fresh/new.txt").expect(204);
    await as(saver).list("Fresh").expect(403);
  });

  describe("a window that comes back after a reload", () => {
    const again = (to: Copy, from: string, more: object = {}, via?: Copy) => {
      const req = http
        .post("/api/files/grants/again")
        .set("Cookie", TEST_COOKIE)
        .send({ instanceId: to.instanceId, appId: to.appId, from, ...more });
      return via ? req.set(APP_TOKEN_HEADER, via.token) : req;
    };
    /** Opened by the desktop, which gives `assets` only to an app that declares it: Notepad. */
    const opened = async (appId: string, path: string, withAssets = appId === "notepad") => {
      const who = await open(appId);
      await http
        .post("/api/files/grants")
        .set("Cookie", TEST_COOKIE)
        .send({ instanceId: who.instanceId, appId, root: "home", path, withFolder: true, withAssets })
        .expect(204);
      return who;
    };
    const rows = () =>
      app
        .get(DbService)
        .db.prepare("SELECT instance_id, app_id, path, kind, created_at FROM file_grants ORDER BY rowid")
        .all() as { instance_id: string; app_id: string; path: string; kind: string }[];

    beforeEach(() => {
      mkdirSync(join(home, "Pictures"));
      writeFileSync(join(home, "Pictures/a.png"), "a");
    });

    it("has the folder that its window had before, to read, and no other", async () => {
      const before = await opened("image-viewer", "Documents/plan.txt");
      const was = rows();
      const back = await open("image-viewer");
      await as(back).list("Documents").expect(403);

      await again(back, before.instanceId).expect(204);
      await as(back).list("Documents").expect(200);
      await as(back).read("Documents/other.txt").expect(200);
      await as(back).write("Documents/other.txt", "no").expect(403);
      await as(back).read("Documents/sub/deep.txt").expect(403);
      await as(back).upload("Documents/assets/new.png", "no").expect(403);
      await as(back).list("Pictures").expect(403);
      await as(back).list("").expect(403);

      expect(rows().slice(0, was.length)).toEqual(was);
      expect(rows().slice(was.length)).toEqual([
        expect.objectContaining({
          instance_id: back.instanceId,
          app_id: "image-viewer",
          path: join(home, "Documents"),
          kind: "listing",
        }),
      ]);
      const next = await open("image-viewer");
      await again(next, back.instanceId).expect(204);
      await as(next).list("Documents").expect(200);
    });

    it("gets nothing from another app's window, a picked folder, a window nobody knows, or a path in the call", async () => {
      const viewer = await opened("image-viewer", "Documents/plan.txt");
      const picker = await open("media-player");
      await give(picker, "Pictures", "folder").expect(204);
      const was = rows();

      const player = await open("media-player");
      await again(player, viewer.instanceId).expect(204);
      await again(player, picker.instanceId).expect(204);
      await again(player, randomUUID(), { root: "home", path: "Pictures" }).expect(204);
      expect(rows()).toEqual(was);
      await as(player).list("Documents").expect(403);
      await as(player).list("Pictures").expect(403);
      await again(player, "../w").expect(400);
    });

    it("only the desktop asks: an app's own call is refused", async () => {
      const before = await opened("notepad", "Documents/plan.txt");
      const back = await open("notepad");
      for (const via of [back, before]) {
        const res = await again(back, before.instanceId, {}, via).expect(403);
        expect(codeOf(res)).toBe(USER_ONLY);
      }
      await as(back).list("Documents").expect(403);
      await http
        .post("/api/files/grants/again")
        .send({ instanceId: back.instanceId, appId: "notepad", from: before.instanceId })
        .expect(401);
    });

    describe("with a note's assets folder", () => {
      const SHOT = "Documents/assets/shot.png";
      const givenTo = (who: Copy) =>
        rows()
          .filter((r) => r.instance_id === who.instanceId)
          .map((r) => [r.app_id, r.kind, r.path]);
      const listing = (path: string) => ["notepad", "listing", join(home, path)];
      const assets = (path: string) => ["notepad", "assets", join(home, path)];

      beforeEach(() => {
        mkdirSync(join(home, "Documents/assets"));
        writeFileSync(join(home, SHOT), "attached");
        mkdirSync(join(home, "Elsewhere"));
      });

      it("has that folder again too: it reads what is there and adds one more, and nothing else", async () => {
        const before = await opened("notepad", "Documents/plan.txt");
        const was = rows();
        const back = await open("notepad");
        await as(back).download(SHOT).expect(403);
        await as(back).upload("Documents/assets/new.png", "new").expect(403);

        await again(back, before.instanceId).expect(204);
        await as(back).list("Documents/assets").expect(200);
        const shot = await as(back).download(SHOT).expect(200);
        expect((shot.body as Buffer).toString()).toBe("attached");
        await as(back).upload("Documents/assets/new.png", "new").expect(201);
        expect(readFileSync(join(home, "Documents/assets/new.png"), "utf8")).toBe("new");

        await as(back).upload(SHOT, "mine").expect(409);
        await as(back).remove(SHOT).expect(403);
        await as(back).upload("Documents/new.png", "no").expect(403);
        await as(back).list("Documents/sub").expect(403);
        await as(back).list("Pictures").expect(403);
        expect(readFileSync(join(home, SHOT), "utf8")).toBe("attached");

        expect(rows().slice(0, was.length)).toEqual(was);
        expect(rows()).toHaveLength(was.length + 2);
        expect(givenTo(back)).toEqual([listing("Documents"), assets("Documents/assets")]);
        const next = await open("notepad");
        await again(next, back.instanceId).expect(204);
        await as(next).upload("Documents/assets/next.png", "next").expect(201);
      });

      const own = (path: string) => {
        const hollow = { appId: "hollow", instanceId: "h1", windowId: null, groups: ["hollow"] };
        app.get(ModeStore).create(hollow, join(home, path), "directory");
      };
      const instead = (make: (path: string) => void) => () => {
        rmSync(join(home, "Documents/assets"), { recursive: true });
        make(join(home, "Documents/assets"));
      };
      it.each<[string, () => void]>([
        ["is a link now", instead((path) => symlinkSync(join(home, "Elsewhere"), path))],
        ["is a link to nothing now", instead((path) => symlinkSync(join(home, "Elsewhere/none"), path))],
        ["is a file now", instead((path) => writeFileSync(path, "a file"))],
        ["is another app's now", () => own("Documents/assets")],
        ["lies in a folder that is another app's now", () => own("Documents")],
        [
          "is gone, from a folder that is another app's now",
          () => {
            instead(() => {})();
            own("Documents");
          },
        ],
      ])("has only the note's folder again when the assets folder %s", async (_what, change) => {
        const before = await opened("notepad", "Documents/plan.txt");
        change();
        const back = await open("notepad");
        await again(back, before.instanceId).expect(204);
        expect(givenTo(back)).toEqual([listing("Documents")]);
        await as(back).list("Documents/assets").expect(403);
        await as(back).upload("Documents/assets/new.png", "no");
        expect(existsSync(join(home, "Documents/assets/new.png"))).toBe(false);
      });

      it.each<[string, string, () => void]>([
        ["was never there", "Documents/sub/deep.txt", () => {}],
        ["was removed after the note was opened", "Documents/plan.txt", instead(() => {})],
      ])("adds the first picture when the assets folder %s, and nothing else", async (_what, note, change) => {
        const before = await opened("notepad", note);
        change();
        const was = rows();
        const dir = dirname(note);
        const back = await open("notepad");
        await as(back).upload(`${dir}/assets/first.png`, "no").expect(403);

        await again(back, before.instanceId).expect(204);
        expect(rows().slice(0, was.length)).toEqual(was);
        expect(givenTo(back)).toEqual([listing(dir), assets(`${dir}/assets`)]);
        const next = await open("notepad");
        await again(next, back.instanceId).expect(204);

        await as(back).upload(`${dir}/first.png`, "no").expect(403);
        await as(back).upload(`${dir}/assets/own/first.png`, "no").expect(403);
        await as(back).mkdir(`${dir}/assets/own`).expect(403);
        await as(back).upload(`${dir}/assets`, "no").expect(403);
        expect(existsSync(join(home, dir, "assets"))).toBe(false);
        expect(existsSync(join(home, dir, "first.png"))).toBe(false);

        await as(back).upload(`${dir}/assets/first.png`, "first").expect(201);
        await as(next).upload(`${dir}/assets/next.png`, "next").expect(201);
        await as(next).upload(`${dir}/assets/first.png`, "mine").expect(409);
        await as(next).remove(`${dir}/assets/first.png`).expect(403);
        expect(readdirSync(join(home, dir, "assets")).sort()).toEqual(["first.png", "next.png"]);
        expect(readFileSync(join(home, dir, "assets/first.png"), "utf8")).toBe("first");
      });

      it("goes by what the window was given, not by its app", async () => {
        const kindsOf = (who: Copy) => givenTo(who).map(([, kind]) => kind);
        const other = await opened("hollow", "Documents/sub/deep.txt", true);
        const otherBack = await open("hollow");
        await again(otherBack, other.instanceId).expect(204);
        expect(kindsOf(otherBack)).toEqual(["listing", "assets"]);
        await as(otherBack).upload("Documents/sub/assets/first.png", "first").expect(201);
        rmSync(join(home, "Documents/sub/assets"), { recursive: true });

        const reader = await opened("notepad", "Documents/sub/deep.txt", false);
        const readerBack = await open("notepad");
        await again(readerBack, reader.instanceId).expect(204);
        expect(kindsOf(readerBack)).toEqual(["listing"]);
        await as(readerBack).upload("Documents/sub/assets/first.png", "no").expect(403);
        expect(existsSync(join(home, "Documents/sub/assets"))).toBe(false);
      });

      it("writes nothing through a link that takes the place of the missing folder later", async () => {
        const before = await opened("notepad", "Documents/sub/deep.txt");
        const back = await open("notepad");
        await again(back, before.instanceId).expect(204);
        const place = join(home, "Documents/sub/assets");

        symlinkSync(join(home, "Elsewhere"), place);
        await as(back).upload("Documents/sub/assets/new.png", "no").expect(403);
        await as(back).list("Documents/sub/assets").expect(403);
        rmSync(place);
        symlinkSync(join(home, "Elsewhere/none"), place);
        await as(back).upload("Documents/sub/assets/new.png", "no").expect(400);
        expect(readdirSync(join(home, "Elsewhere"))).toEqual([]);
      });

      it("has nothing again from a window that was closed", async () => {
        const before = await opened("notepad", "Documents/sub/deep.txt");
        await http.delete(`/api/files/grants/${before.instanceId}`).set("Cookie", TEST_COOKIE).expect(204);
        const back = await open("notepad");
        await again(back, before.instanceId).expect(204);
        expect(givenTo(back)).toEqual([]);
        await as(back).upload("Documents/sub/assets/new.png", "no").expect(403);
      });

      it("has the assets folder only with the folder it lies in", async () => {
        const ask = (who: Copy, path: string, what: object) =>
          http
            .post("/api/files/grants")
            .set("Cookie", TEST_COOKIE)
            .send({ instanceId: who.instanceId, appId: who.appId, root: "home", path, ...what })
            .expect(204);
        const alone = await open("notepad");
        await ask(alone, "Documents/plan.txt", { withAssets: true });
        const moved = await opened("notepad", "Documents/plan.txt");
        await ask(moved, "Pictures/a.png", { withFolder: true });

        const first = await open("notepad");
        await again(first, alone.instanceId).expect(204);
        const second = await open("notepad");
        await again(second, moved.instanceId).expect(204);
        expect([givenTo(first), givenTo(second)]).toEqual([[], [listing("Pictures")]]);
        for (const who of [first, second]) await as(who).download(SHOT).expect(403);
      });

      it("only the desktop asks for it, and only for the same app", async () => {
        const before = await opened("notepad", "Documents/plan.txt");
        const was = rows();
        const back = await open("notepad");
        for (const via of [back, before]) {
          expect(codeOf(await again(back, before.instanceId, {}, via).expect(403))).toBe(USER_ONLY);
        }
        await again(await open("quill"), before.instanceId).expect(204);
        expect(rows()).toEqual(was);
        await as(back).upload("Documents/assets/new.png", "no").expect(403);
      });
    });

    it.each(["image-viewer", "notepad"])("a folder that is gone gives nothing (%s)", async (appId) => {
      const before = await opened(appId, "Pictures/a.png");
      rmSync(join(home, "Pictures"), { recursive: true });
      const was = rows();
      await again(await open(appId), before.instanceId).expect(204);
      writeFileSync(join(home, "Pictures"), "a file now");
      await again(await open(appId), before.instanceId).expect(204);
      expect(rows()).toEqual(was);
    });
  });

  describe("an OS-made open can let the app add to an assets folder beside the file", () => {
    const withAssets = (to: Copy, path: string, via?: Copy) => {
      const req = http.post("/api/files/grants").set("Cookie", TEST_COOKIE).send({
        instanceId: to.instanceId,
        appId: to.appId,
        root: "home",
        path,
        withFolder: true,
        withAssets: true,
      });
      return via ? req.set(APP_TOKEN_HEADER, via.token) : req;
    };
    const signed = (who: Copy, req: request.Test) => req.set("Cookie", TEST_COOKIE).set(APP_TOKEN_HEADER, who.token);

    it("makes the folder with the first file, and lists and reads it", async () => {
      const notepad = await open("notepad");
      await withAssets(notepad, "Documents/plan.txt").expect(204);
      await as(notepad).list("Documents/assets").expect(404);
      await as(notepad).upload("Documents/assets/shot.png", "png").expect(201);
      expect(readFileSync(join(home, "Documents/assets/shot.png"), "utf8")).toBe("png");
      const listed = await as(notepad).list("Documents/assets").expect(200);
      expect((listed.body as { name: string }[]).map((e) => e.name)).toEqual(["shot.png"]);
      await as(notepad).download("Documents/assets/shot.png").expect(200);
      await as(notepad).write("Documents/assets/notes.md", "text").expect(200);
      const other = await open("notepad");
      await withAssets(other, "Documents/sub/deep.txt").expect(204);
      await as(other).mkdir("Documents/sub/assets").expect(201);
      await as(other).mkdir("Documents/sub/assets").expect(400);
    });

    it("never writes over, renames or removes what is there: a taken name is a 409", async () => {
      mkdirSync(join(home, "Documents/assets"));
      writeFileSync(join(home, "Documents/assets/shot.png"), "theirs");
      const notepad = await open("notepad");
      await withAssets(notepad, "Documents/plan.txt").expect(204);
      const taken = await as(notepad).upload("Documents/assets/shot.png", "mine").expect(409);
      expect(codeOf(taken)).toBe("NAME_TAKEN");
      await as(notepad).write("Documents/assets/shot.png", "mine").expect(409);
      await as(notepad).remove("Documents/assets/shot.png").expect(403);
      await signed(
        notepad,
        http.post("/api/files/move").send({
          root: "home",
          from: "Documents/assets/shot.png",
          to: "Documents/assets/moved.png",
        }),
      ).expect(403);
      await as(notepad).remove("Documents/assets").expect(403);
      expect(readFileSync(join(home, "Documents/assets/shot.png"), "utf8")).toBe("theirs");
      await as(notepad).upload("Documents/assets/shot-2.png", "mine").expect(201);
    });

    it("adds nothing beside the file, or below the assets folder", async () => {
      const notepad = await open("notepad");
      await withAssets(notepad, "Documents/plan.txt").expect(204);
      await as(notepad).upload("Documents/shot.png", "x").expect(403);
      await as(notepad).write("Documents/other.txt", "x").expect(403);
      await as(notepad).mkdir("Documents/assets2").expect(403);
      await as(notepad).upload("Documents/assets/a/b.png", "x").expect(403);
      expect(existsSync(join(home, "Documents/shot.png"))).toBe(false);
      expect(existsSync(join(home, "Documents/assets/a"))).toBe(false);
    });

    it("a symlinked assets folder gives nothing, and a link inside it is never written through", async () => {
      mkdirSync(join(home, "Elsewhere"));
      symlinkSync(join(home, "Elsewhere"), join(home, "Documents/assets"));
      const notepad = await open("notepad");
      await withAssets(notepad, "Documents/plan.txt").expect(204);
      await as(notepad).upload("Documents/assets/x.png", "x").expect(403);
      await as(notepad).list("Documents/assets").expect(403);
      expect(existsSync(join(home, "Elsewhere/x.png"))).toBe(false);

      rmSync(join(home, "Documents/assets"));
      mkdirSync(join(home, "Documents/sub/assets"));
      symlinkSync(join(home, "Elsewhere/target.png"), join(home, "Documents/sub/assets/dangling.png"));
      const other = await open("notepad");
      await withAssets(other, "Documents/sub/deep.txt").expect(204);
      await as(other).upload("Documents/sub/assets/dangling.png", "x").expect(409);
      expect(existsSync(join(home, "Elsewhere/target.png"))).toBe(false);
    });

    function notepadData(notepad: Copy): void {
      const own = join(home, ".local/share/imbatranim/notepad");
      mkdirSync(join(own, "x"), { recursive: true });
      writeFileSync(join(own, "x/inner.txt"), "mine");
      writeFileSync(join(own, "one.png"), "png");
      const store = app.get(ModeStore);
      const me = {
        appId: "notepad",
        instanceId: notepad.instanceId,
        windowId: null,
        groups: ["notepad"],
      };
      store.create(me, own, "directory");
      store.create(me, join(own, "x"), "directory");
      store.create(me, join(own, "x/inner.txt"), "file");
      store.create(me, join(own, "one.png"), "file");
    }
    const moveAs = (who: Copy, from: string, to: string) =>
      signed(who, http.post("/api/files/move").send({ root: "home", from, to }));
    const copyAs = (who: Copy, from: string, to: string) =>
      signed(who, http.post("/api/files/copy").send({ root: "home", from, to }));

    it("nothing moves into it: the app would own what it moved", async () => {
      const notepad = await open("notepad");
      notepadData(notepad);
      await withAssets(notepad, "Documents/plan.txt").expect(204);
      const data = ".local/share/imbatranim/notepad";
      await moveAs(notepad, `${data}/x`, "Documents/assets").expect(403);
      mkdirSync(join(home, "Documents/assets"));
      await moveAs(notepad, `${data}/x`, "Documents/assets/x").expect(403);
      await moveAs(notepad, `${data}/one.png`, "Documents/assets/one.png").expect(403);
      expect(existsSync(join(home, "Documents/assets/x"))).toBe(false);
      expect(existsSync(join(home, "Documents/assets/one.png"))).toBe(false);
      expect(existsSync(join(home, data, "x/inner.txt"))).toBe(true);
    });

    it("a file is copied in as the user’s, a folder never", async () => {
      const notepad = await open("notepad");
      notepadData(notepad);
      await withAssets(notepad, "Documents/plan.txt").expect(204);
      const data = ".local/share/imbatranim/notepad";
      await copyAs(notepad, `${data}/x`, "Documents/assets").expect(403);
      await copyAs(notepad, `${data}/x`, "Documents/assets/x").expect(403);
      await copyAs(notepad, `${data}/one.png`, "Documents/assets").expect(403);
      await copyAs(notepad, `${data}/one.png`, "Documents/assets/one.png").expect(201);
      expect(readFileSync(join(home, "Documents/assets/one.png"), "utf8")).toBe("png");
      expect(app.get(ModeStore).stat(join(home, "Documents/assets/one.png"))?.owner ?? null).toBeNull();
      await as(notepad).write("Documents/assets/one.png", "x").expect(409);
      await as(notepad).remove("Documents/assets/one.png").expect(403);
      await copyAs(notepad, `${data}/one.png`, "Documents/assets/one.png").expect(400);
    });

    it("nothing is copied in under a number: the app names each file it adds", async () => {
      const notepad = await open("notepad");
      notepadData(notepad);
      await withAssets(notepad, "Documents/plan.txt").expect(204);
      const from = ".local/share/imbatranim/notepad/one.png";
      const to = "Documents/assets/one.png";
      await signed(notepad, http.post("/api/files/copy").send({ root: "home", from, to, numbered: true })).expect(403);
      expect(existsSync(join(home, "Documents/assets"))).toBe(false);
    });

    it("never a file where the folder goes, nor a folder inside it", async () => {
      const notepad = await open("notepad");
      await withAssets(notepad, "Documents/plan.txt").expect(204);
      await as(notepad).write("Documents/assets", "x").expect(403);
      await as(notepad).upload("Documents/assets", "x").expect(403);
      expect(existsSync(join(home, "Documents/assets"))).toBe(false);
      await as(notepad).mkdir("Documents/assets/sub").expect(403);
      expect(existsSync(join(home, "Documents/assets"))).toBe(false);
      await as(notepad).mkdir("Documents/assets").expect(201);
      await as(notepad).mkdir("Documents/assets/sub").expect(403);
      expect(existsSync(join(home, "Documents/assets/sub"))).toBe(false);
    });

    it("a path that climbs out with .. is held to where it lands", async () => {
      const notepad = await open("notepad");
      await withAssets(notepad, "Documents/plan.txt").expect(204);
      await as(notepad).upload("Documents/assets/../shot.png", "x").expect(403);
      await as(notepad).upload("Documents/assets/../assets/shot.png", "x").expect(201);
      await as(notepad).upload("Documents/assets/../../x.png", "x").expect(403);
      expect(existsSync(join(home, "Documents/shot.png"))).toBe(false);
      expect(existsSync(join(home, "x.png"))).toBe(false);
    });

    it("is not given on another app’s folder", async () => {
      const hollow = {
        appId: "hollow",
        instanceId: "h1",
        windowId: null,
        groups: ["hollow"],
      };
      const theirs = join(home, ".local/share/imbatranim/hollow");
      mkdirSync(theirs, { recursive: true });
      writeFileSync(join(theirs, "doc.md"), "# theirs");
      app.get(ModeStore).create(hollow, theirs, "directory");
      const notepad = await open("notepad");
      await withAssets(notepad, ".local/share/imbatranim/hollow/doc.md").expect(204);
      await as(notepad).upload(".local/share/imbatranim/hollow/assets/x.png", "x").expect(403);
      expect(existsSync(join(theirs, "assets"))).toBe(false);
    });

    it("only the OS gives it", async () => {
      const notepad = await open("notepad");
      await withAssets(notepad, "Documents/plan.txt").expect(204);
      const second = await open("notepad");
      const handed = await withAssets(second, "Documents/plan.txt", notepad).expect(403);
      expect(messageOf(handed)).toContain("only the OS");
      await give(second, "Documents/plan.txt", undefined, notepad).expect(204);
      await as(second).upload("Documents/assets/x.png", "x").expect(403);
      const viewer = await open("hollow");
      await http
        .post("/api/files/grants")
        .set("Cookie", TEST_COOKIE)
        .send({
          instanceId: viewer.instanceId,
          appId: viewer.appId,
          root: "home",
          path: "Documents/plan.txt",
          withFolder: true,
        })
        .expect(204);
      await as(viewer).upload("Documents/assets/x.png", "x").expect(403);
      await as(viewer).list("Documents/assets").expect(403);
      await withAssets(notepad, "Documents/sub").expect(400);
    });
  });

  it("an app can’t open itself with a file it doesn’t hold", async () => {
    const first = await open("hollow");
    const second = await open("hollow");
    await give(first, "Documents/plan.txt", undefined, first).expect(403);
    await give(second, "Documents/plan.txt", undefined, first).expect(403);
    await as(first).read("Documents/plan.txt").expect(403);
    await as(second).read("Documents/plan.txt").expect(403);
  });

  it("an app reopens its own recent file in a new window, and another app can’t", async () => {
    const recordAs = (who: Copy | null, path: string, appId: string) => {
      const req = http.post("/api/files/recent").set("Cookie", TEST_COOKIE).send({ root: "home", path, appId });
      return who ? req.set(APP_TOKEN_HEADER, who.token) : req;
    };
    await recordAs(null, "Documents/plan.txt", "hollow").expect(204);

    const first = await open("hollow");
    const second = await open("hollow");
    await give(second, "Documents/plan.txt", undefined, first).expect(204);
    await as(second).read("Documents/plan.txt").expect(200);
    await as(first).read("Documents/plan.txt").expect(403);
    await recordAs(first, "Documents/plan.txt", "hollow").expect(204);
    await recordAs(first, "Documents/sub", "hollow").expect(403);
    await give(second, "Documents/sub", "folder", first).expect(403);
    const picked = await open("hollow");
    await give(picked, "Documents/sub", "folder").expect(204);
    await recordAs(picked, "Documents/sub", "hollow").expect(204);
    await give(second, "Documents/sub", "folder", first).expect(204);
    await as(second).list("Documents/sub").expect(200);
    await recordAs(null, "Documents", "hollow").expect(204);
    await give(second, "Documents", "folder", first).expect(204);
    await http
      .get("/api/files/recent")
      .set("Cookie", TEST_COOKIE)
      .expect(200)
      .expect(({ body }: { body: { path: string; kind: string }[] }) => {
        expect(body.find((r) => r.path === "Documents/sub")?.kind).toBe("folder");
        expect(body.find((r) => r.path === "Documents/plan.txt")?.kind).toBe("file");
      });

    const db = app.get(DbService).db;
    db.prepare(`UPDATE recent_files SET kind = 'file' WHERE path = 'Documents/sub'`).run();
    db.prepare(
      `INSERT INTO recent_files (root, path, app_id, writable, kind)
       VALUES ('home', 'Documents/other.txt', 'hollow', 1, 'folder')`,
    ).run();
    const fresh = await open("hollow");
    await give(fresh, "Documents/sub", "folder", first).expect(403);
    await give(fresh, "Documents/other.txt", undefined, first).expect(403);

    const quill = await open("quill");
    await give(quill, "Documents/sub", "folder", quill).expect(403);
    await give(quill, "Documents/plan.txt", undefined, quill).expect(403);
    await give(second, "Documents/plan.txt", undefined, quill).expect(403);
    await recordAs(quill, "Documents/plan.txt", "quill").expect(403);
    await as(quill).read("Documents/plan.txt").expect(403);
  });

  it("an uninstall that removes the data takes the app's recents, so nothing is handed back", async () => {
    const first = await open("hollow");
    const second = await open("hollow");
    await http
      .post("/api/files/recent")
      .set("Cookie", TEST_COOKIE)
      .send({ root: "home", path: "Documents/sub", appId: "hollow" })
      .expect(204);
    await http
      .post("/api/files/recent")
      .set("Cookie", TEST_COOKIE)
      .send({ root: "home", path: "Documents/plan.txt", appId: "hollow" })
      .expect(204);
    await give(second, "Documents/sub", "folder", first).expect(204);

    app.get(RecentService).removeApps(["hollow"]);
    const third = await open("hollow");
    await give(third, "Documents/sub", "folder", first).expect(403);
    await give(third, "Documents/plan.txt", undefined, first).expect(403);
  });

  it("a grant matches what the dialog said it gave", async () => {
    const docs = await open("hollow");
    await give(docs, "Documents", "file").expect(400);
    await give(docs, "Documents/plan.txt", "folder").expect(400);
    await give(docs, "Documents/missing", "folder").expect(404);
    await give(docs, "../outside.txt").expect(400);
    await http
      .post("/api/files/grants")
      .set("Cookie", TEST_COOKIE)
      .send({
        instanceId: docs.instanceId,
        appId: "system",
        root: "home",
        path: "a",
      })
      .expect(400);
  });

  it("an app records, sees and drops only its own recent files, and only what it may read", async () => {
    const docs = await open("hollow");
    const record = (who: Copy | null, path: string, appId: string) => {
      const req = http.post("/api/files/recent").set("Cookie", TEST_COOKIE).send({ root: "home", path, appId });
      return who ? req.set(APP_TOKEN_HEADER, who.token) : req;
    };
    await record(docs, "Documents/plan.txt", "hollow").expect(403);
    await give(docs, "Documents/plan.txt").expect(204);
    await record(docs, "Documents/plan.txt", "notepad").expect(403);
    await record(docs, "Documents/plan.txt", "hollow").expect(204);
    await record(null, "Documents/other.txt", "notepad").expect(204);

    const mine = await http
      .get("/api/files/recent")
      .set("Cookie", TEST_COOKIE)
      .set(APP_TOKEN_HEADER, docs.token)
      .expect(200);
    expect((mine.body as { path: string }[]).map((r) => r.path)).toEqual(["Documents/plan.txt"]);
    await http
      .delete("/api/files/recent")
      .query({ root: "home", path: "Documents/other.txt" })
      .set("Cookie", TEST_COOKIE)
      .set(APP_TOKEN_HEADER, docs.token)
      .expect(204);
    await http.delete("/api/files/recent/all").set("Cookie", TEST_COOKIE).set(APP_TOKEN_HEADER, docs.token).expect(403);
    const all = await http.get("/api/files/recent").set("Cookie", TEST_COOKIE).expect(200);
    expect((all.body as unknown[]).length).toBe(2);
  });

  it("the Trash is the user’s alone", async () => {
    const docs = await open("hollow");
    const res = await http
      .get("/api/files/trash")
      .set("Cookie", TEST_COOKIE)
      .set(APP_TOKEN_HEADER, docs.token)
      .expect(403);
    expect(codeOf(res)).toBe(USER_ONLY);
    await http.get("/api/files/trash").set("Cookie", TEST_COOKIE).expect(200);

    await give(docs, "Documents/sub", "folder").expect(204);
    await http
      .delete("/api/files")
      .query({ root: "home", path: "Documents/plan.txt", trash: "1" })
      .set("Cookie", TEST_COOKIE)
      .set(APP_TOKEN_HEADER, docs.token)
      .expect(403);
    await http
      .delete("/api/files")
      .query({ root: "home", path: "Documents/sub/deep.txt", trash: "1" })
      .set("Cookie", TEST_COOKIE)
      .set(APP_TOKEN_HEADER, docs.token)
      .expect(204);
    expect(existsSync(join(home, "Documents/sub/deep.txt"))).toBe(false);
  });

  it("an app’s own folder works through the files API by its modes, and what it makes there is its own", async () => {
    const docs = await open("hollow");
    const own = join(home, ".config/imbatranim/hollow");
    mkdirSync(own, { recursive: true });
    const store = app.get(ModeStore);
    store.create(
      {
        appId: "hollow",
        instanceId: docs.instanceId,
        windowId: null,
        groups: ["hollow"],
      },
      own,
      "directory",
    );
    await as(docs).write(".config/imbatranim/hollow/a/b.json", "{}").expect(200);
    expect(store.stat(join(own, "a"))?.owner).toBe("hollow");
    expect(store.stat(join(own, "a/b.json"))?.owner).toBe("hollow");
    await as(docs).read(".config/imbatranim/hollow/a/b.json").expect(200);
    await as(docs).list(".config/imbatranim").expect(403);
  });
});
