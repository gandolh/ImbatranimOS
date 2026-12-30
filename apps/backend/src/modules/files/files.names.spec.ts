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
    upload: (path: string, replaced?: string) => {
      const call = http().post("/api/files/upload").field("root", "home").field("path", path);
      if (replaced !== undefined) void call.field("replaced", replaced);
      return send(call.attach("file", Buffer.from("saved"), "f"));
    },
    makeFolder: (path: string) => send(http().post("/api/files/directory").send({ root: "home", path })),
    move: (from: string, to: string) => send(http().post("/api/files/move").send({ root: "home", from, to })),
    copy: (from: string, to: string, numbered?: unknown) =>
      send(http().post("/api/files/copy").send({ root: "home", from, to, numbered })),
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

  const LONG = "a".repeat(256);
  const TOO_LONG = "That name is too long. Choose a shorter one.";

  it.each<[string, (path: string) => Promise<Reply>]>([
    ["saved", (path) => api.save(path)],
    ["uploaded", (path) => api.upload(path)],
    ["uploaded, the old one to the Trash", (path) => api.upload(path, "trash")],
    ["made as a folder", (path) => api.makeFolder(path)],
    ["renamed to", (path) => api.move("x.txt", path)],
    ["copied to", (path) => api.copy("x.txt", path)],
    ["copied to with a number", (path) => api.copy("x.txt", path, true)],
  ])("a name of 256 bytes can't be %s, and one of 255 can", async (_what, act) => {
    await put(join(home, "x.txt"), "named");
    for (const path of [LONG, `new/${LONG}`, `new/${LONG}/b.txt`, "ș".repeat(128)]) {
      expect(await act(path)).toMatchObject({ status: 400, body: { message: TOO_LONG } });
    }
    expect(await fs.readdir(home)).toEqual(["x.txt"]);
    for (const name of ["a".repeat(255), "ș".repeat(127)]) {
      await put(join(home, "x.txt"), "named");
      expect((await act(name)).body).toMatchObject({ name });
      expect(await fs.readdir(home)).toContain(name);
    }
  });

  describe.each([
    ["one level", "plain.txt/x"],
    ["two levels", "plain.txt/a/x"],
  ])("a path %s below a plain file", (_depth, path) => {
    beforeEach(async () => {
      await put(join(home, "plain.txt"), "named");
      await put(join(home, "x.txt"), "other");
    });

    const answered = (status: number, message: string | null) => ({
      status,
      ...(message ? { body: { message } } : {}),
    });

    it.each<[string, () => Promise<Reply>, number, string | null]>([
      ["an upload", () => api.upload(path), 400, "Not a folder"],
      ["an upload, the old one to the Trash", () => api.upload(path, "trash"), 400, "Not a folder"],
      ["a write", () => api.save(path), 400, "Not a folder"],
      ["a new folder", () => api.makeFolder(path), 400, "Not a folder"],
      ["a move to it", () => api.move("x.txt", path), 400, "Not a folder"],
      ["a copy to it", () => api.copy("x.txt", path), 400, "Not a folder"],
      ["a copy to it with a number", () => api.copy("x.txt", path, true), 400, "Not a folder"],
      ["a move of it", () => api.move(path, "y.txt"), 404, null],
      ["a copy of it", () => api.copy(path, "y.txt"), 404, null],
      ["a listing", () => api.list(path), 400, "Not a directory"],
      ["a read", () => api.read(path), 404, null],
      ["a download", () => api.download(path), 404, null],
      ["a look at it", () => api.stat(path), 404, null],
      ["a delete", () => api.remove(path), 404, null],
      ["a move to the Trash", () => api.trash(path), 404, null],
    ])("%s is refused and changes nothing", async (_what, act, status, message) => {
      const before = await tree(home);
      expect(await act()).toMatchObject(answered(status, message));
      expect(await tree(home)).toEqual(before);
    });

    it("its size is not there, and a search in it finds nothing", async () => {
      expect(await api.size(path)).toMatchObject({ status: 404 });
      const found = await send(http().get(`/api/files/search?${query(path)}&query=x`));
      expect(found).toMatchObject({ status: 200, body: { items: [] } });
    });

    it("is not where a file from the Trash goes back to", async () => {
      await fs.rm(join(home, "plain.txt"));
      await put(join(home, path), "gone");
      expect((await api.trash(path)).status).toBe(204);
      await fs.rm(join(home, "plain.txt"), { recursive: true });
      await put(join(home, "plain.txt"), "named");
      const before = await tree(home);
      expect(await api.restore("x")).toMatchObject(answered(400, "Not a folder"));
      expect(await tree(home)).toEqual(before);
    });
  });

  it.each(["out/x", "out/a/x"])("%s, below a link to a file outside the home, is a way out", async (path) => {
    const outside = await fs.mkdtemp(join(os.tmpdir(), "imb-outside-"));
    try {
      await put(join(outside, "secret.txt"), "secret");
      await put(join(home, "x.txt"), "named");
      await fs.symlink(join(outside, "secret.txt"), join(home, "out"));
      const before = await tree(home);
      for (const act of [
        () => api.list(path),
        () => api.read(path),
        () => api.save(path),
        () => api.upload(path),
        () => api.makeFolder(path),
        () => api.move("x.txt", path),
        () => api.copy("x.txt", path),
        () => api.remove(path),
      ]) {
        expect(await act()).toMatchObject({ status: 400, body: { message: "Path traversal detected" } });
      }
      expect(await tree(home)).toEqual(before);
      expect(await tree(outside)).toEqual({ [join(outside, "secret.txt")]: "secret" });
    } finally {
      await fs.rm(outside, { recursive: true, force: true });
    }
  });

  it("an upload says what becomes of the old file in one way only, and a wrong one leaves nothing behind", async () => {
    await put(join(home, "b.txt"), "named");
    const twice = http().post("/api/files/upload").field("root", "home").field("path", "b.txt");
    void twice.field("replaced", "trash").field("replaced", "trash");
    const wrong = [await api.upload("b.txt", "bin"), await send(twice.attach("file", Buffer.from("saved"), "f"))];
    for (const res of wrong) {
      expect(res).toMatchObject({ status: 400, body: { message: 'replaced may only be "trash", once' } });
    }
    expect(await tree(home)).toEqual({ [join(home, "b.txt")]: "named" });
  });

  it("a copy whose name with a number would be too long is refused, and numbered is yes or no", async () => {
    const name = "a".repeat(255);
    await put(join(home, name), "named");
    expect(await api.copy(name, name, true)).toMatchObject({ status: 400, body: { message: TOO_LONG } });
    expect((await api.copy(name, "b.txt", "yes")).status).toBe(400);
    expect(await fs.readdir(home)).toEqual([name]);
    expect(await api.copy(name, name, false)).toMatchObject({ status: 400 });
  });

  it("a name of 256 bytes is told so when it is asked for, too", async () => {
    for (const ask of [api.list, api.stat, api.size, api.read]) {
      expect(await ask(LONG)).toMatchObject({ status: 400, body: { message: TOO_LONG } });
    }
  });

  it.each(["..foo", "...", "..foo/a.txt", "..\\a.txt"])("%s goes to the Trash and comes back", async (path) => {
    await put(join(home, path), "named");
    const [top] = path.split("/");
    expect((await api.trash(top)).status).toBe(204);
    expect(await texts()).toEqual({});
    expect((await api.restore(top)).body).toEqual({ path: top });
    expect(await texts()).toEqual({ [path]: "named" });
  });

  describe("a folder and a link to it", () => {
    beforeEach(async () => {
      await put(join(home, "a/in/x.txt"), "named");
      await fs.symlink("a", join(home, "l"));
      await fs.symlink("l", join(home, "l2"));
    });

    it.each([
      ["a", "l/b"],
      ["a", "l2/b"],
      ["a", "l/new/b"],
      ["a", "l/in/b"],
      ["a/in", "l/in/b"],
      ["l/in", "a/in/b"],
    ])("%s is neither moved nor copied to %s, inside itself", async (from, to) => {
      const before = await tree(home);
      expect(await api.move(from, to)).toMatchObject({
        status: 400,
        body: { message: "Cannot move a folder into itself" },
      });
      expect(await api.copy(from, to)).toMatchObject({
        status: 400,
        body: { message: "Cannot copy a folder into itself" },
      });
      expect(await tree(home)).toEqual(before);
    });

    it("the link itself is not copied into the folder, and what is beside or below the folder still moves", async () => {
      const before = await tree(home);
      expect(await api.copy("l", "a/b")).toMatchObject({ body: { message: "Cannot copy a folder into itself" } });
      expect(await tree(home)).toEqual(before);
      expect((await api.copy("a", "ab")).status).toBe(201);
      expect((await api.move("ab", "l/ab")).status).toBe(201);
      expect((await api.move("l/in", "l/out")).status).toBe(201);
      expect(await tree(join(home, "a"))).toEqual({
        [join(home, "a/ab")]: null,
        [join(home, "a/ab/in")]: null,
        [join(home, "a/ab/in/x.txt")]: "named",
        [join(home, "a/out")]: null,
        [join(home, "a/out/x.txt")]: "named",
      });
    });
  });

  it.each([
    ["root", ["home", "home"], ["b.txt"], []],
    ["path", ["home"], ["b.txt", "c.txt"], []],
    ["expected", ["home"], ["b.txt"], ["1-1", "2-2"]],
  ])("an upload with its %s twice is refused, and leaves nothing behind", async (_what, roots, paths, versions) => {
    const bytes = `sent by ${home}`;
    const upload = http().post("/api/files/upload");
    for (const root of roots) void upload.field("root", root);
    for (const path of paths) void upload.field("path", path);
    for (const version of versions) void upload.field("expected", version);
    expect(await send(upload.attach("file", Buffer.from(bytes), "f"))).toMatchObject({
      status: 400,
      body: { message: "root, path and expected may come once" },
    });
    expect(await fs.readdir(home)).toEqual([]);
    const waiting = (await fs.readdir(os.tmpdir())).filter((name) => /^[0-9a-f]{32}$/.test(name));
    for (const name of waiting) {
      expect(await fs.readFile(join(os.tmpdir(), name), "utf8").catch(() => "")).not.toBe(bytes);
    }
  });

  /** All there is under `dir`: a file's text, a link's target, and null for a folder. */
  async function tree(dir: string, skip?: string): Promise<Record<string, string | null>> {
    const out: Record<string, string | null> = {};
    for (const d of await fs.readdir(dir, { withFileTypes: true })) {
      const path = join(dir, d.name);
      if (path === skip) continue;
      if (d.isDirectory()) {
        out[path] = null;
        Object.assign(out, await tree(path, skip));
      } else out[path] = d.isSymbolicLink() ? `-> ${await fs.readlink(path)}` : await fs.readFile(path, "utf8");
    }
    return out;
  }

  // The home lies two folders deep in the temporary one, and no path that is given to a change leads above that one:
  // if it were followed, it would land there. A path that leads further is given to the reading actions only.
  describe("a path that points out of the home", () => {
    let base: string;

    beforeEach(async () => {
      base = home;
      home = join(base, "a/home");
      process.env.FILES_ROOT = home;
      await put(join(base, "etc/passwd"), "kept outside");
      await put(join(base, "a/beside.txt"), "kept outside");
      await put(join(home, "mine.txt"), "mine");
      await put(join(home, "in/deep.txt"), "mine");
      await put(join(home, TRASH_DIR, "files/t.txt"), "trashed");
      await fs.symlink(join(base, "etc"), join(home, "out"));
      await fs.symlink("out", join(home, "out-again"));
      await fs.symlink(join(base, "gone"), join(home, "out-gone"));
    });

    afterEach(() => {
      home = base;
    });

    /** `t.txt` in the Trash says that it was at `path`. */
    async function trashedFrom(path: string): Promise<void> {
      const encoded = path.split("/").map(encodeURIComponent).join("/");
      const record = `[Trash Info]\nPath=${encoded}\nDeletionDate=2026-01-01T00:00:00\n`;
      await put(join(home, TRASH_DIR, "info/t.txt.trashinfo"), record);
    }

    const READS: Record<string, (path: string) => Promise<Reply>> = {
      list: api.list,
      stat: api.stat,
      size: api.size,
      read: api.read,
      download: api.download,
    };
    const MAKES: Record<string, (path: string) => Promise<Reply>> = {
      save: (path) => api.save(path),
      upload: (path) => api.upload(path),
      "upload, the old one to the Trash": (path) => api.upload(path, "trash"),
      "make a folder": api.makeFolder,
      "rename to": (path) => api.move("mine.txt", path),
      "copy to": (path) => api.copy("mine.txt", path),
      "copy a folder to": (path) => api.copy("in", path),
      "copy with a number to": (path) => api.copy("mine.txt", path, true),
      "copy a folder with a number to": (path) => api.copy("in", path, true),
      "restore to": async (path) => {
        await trashedFrom(path);
        return api.restore("t.txt");
      },
    };
    const TAKES: Record<string, (path: string) => Promise<Reply>> = {
      "rename from": (path) => api.move(path, "moved"),
      "copy from": (path) => api.copy(path, "copied"),
      "copy beside itself": (path) => api.copy(path, path, true),
      trash: api.trash,
      delete: api.remove,
      "restore by id": api.restore,
      "delete from the Trash": api.removeTrashed,
    };
    const ALL = { ...READS, ...MAKES, ...TAKES };

    /** Runs `action` and checks that nothing around the home changed or was told. */
    async function run(action: string, path: string): Promise<{ res: Reply; changed: string[] }> {
      await trashedFrom(path);
      const outside = await tree(base, home);
      const inside = await tree(home);
      const res = await ALL[action](path);
      expect(await tree(base, home)).toEqual(outside);
      expect(JSON.stringify(res.body) + String(res.body)).not.toContain("kept outside");
      const now = await tree(home);
      const names = [...new Set([...Object.keys(inside), ...Object.keys(now)])];
      return { res, changed: names.filter((name) => inside[name] !== now[name]) };
    }

    describe.each(Object.keys(ALL))("%s", (action) => {
      it.each([
        "../../etc/passwd",
        "in/../../../etc/passwd",
        "..",
        "../",
        "a\0/../../etc/passwd",
        "out/passwd",
        "out/new.txt",
        "out-again/passwd",
      ])("%j is refused", async (path) => {
        const { res, changed } = await run(action, path);
        expect(res.status).toBe(400);
        expect(changed).toEqual([]);
      });

      it.each(["out", "out-again", "out-gone", "out-gone/x.txt"])("%j, a link out, is never followed", async (path) => {
        const { res } = await run(action, path);
        expect(res.status).toBeLessThan(500);
        if (path === "out-gone/x.txt" && action in MAKES) {
          expect(res).toMatchObject({ status: 400, body: { message: "Not a folder" } });
        }
      });
    });

    it.each(Object.keys({ ...MAKES, ...TAKES }).flatMap((action) => ["", ".", "./"].map((path) => [action, path])))(
      "%s: %j is the home itself, and stays",
      async (action, path) => {
        const { res, changed } = await run(action, path);
        if (action.startsWith("upload") && path === "") {
          // With no path an upload takes the name it was sent with.
          expect(res).toMatchObject({ status: 201, body: { path: "f" } });
          expect(changed).toEqual([join(home, "f")]);
          return;
        }
        expect(res.status).toBe(400);
        expect(changed).toEqual([]);
      },
    );

    describe.each([
      ["..%2f..%2fetc%2fpasswd"],
      ["%2e%2e/%2e%2e/etc/passwd"],
      ["..\\..\\etc\\passwd"],
      ["etc/passwd"],
      ["(the temporary folder)/etc/passwd"],
    ])("%s is a name in the home", (shown) => {
      const pathOf = () => shown.replace("(the temporary folder)", base);

      it.each(Object.keys(MAKES))("%s", async (action) => {
        const { res, changed } = await run(action, pathOf());
        expect([200, 201]).toContain(res.status);
        expect(changed).toContain(join(home, pathOf()));
      });

      it.each(Object.keys({ ...READS, ...TAKES }))("%s finds nothing", async (action) => {
        const { res, changed } = await run(action, pathOf());
        const byId = action === "restore by id" || action === "delete from the Trash";
        const nothingThere = action === "delete from the Trash" ? 204 : 404;
        expect(res.status).toBe(byId && pathOf().includes("/") ? 400 : nothingThere);
        expect(changed).toEqual([]);
      });
    });

    it("the root of the disk is the home, too", async () => {
      expect((await api.list("/")).body).toEqual((await api.list("")).body);
      expect((await api.list("/")).body).toContainEqual(expect.objectContaining({ path: "mine.txt" }));
    });

    it.each(Object.keys(READS))("%s: a path from the root of the disk is looked for in the home", async (action) => {
      for (const [path, status] of [
        ["/etc/passwd", 404],
        ["//etc/passwd", 404],
        ["\\..\\..\\etc\\passwd", 404],
        ["/../../etc/passwd", 400],
      ] as const) {
        expect((await run(action, path)).res.status).toBe(status);
      }
      const forFolder = action === "read" || action === "download" ? 400 : 200;
      expect((await run(action, "/")).res.status).toBe(forFolder);
      expect((await run(action, "///")).res.status).toBe(forFolder);
    });
  });
});
