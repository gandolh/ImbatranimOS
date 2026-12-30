import type { ConfigService } from "@nestjs/config";
import { ConflictException, NotFoundException } from "@nestjs/common";
import * as fs from "fs/promises";
import * as os from "os";
import { join } from "path";
import type { Env } from "../../config/env.schema";
import { DbService } from "../../db/db.service";
import { namesOwnBuild } from "./installed-build";
import { MarketplaceService } from "./marketplace.service";

const SHA = "0123456789abcdef0123456789abcdef01234567";
const BUILD = `${SHA.slice(0, 12)}-01234567`;
const good = { id: "hollow", build_id: BUILD, root: "", entry: "dist/index.js" };
const FOREIGN = [
  ["a build id that climbs out", { build_id: "x/../../../Documents" }],
  ["a build id of another form", { build_id: "latest" }],
  ["a root that climbs out", { root: "../../Documents" }],
  ["an absolute root", { root: "/etc" }],
  ["an entry that climbs out", { entry: "../../../Documents/index.js" }],
] as const;

describe("namesOwnBuild", () => {
  it("knows what an install writes", () => {
    expect(namesOwnBuild(good)).toBe(true);
    expect(namesOwnBuild({ ...good, id: "x-0123456789ab", root: "apps/hollow", entry: "dist" })).toBe(true);
  });

  it.each(FOREIGN)("refuses %s", (_, change) => {
    expect(namesOwnBuild({ ...good, ...change })).toBe(false);
  });
});

describe("the Store, with a row that names no build of its own", () => {
  let home: string;
  let dbs: DbService;
  let store: MarketplaceService;

  beforeEach(async () => {
    home = await fs.mkdtemp(join(os.tmpdir(), "imb-store-"));
    await fs.mkdir(join(home, "catalog"));
    await fs.mkdir(join(home, "system"));
    await fs.mkdir(join(home, "Documents", "dist"), { recursive: true });
    await fs.writeFile(join(home, "Documents", "dist", "index.js"), "mine");
    await fs.writeFile(join(home, "Documents", "index.js"), "mine");
    await fs.writeFile(
      join(home, "catalog", "hollow.json"),
      JSON.stringify({
        schemaVersion: 1,
        id: "hollow",
        name: "Hollow",
        type: "service",
        runtime: "native",
        source: { repo: "https://example.com/r.git", ref: SHA },
        build: { command: ["npm", "run", "build"], entry: "dist/index.js" },
        server: { command: ["node", "server.js"], portEnv: "PORT" },
        capabilities: [],
        minSystemVersion: 2,
      }),
    );
    const settings: Record<string, unknown> = {
      DB_PATH: join(home, "system", "db.sqlite"),
      MARKETPLACE_DIR: join(home, "catalog"),
      MARKETPLACE_ALLOW_LOCAL_REPOS: false,
    };
    const config = { get: (key: string) => settings[key] } as unknown as ConfigService<Env, true>;
    dbs = new DbService(config);
    dbs.onModuleInit();
    const unused = {} as never;
    const servers = { status: () => null } as never;
    store = new MarketplaceService(dbs, config, servers, unused, unused, unused, unused, unused, unused);
  });

  afterEach(async () => {
    dbs.onApplicationShutdown();
    await fs.rm(home, { recursive: true, force: true });
  });

  const install = async (change: Partial<typeof good>): Promise<void> => {
    const row = { ...good, ...change };
    dbs.db
      .prepare("INSERT INTO marketplace_apps (id, ref, build_id, root, entry, installed_at) VALUES (?, ?, ?, ?, ?, 1)")
      .run(row.id, SHA, row.build_id, row.root, row.entry);
    await fs.mkdir(join(home, "system", "apps", `hollow@${BUILD}`, "dist"), { recursive: true });
    await fs.mkdir(join(home, "system", "apps", "hollow@x"), { recursive: true });
    await fs.writeFile(join(home, "system", "apps", `hollow@${BUILD}`, "dist", "index.js"), "the build");
  };

  it("runs and serves the build a good row names", async () => {
    await install({});

    expect(await store.servedFile("hollow", BUILD, ["index.js"])).toMatch(
      /hollow@0123456789ab-01234567\/dist\/index\.js$/,
    );
    expect(store.serverSpec("hollow").cwd).toBe(join(home, "system", "apps", `hollow@${BUILD}`));
    expect((await store.list()).apps[0].installed?.missing).toBe(false);
  });

  it.each(FOREIGN)("runs and serves nothing for %s, and offers a reinstall", async (_, change) => {
    await install(change);
    const { build_id: buildId } = { ...good, ...change };

    await expect(store.servedFile("hollow", buildId, ["index.js"])).rejects.toThrow(NotFoundException);
    expect(() => store.serverSpec("hollow")).toThrow(ConflictException);
    expect((await store.list()).apps[0].installed?.missing).toBe(true);
  });
});
