import type { ConfigService } from "@nestjs/config";
import { ConflictException, Logger, NotFoundException } from "@nestjs/common";
import * as fs from "fs/promises";
import * as os from "os";
import { join } from "path";
import type { Env } from "../../config/env.schema";
import { DbService } from "../../db/db.service";
import { InstalledApps } from "../app-identity/installed-apps";
import { MarketplaceServers } from "./marketplace-servers.service";
import { MarketplaceUrlApps } from "./marketplace-url.service";
import { MarketplaceService } from "./marketplace.service";
import { parseNativeManifest } from "./native-manifest";
import { PendingInspections } from "./pending-inspections";
import { deriveAppId } from "./source-url";

const SHA = "0123456789abcdef0123456789abcdef01234567";
const REPO = "https://example.com/r.git";
const SERVER = `require("http").createServer((_, res) => res.end()).listen(process.env.PORT, process.env.HOST);
process.on("SIGTERM", () => setTimeout(() => process.exit(), 500));`;

const URL_ID = deriveAppId(REPO, null);
/** What an app from a URL says of itself, at the root of its source. */
const MANIFEST = {
  schemaVersion: 2,
  name: "Notes",
  type: "static",
  build: { command: ["node", "-e", "0"], entry: "dist/app.mjs" },
  capabilities: [],
  minSystemVersion: 2,
};
const CUT_OFF = { state: "failed", reason: "The server restarted before this was installed. Install it again." };

/**
 * The paths that `.claude/skills/verify-app-installs` found, on the real code. A path that breaks a rule is a test that
 * is expected to fail (`it.failing`). Today none does. The fetch is a stand-in that writes the app's files; an app's server is one too,
 * but for the test that is about it.
 */
describe("the Marketplace, in the orders the model found", () => {
  let home: string;
  let config: ConfigService<Env, true>;
  let dbs: DbService;
  let store: MarketplaceService;
  let pendings: PendingInspections;
  let servers: MarketplaceServers;
  /** The waits for a server's end that have not ended, oldest first. Null: none waits. */
  let stops: (() => void)[] | null;
  let fetchFails: boolean;
  let removalFails: boolean;
  /** The commit of each fetch. */
  let fetches: string[];

  const standIn = {
    status: () => ({ state: "stopped" }),
    output: () => "",
    stop: () => (stops === null ? Promise.resolve() : new Promise<void>((r) => stops?.push(r))),
  } as unknown as MarketplaceServers;

  const writeApp = async (dir: string) => {
    await fs.mkdir(join(dir, "dist"), { recursive: true });
    await fs.writeFile(join(dir, "dist", "app.mjs"), "export function mount() {}");
    await fs.writeFile(join(dir, "server.cjs"), SERVER);
    await fs.writeFile(join(dir, "imbatranim.json"), JSON.stringify(MANIFEST));
  };

  const start = (db: DbService, held: PendingInspections, run: MarketplaceServers) => {
    const revoke = { revokeApp: () => undefined } as never;
    const removeFolders = () => (removalFails ? Promise.reject(new Error("no")) : Promise.resolve());
    const data = { removeFolders, removeCaches: () => Promise.resolve() } as never;
    const recent = { removeApps: () => undefined } as never;
    const installed = new InstalledApps(db, config);
    const made = new MarketplaceService(db, config, run, held, data, revoke, revoke, installed, recent);
    jest.spyOn(made, "fetchCommit").mockImplementation(async (dir, _repo, commit, _step, fail) => {
      fetches.push(commit);
      if (fetchFails) await fail("Fetching the source: no network");
      else await writeApp(dir);
      return !fetchFails;
    });
    return made;
  };

  const openDb = () => {
    const db = new DbService(config);
    db.onModuleInit();
    return db;
  };

  /** Ends the backend where it is, with the database as it is then, and starts another one on the same files. */
  const restart = async () => {
    dbs.onApplicationShutdown();
    for (const stop of stops ?? []) stop();
    stops = null;
    await store.settled();
    dbs = openDb();
    pendings = new PendingInspections();
    store = start(dbs, pendings, standIn);
    await store.onModuleInit();
  };

  beforeEach(async () => {
    home = await fs.mkdtemp(join(os.tmpdir(), "imb-replay-"));
    await fs.mkdir(join(home, "catalog"));
    await fs.mkdir(join(home, "system"));
    const command = ["node", "-e", "0"];
    const app = {
      schemaVersion: 1,
      id: "demo",
      name: "Demo",
      type: "service",
      runtime: "native",
      source: { repo: REPO, ref: SHA },
      build: { command, entry: "dist/app.mjs" },
      server: { command: ["node", "server.cjs"], portEnv: "PORT" },
      capabilities: [],
      minSystemVersion: 2,
    };
    await fs.writeFile(join(home, "catalog", "demo.json"), JSON.stringify(app));
    const settings: Record<string, unknown> = {
      DB_PATH: join(home, "system", "db.sqlite"),
      MARKETPLACE_DIR: join(home, "catalog"),
      MARKETPLACE_ALLOW_LOCAL_REPOS: false,
    };
    config = { get: (key: string) => settings[key] } as unknown as ConfigService<Env, true>;
    dbs = openDb();
    pendings = new PendingInspections();
    servers = new MarketplaceServers();
    stops = null;
    fetchFails = false;
    removalFails = false;
    fetches = [];
    store = start(dbs, pendings, standIn);
  });

  afterEach(async () => {
    for (const stop of stops ?? []) stop();
    stops = null;
    await store.settled();
    await servers.onModuleDestroy();
    dbs.onApplicationShutdown();
    await fs.rm(home, { recursive: true, force: true });
  });

  /** Asks for an install. False when it is refused because the app is busy: then nothing was accepted. */
  const install = () => {
    try {
      store.install("demo");
      return true;
    } catch (err) {
      if (err instanceof ConflictException) return false;
      throw err;
    }
  };

  const installed = async () => {
    install();
    await store.settled();
    expect(await listed()).toMatchObject({ installed: { missing: false }, job: null });
  };

  const listed = async (from = store) => {
    const { installed, job } = (await from.list()).apps[0];
    return { installed, job };
  };

  /** A checked app from a URL, "Notes", that waits for Install or Cancel, with its clone on the disk. */
  const checked = async (build: string) => {
    const source = { url: REPO, repo: REPO, ref: "main", commit: SHA, subdir: null };
    const parsed = parseNativeManifest(MANIFEST, source, { allowLocalRepos: false });
    if (!parsed.ok) throw new Error(parsed.problem);
    const buildId = `${SHA.slice(0, 12)}-${build}`;
    const dir = store.buildDir(URL_ID, buildId);
    await writeApp(dir);
    const native = { descriptor: parsed.descriptor, manifest: MANIFEST };
    return pendings.add({ id: URL_ID, buildId, dir, root: "", source, native });
  };

  const installFromUrl = async (build: string) => {
    await new MarketplaceUrlApps(store, config, pendings).install(await checked(build), true);
  };

  /** Goes on once `count` waits for a server's end have begun. */
  const waiting = async (count: number) => {
    for (let i = 0; i < 300 && (stops?.length ?? 0) < count; i++) await new Promise((r) => setTimeout(r, 10));
    expect(stops).toHaveLength(count);
  };

  it("an install accepted during an uninstall ends as the app or as a failure in the list", async () => {
    await installed();
    stops = [];
    const uninstall = store.uninstall("demo");
    fetchFails = true;
    const accepted = install();
    stops[0]();
    await uninstall;
    await store.settled();

    const { installed: app, job } = await listed();
    expect({ accepted, seen: app !== null || job?.state === "failed" }).toEqual({ accepted, seen: accepted });
  });

  it("an app installed during an uninstall has its files", async () => {
    await installed();
    stops = [];
    const uninstall = store.uninstall("demo");
    if (install()) await waiting(2);
    stops[0]();
    await uninstall;
    stops[1]?.();
    await store.settled();

    expect((await listed()).installed?.missing ?? false).toBe(false);
  });

  it("an app that was uninstalled last does not come back", async () => {
    await installed();
    let free = () => {};
    const before = store.runQueued(() => new Promise<void>((r) => (free = r)));
    stops = [];
    const first = store.uninstall("demo");
    if (install()) {
      stops[0]();
      await first;
      install();
      free();
      await waiting(2);
      stops[1]();
      await waiting(3);
    }
    const last = store.uninstall("demo").then(
      () => true,
      () => false,
    );
    for (const stop of [...stops].reverse()) stop();
    const gone = await last;
    free();
    await Promise.all([first, before]);
    await store.settled();

    expect({ gone, row: gone && store.row("demo") !== undefined }).toEqual({ gone, row: false });
  });

  it("an app's server does not run on after its uninstall, though a window asks for it meanwhile", async () => {
    store = start(dbs, pendings, servers);
    await installed();
    const ask = () => servers.acquire("demo", () => store.serverSpec("demo")).catch(() => null);
    expect(await ask()).not.toBeNull();
    const uninstall = store.uninstall("demo");
    await ask();
    await uninstall;

    expect(servers.status("demo").state).toBe("stopped");
  });

  it("an app being uninstalled says so to an install, to one from its URL and to a window that wants its server", async () => {
    const urlApps = new MarketplaceUrlApps(store, config, pendings);
    await urlApps.install(await checked("00000001"), true);
    await installed();
    const update = await checked("00000002");
    const refusal = async (ask: () => unknown) => {
      try {
        await ask();
      } catch (err) {
        if (err instanceof ConflictException) return err.message;
        throw err;
      }
      return null;
    };
    stops = [];
    const uninstalls = [store.uninstall("demo"), store.uninstall(URL_ID)];

    const demo = "Demo is being uninstalled; wait for that to finish";
    expect(await refusal(() => store.install("demo"))).toBe(demo);
    expect(await refusal(() => store.serverSpec("demo"))).toBe(demo);
    expect(await refusal(() => urlApps.install(update, true))).toBe(
      "Notes is being uninstalled; wait for that to finish",
    );
    for (const stop of stops) stop();
    stops = null;
    await Promise.all(uninstalls);

    await urlApps.install(update, true);
    await store.settled();
    expect((await store.listed(URL_ID))[0]).toMatchObject({ installed: { missing: false }, job: null });
  });

  it("an app takes an install again once its last uninstall has ended, also one that failed", async () => {
    await installed();
    stops = [];
    removalFails = true;
    const failed = store.uninstall("demo", { removeData: true });
    const second = store.uninstall("demo", { removeData: true });
    stops[0]();
    await expect(failed).rejects.toThrow("it is still installed");
    expect(install()).toBe(false);

    stops[1]();
    await expect(second).rejects.toThrow("it is still installed");
    stops = null;
    await installed();
  });

  it("an app can't be uninstalled while its install waits, and stays installed", async () => {
    await installed();
    stops = [];
    install();
    await expect(store.uninstall("demo")).rejects.toThrow(ConflictException);
    await waiting(1);
    stops[0]();
    await store.settled();
    expect(await listed()).toMatchObject({ installed: { missing: false }, job: null });
  });

  it("an install that a restart cut off is a failure in the list, and Install works", async () => {
    stops = [];
    install();
    await waiting(1);
    await restart();
    expect(await listed()).toEqual({ installed: null, job: CUT_OFF });

    await installed();
    await restart();
    expect(await listed()).toMatchObject({ installed: { missing: false }, job: null });
  });

  it("an app from a URL whose install a restart cut off stays in the list, and a new check installs it", async () => {
    stops = [];
    await installFromUrl("00000001");
    await waiting(1);
    await restart();
    const source = { url: REPO, repo: REPO, ref: "main", commit: SHA, subdir: null };
    expect(await store.listed(URL_ID)).toMatchObject([
      { name: "Notes", source, trust: { by: "owner", verified: false }, installed: null, job: CUT_OFF },
    ]);
    expect((await store.list()).problems).toEqual([]);

    await installFromUrl("00000002");
    await store.settled();
    await restart();
    expect(await store.listed(URL_ID)).toMatchObject([{ name: "Notes", installed: { missing: false }, job: null }]);
  });

  it("an app from a URL that is installed again by its id ends as the app", async () => {
    await installFromUrl("00000001");
    await store.settled();
    stops = [];
    store.install(URL_ID);
    await waiting(1);
    stops[0]();
    await store.settled();

    expect(fetches).toEqual([SHA]);
    expect(await store.listed(URL_ID)).toMatchObject([{ name: "Notes", installed: { missing: false }, job: null }]);
  });

  it("an app from a URL whose reinstall a restart cut off is still installed, with the failure beside it", async () => {
    await installFromUrl("00000001");
    await store.settled();
    stops = [];
    store.install(URL_ID);
    await waiting(1);
    await restart();

    expect(await store.listed(URL_ID)).toMatchObject([{ name: "Notes", installed: { missing: false }, job: CUT_OFF }]);
  });

  it("an install that had failed before the restart is still a failure, and its log says why", async () => {
    fetchFails = true;
    install();
    await store.settled();
    expect((await listed()).job).toEqual({ state: "failed", reason: "Fetching the source: no network" });
    await restart();

    expect(await listed()).toEqual({ installed: null, job: CUT_OFF });
    expect(await store.log("demo")).toContain("no network");
  });

  it("an update that a restart cut off says so, and the app it was for is still there", async () => {
    await installed();
    stops = [];
    install();
    await waiting(1);
    await restart();
    expect(await listed()).toMatchObject({ installed: { missing: false }, job: CUT_OFF });
  });

  it("an install that was left unended before the app was installed is no failure of that app", async () => {
    await installed();
    // A version from before the table installs an app and leaves the kept install where it is.
    dbs.db.exec("INSERT INTO marketplace_installs (id, accepted_at) SELECT id, installed_at - 1 FROM marketplace_apps");
    await restart();

    expect(await listed()).toMatchObject({ installed: { missing: false }, job: null });
    expect(dbs.db.prepare("SELECT id FROM marketplace_installs").all()).toEqual([]);
  });

  it("an update that a restart cut off says so, also when the clock went back since the app was installed", async () => {
    await installed();
    dbs.db.prepare("UPDATE marketplace_apps SET installed_at = ?").run(Date.now() + 3_600_000);
    stops = [];
    install();
    await waiting(1);
    await restart();
    expect((await listed()).job).toEqual(CUT_OFF);
  });

  it("a failure that was cleared does not come back with the next restart", async () => {
    stops = [];
    install();
    await waiting(1);
    await installFromUrl("00000001");
    await restart();
    expect(await store.listed(URL_ID)).toHaveLength(1);
    await store.uninstall("demo");
    await store.uninstall(URL_ID);
    await restart();

    expect(await listed()).toEqual({ installed: null, job: null });
    expect(await store.listed(URL_ID)).toEqual([]);
  });

  it("a failure that was dismissed leaves the app, its log and the other failures, and does not come back with the next restart", async () => {
    await installed();
    const app = store.row("demo");
    stops = [];
    install();
    await waiting(1);
    await installFromUrl("00000001");
    await restart();
    expect((await listed()).job).toEqual(CUT_OFF);
    const log = await store.log("demo");
    store.dismissFailure("demo");
    expect(await listed()).toMatchObject({ installed: { missing: false }, job: null });
    await restart();

    expect(await listed()).toMatchObject({ installed: { missing: false }, job: null });
    expect(store.row("demo")).toEqual(app);
    expect(log).toContain("Installing Demo");
    expect(await store.log("demo")).toBe(log);
    expect(await store.listed(URL_ID)).toMatchObject([{ name: "Notes", installed: null, job: CUT_OFF }]);
  });

  it("an update that waits or runs can't be dismissed, and ends as the app", async () => {
    await installed();
    stops = [];
    install();
    expect(() => store.dismissFailure("demo")).toThrow(ConflictException);
    await waiting(1);
    expect(() => store.dismissFailure("demo")).toThrow(ConflictException);
    expect((await listed()).job).toEqual({ state: "building" });
    stops[0]();
    await store.settled();
    expect(await listed()).toMatchObject({ installed: { missing: false }, job: null });
  });

  it("there is nothing to dismiss for an app that did not fail, one that isn't installed and one that isn't there", async () => {
    await installed();
    expect(() => store.dismissFailure("demo")).toThrow(NotFoundException);
    expect(() => store.dismissFailure("nobody")).toThrow(NotFoundException);
    await store.uninstall("demo");
    fetchFails = true;
    install();
    await store.settled();
    expect(() => store.dismissFailure("demo")).toThrow(NotFoundException);
    expect((await listed()).job).toMatchObject({ state: "failed" });
  });

  it("an app from a URL whose failure was dismissed isn't in the list after a restore from before it was installed", async () => {
    const copy = join(home, "copy.sqlite");
    dbs.snapshotTo(copy);
    await installFromUrl("00000001");
    await store.settled();
    const spoilt = await checked("00000002");
    await fs.rm(join(store.buildDir(URL_ID, `${SHA.slice(0, 12)}-00000002`), "dist"), { recursive: true });
    await new MarketplaceUrlApps(store, config, pendings).install(spoilt, true);
    await store.settled();
    expect((await store.listed(URL_ID))[0].job).toMatchObject({ state: "failed" });
    store.dismissFailure(URL_ID);
    expect(await store.listed(URL_ID)).toMatchObject([{ installed: { missing: false }, job: null }]);
    dbs.replaceWith(copy);

    expect(await store.listed(URL_ID)).toEqual([]);
  });

  it("an install that a backup holds unended is a failure in the list after a restore", async () => {
    stops = [];
    install();
    await waiting(1);
    const copy = join(home, "copy.sqlite");
    dbs.snapshotTo(copy);
    stops[0]();
    await store.settled();
    stops = null;
    await store.uninstall("demo");
    dbs.replaceWith(copy);

    expect(await listed()).toEqual({ installed: null, job: CUT_OFF });
  });

  describe("an app from a URL that did not finish installing and whose kept record no longer reads", () => {
    const LINE = {
      problem: "from a URL, did not finish installing, and its stored record is damaged. Clear it",
      appId: URL_ID,
      neverInstalled: true,
    };
    let warnings: string[];
    let warn: jest.SpyInstance;

    beforeEach(() => {
      warnings = [];
      warn = jest.spyOn(Logger.prototype, "warn").mockImplementation((line: string) => void warnings.push(line));
    });

    afterEach(() => warn.mockRestore());

    const problems = async () => (await store.list()).problems;

    /** Cuts the installs of "demo" and of the app from a URL off, and one column of the latter's record in half. */
    const cutOffWithDamaged = async (column: "manifest" | "source") => {
      stops = [];
      install();
      await waiting(1);
      await installFromUrl("00000001");
      const half = `${column} = substr(${column}, 1, length(${column}) / 2)`;
      dbs.db.prepare(`UPDATE marketplace_installs SET ${half} WHERE id = ?`).run(URL_ID);
      await restart();
      expect(await problems()).toHaveLength(1);
    };

    it("has a line that names its repository when its manifest is damaged, and the rest of the list is as it was", async () => {
      await cutOffWithDamaged("manifest");

      expect(await problems()).toEqual([{ file: "example.com/r.git", ...LINE }]);
      expect(await store.listed(URL_ID)).toEqual([]);
      expect(await listed()).toEqual({ installed: null, job: CUT_OFF });
      expect(warnings).toEqual([
        `${URL_ID}, from a URL, did not finish installing, and its stored manifest is damaged`,
      ]);
    });

    it("has a line that names its id when its source is damaged", async () => {
      await cutOffWithDamaged("source");

      expect(await problems()).toEqual([{ file: URL_ID, ...LINE }]);
      expect(warnings).toEqual([`${URL_ID}, from a URL, did not finish installing, and its stored source is damaged`]);
    });

    it("goes when it is cleared, and does not come back with the next restart", async () => {
      await cutOffWithDamaged("manifest");
      await store.uninstall(URL_ID);
      expect(await problems()).toEqual([]);
      await restart();

      expect(await problems()).toEqual([]);
      expect(await listed()).toEqual({ installed: null, job: CUT_OFF });
      expect(warnings).toHaveLength(1);
    });

    it("goes when a new check installs it", async () => {
      await cutOffWithDamaged("source");
      await installFromUrl("00000002");
      expect(await problems()).toEqual([]);
      await store.settled();

      expect(await problems()).toEqual([]);
      expect(await store.listed(URL_ID)).toMatchObject([{ installed: { missing: false }, job: null }]);
    });

    it("is not an installed one: a reinstall keeps no manifest, and a damaged row has its own words", async () => {
      await installFromUrl("00000001");
      await store.settled();
      fetchFails = true;
      store.install(URL_ID);
      await store.settled();
      await restart();
      expect(await store.listed(URL_ID)).toMatchObject([{ installed: { missing: false }, job: CUT_OFF }]);
      expect(await problems()).toEqual([]);

      dbs.db.prepare("UPDATE marketplace_apps SET manifest = '{' WHERE id = ?").run(URL_ID);
      const problem = "installed from a URL, but its stored manifest is damaged. Uninstall it";
      expect(await problems()).toEqual([{ file: URL_ID, problem, appId: URL_ID }]);
      expect(warnings).toEqual([]);
    });

    it("is not one that a restore took away after its reinstall had failed", async () => {
      const copy = join(home, "copy.sqlite");
      dbs.snapshotTo(copy);
      await installFromUrl("00000001");
      await store.settled();
      fetchFails = true;
      store.install(URL_ID);
      await store.settled();
      dbs.replaceWith(copy);

      expect(await problems()).toEqual([]);
    });
  });

  it("an app's row and its accepted install change together, or neither does", async () => {
    const refuse = (what: string) =>
      dbs.db.exec(
        `CREATE TRIGGER refused BEFORE ${what} ON marketplace_installs BEGIN SELECT RAISE(ABORT, 'disk full'); END`,
      );
    refuse("INSERT");
    expect(() => store.install("demo")).toThrow("disk full");
    expect(await listed()).toEqual({ installed: null, job: null });
    dbs.db.exec("DROP TRIGGER refused");

    refuse("DELETE");
    install();
    await store.settled();
    const after = await listed();
    expect(after.installed).toBeNull();
    expect(after.job).toMatchObject({ state: "failed" });
    expect(after.job?.reason).toContain("disk full");
    dbs.db.exec("DROP TRIGGER refused");

    await installed();
    fetchFails = true;
    install();
    await store.settled();
    refuse("DELETE");
    await expect(store.uninstall("demo")).rejects.toThrow("disk full");
    expect(store.row("demo")).toBeDefined();
  });

  it("the clean-up of one install leaves the clone of the next one that was accepted", async () => {
    const urlApps = new MarketplaceUrlApps(store, config, pendings);
    const [one, two] = [await checked("00000001"), await checked("00000002")];
    jest.spyOn(store, "removeBuilds").mockImplementationOnce(async (app, keep) => {
      await urlApps.install(two, true);
      await store.removeBuilds(app, keep);
    });
    await urlApps.install(one, true);
    await store.settled();
    await store.settled();

    expect((await store.listed(URL_ID))[0]).toMatchObject({ installed: { missing: false }, job: null });
  });

  /** The build folders of the app from a URL, by the last part of their name. */
  const builds = async () =>
    (await fs.readdir(store.appsDir())).filter((name) => name.startsWith(`${URL_ID}@`)).map((name) => name.slice(-8));

  it("the clone of an accepted install goes when its build fails, and counts as any other build once it is installed", async () => {
    await installFromUrl("00000001");
    await store.settled();
    expect(await builds()).toEqual(["00000001"]);

    const spoilt = await checked("00000002");
    await fs.rm(join(store.buildDir(URL_ID, `${SHA.slice(0, 12)}-00000002`), "dist"), { recursive: true });
    await new MarketplaceUrlApps(store, config, pendings).install(spoilt, true);
    await store.settled();
    expect((await store.listed(URL_ID))[0].job).toMatchObject({ state: "failed" });
    expect(await builds()).toEqual(["00000001"]);

    await installFromUrl("00000003");
    await store.settled();
    expect(await builds()).toEqual(["00000003"]);
  });

  it("an app that is uninstalled in the moment after its install leaves no build", async () => {
    jest.spyOn(store, "removeBuilds").mockImplementationOnce(async (app, keep) => {
      await store.uninstall(app);
      await store.removeBuilds(app, keep);
    });
    await installFromUrl("00000001");
    await store.settled();

    expect(await store.listed(URL_ID)).toEqual([]);
    expect(await builds()).toEqual([]);
  });

  describe("Install on the row of an app from a URL that a restart cut off", () => {
    const ACCEPTED = "SELECT source, manifest FROM marketplace_installs WHERE id = ?";
    const cutOff = async () => {
      stops = [];
      await installFromUrl("00000001");
      await waiting(1);
      await restart();
      fetches = [];
      return dbs.db.prepare(ACCEPTED).get(URL_ID) as { source: string; manifest: string };
    };

    it("builds the commit that was checked, on the trust it was given", async () => {
      const accepted = await cutOff();
      const other = "fedcba9876543210fedcba9876543210fedcba98";
      const newer = { repo: REPO, subdir: null, commit: other, note: "" };
      jest.spyOn(store, "verified").mockReturnValue({ commit: other, apps: [newer], problem: null });
      store.install(URL_ID);
      await store.settled();

      expect((await store.listed(URL_ID))[0]).toMatchObject({ installed: { missing: false }, job: null });
      expect(fetches).toEqual([SHA]);
      expect(store.row(URL_ID)).toMatchObject({ ref: SHA, ...accepted });
      expect(JSON.parse(accepted.source)).toMatchObject({ commit: SHA, trust: { by: "owner" } });
    });

    it("leaves it in the list when it is cut off or fails again, and takes no second install meanwhile", async () => {
      const accepted = await cutOff();
      stops = [];
      store.install(URL_ID);
      expect(() => store.install(URL_ID)).toThrow("Notes is already being installed");
      await waiting(1);
      await restart();
      expect(await store.listed(URL_ID)).toMatchObject([{ name: "Notes", installed: null, job: CUT_OFF }]);
      expect(dbs.db.prepare(ACCEPTED).get(URL_ID)).toEqual(accepted);

      fetchFails = true;
      store.install(URL_ID);
      await store.settled();
      const failed = { state: "failed", reason: "Fetching the source: no network" };
      expect(await store.listed(URL_ID)).toMatchObject([{ name: "Notes", installed: null, job: failed }]);

      fetchFails = false;
      store.install(URL_ID);
      await store.settled();
      expect((await store.listed(URL_ID))[0]).toMatchObject({ installed: { missing: false }, job: null });
    });

    it("is not the road of an app that is installed: that one follows the verified list, also when its last update failed", async () => {
      await installFromUrl("00000001");
      await store.settled();
      const spoilt = await checked("00000002");
      await fs.rm(join(store.buildDir(URL_ID, `${SHA.slice(0, 12)}-00000002`), "dist"), { recursive: true });
      await new MarketplaceUrlApps(store, config, pendings).install(spoilt, true);
      await store.settled();
      expect(dbs.db.prepare(ACCEPTED).get(URL_ID)).toBeDefined();
      const newer = { repo: REPO, subdir: null, commit: "f".repeat(40), note: "" };
      jest.spyOn(store, "verified").mockReturnValue({ commit: newer.commit, apps: [newer], problem: null });
      store.install(URL_ID);
      await store.settled();
      expect(fetches).toEqual([newer.commit]);
    });

    it("answers 404 for a record that no longer reads, and for every other road into an app without a build", async () => {
      await cutOff();
      expect(() => store.serverSpec(URL_ID)).toThrow(NotFoundException);
      await expect(store.servedFile(URL_ID, `${SHA.slice(0, 12)}-00000001`, ["app.mjs"])).rejects.toThrow(
        NotFoundException,
      );
      dbs.db.prepare("UPDATE marketplace_installs SET manifest = '{' WHERE id = ?").run(URL_ID);
      expect(() => store.install(URL_ID)).toThrow(NotFoundException);
      expect(() => store.install(deriveAppId("https://example.com/other.git", null))).toThrow(NotFoundException);
    });
  });
});
