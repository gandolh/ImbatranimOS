import { required } from "../../lib/required";
import {
  ConflictException,
  InternalServerErrorException,
  Injectable,
  Logger,
  NotFoundException,
  OnModuleInit,
} from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { randomBytes } from "crypto";
import { promises as fs } from "fs";
import { tmpdir } from "os";
import { dirname, join, posix, relative, resolve, sep } from "path";

import type { Env } from "../../config/env.schema";
import { DbService } from "../../db/db.service";
import { AppDataService } from "../app-data/app-data.service";
import { RecentService } from "../files/recent.service";
import { AppTokens } from "../app-identity/app-tokens";
import { FileGrants } from "../app-identity/file-grants.service";
import { InstalledApps } from "../app-identity/installed-apps";
import { z } from "zod";

import { loadCatalog, type Catalog, type CatalogApp, type Descriptor } from "./catalog";
import { MarketplaceServers, type ServerSpec } from "./marketplace-servers.service";
import { PendingInspections } from "./pending-inspections";
import { fetchArchive, unpackArchive } from "./prebuilt";
import { readManifestJson, manifestVersion } from "./manifest-file";
import { NATIVE_MANIFEST_VERSION, parseNativeManifest } from "./native-manifest";
import { isAppId, recordedBuild, recordedKitApp } from "./recorded-build";
import { runStep } from "./run-step";
import { isUrlAppId, type AppSource } from "./source-url";
import { readNativeUrlRow, retiredUrlApp, type UrlTrust } from "./url-app-record";
import { isVerified, loadVerified, verifiedEntry, type VerifiedList } from "./verified";

const FETCH_TIMEOUT_MS = 5 * 60_000;
const BUILD_TIMEOUT_MS = 15 * 60_000;
const NPM_CACHE_CAP_BYTES = 256 * 1024 * 1024;
export const MAX_SERVED_BYTES = 256 * 1024 * 1024;

export function marketplaceAppsDir(dbPath: string): string {
  if (dbPath === ":memory:") {
    return join(tmpdir(), `imbatranim-apps-${process.pid}`);
  }
  return join(dirname(dbPath), "apps");
}

export type JobState = "queued" | "fetching" | "building" | "failed";

export interface Job {
  state: JobState;
  reason?: string;
}

export interface InstalledRow {
  id: string;
  ref: string;
  build_id: string;
  root: string;
  entry: string;
  entries: string | null;
  installed_at: number;
  runtime: "native" | "sandboxed";
  source: string | null;
  manifest: string | null;
}

export interface ListingProblem {
  file: string;
  problem: string;
  appId?: string;
  retired?: { name: string; source: AppSource | null };
}

export interface MarketplaceApp {
  id: string;
  descriptorId: string;
  descriptorName: string;
  name: string;
  description: string;
  meta: string[];
  type: Descriptor["type"];
  icon: string;
  window: CatalogApp["window"];
  capabilities: CatalogApp["capabilities"];
  multiInstance: boolean;
  opens: string[];
  background: boolean;
  commandSources: boolean;
  minSystemVersion: number;
  sharedKit: number | null;
  catalogSharedKit: number | null;
  ref: string;
  runtime: "native";
  source?: AppSource;
  trust?: UrlTrust & { verified: boolean };
  installed: {
    ref: string;
    buildId: string;
    installedAt: number;
    entryPath?: string;
    stylePaths?: string[];
    missing: boolean;
  } | null;
  job: Job | null;
  server: ReturnType<MarketplaceServers["status"]>;
}

export type StepRunner = (
  label: string,
  argv: readonly string[],
  cwd: string,
  env: NodeJS.ProcessEnv,
  timeoutMs: number,
) => Promise<boolean>;

interface Known {
  d: Descriptor;
  url: { source: AppSource; trust: UrlTrust } | null;
}

type BuildTarget =
  | { kind: "catalog"; d: Descriptor }
  | {
      kind: "url";
      d: Descriptor | null;
      manifest: unknown;
      source: AppSource;
      trust: UrlTrust;
      fetched: { dir: string; buildId: string } | null;
    };

const PASSED_THROUGH = ["PATH", "LANG", "LC_ALL", "TZ"] as const;

@Injectable()
export class MarketplaceService implements OnModuleInit {
  private readonly logger = new Logger(MarketplaceService.name);
  private readonly jobs = new Map<string, Job>();
  private readonly urlJobs = new Map<string, Known>();
  private queue: Promise<void> = Promise.resolve();

  constructor(
    private readonly dbs: DbService,
    private readonly config: ConfigService<Env, true>,
    private readonly servers: MarketplaceServers,
    private readonly pendings: PendingInspections,
    private readonly data: AppDataService,
    private readonly appTokens: AppTokens,
    private readonly grants: FileGrants,
    private readonly installed: InstalledApps,
    private readonly recent: RecentService,
  ) {}

  async onModuleInit(): Promise<void> {
    const { descriptors, problems } = this.catalog();
    for (const p of problems) {
      this.logger.warn(`Skipped marketplace/${p.file}: ${p.problem}`);
    }
    const verified = this.verified();
    if (verified.problem) {
      this.logger.warn(`marketplace/verified.json verifies nothing: ${verified.problem}`);
    }
    if (descriptors.size > 0) {
      this.logger.log(`Marketplace catalog: ${[...descriptors.keys()].join(", ")}`);
    }
    await this.sweepStaleBuilds();
  }

  appsDir(): string {
    return marketplaceAppsDir(this.dbs.path());
  }

  catalog(): Catalog {
    return loadCatalog(resolve(this.config.get("MARKETPLACE_DIR")), {
      allowLocalRepos: this.config.get("MARKETPLACE_ALLOW_LOCAL_REPOS"),
    });
  }

  verified(): VerifiedList {
    return loadVerified(resolve(this.config.get("MARKETPLACE_DIR")), {
      allowLocalRepos: this.config.get("MARKETPLACE_ALLOW_LOCAL_REPOS"),
    });
  }

  private known(id: string): Known | null {
    const d = this.catalog().descriptors.get(id);
    if (d) return { d, url: null };
    if (!isUrlAppId(id)) return null;
    const row = this.row(id);
    if (row?.runtime !== "native") return null;
    const record = this.nativeUrlRecord(row);
    return record.ok
      ? {
          d: record.descriptor,
          url: { source: record.source, trust: record.trust },
        }
      : null;
  }

  private nativeUrlRecord(row: InstalledRow) {
    return readNativeUrlRow(row, {
      allowLocalRepos: this.config.get("MARKETPLACE_ALLOW_LOCAL_REPOS"),
    });
  }

  isInstalling(id: string): boolean {
    const job = this.jobs.get(id);
    return !!job && job.state !== "failed";
  }

  row(id: string): InstalledRow | undefined {
    return this.dbs.db.prepare("SELECT * FROM marketplace_apps WHERE id = ?").get(id) as InstalledRow | undefined;
  }

  private rows(): InstalledRow[] {
    return this.dbs.db.prepare("SELECT * FROM marketplace_apps ORDER BY id").all() as InstalledRow[];
  }

  buildDir(id: string, buildId: string): string {
    return join(this.appsDir(), `${id}@${buildId}`);
  }

  private logPath(id: string): string {
    return join(this.appsDir(), `${id}.log`);
  }

  async list(): Promise<{
    apps: MarketplaceApp[];
    problems: ListingProblem[];
  }> {
    const { descriptors, problems: catalogProblems } = this.catalog();
    const problems: ListingProblem[] = [...catalogProblems];
    const verified = this.verified();
    if (verified.problem) {
      problems.push({
        file: "verified.json",
        problem: `${verified.problem}; no app from a URL is verified`,
      });
    }
    const rows = new Map(this.rows().map((r) => [r.id, r]));
    const out: MarketplaceApp[] = [];
    for (const d of descriptors.values()) {
      out.push(...(await this.entriesOf(d, rows.get(d.id), null, verified)));
    }
    for (const row of rows.values()) {
      if (row.runtime === "sandboxed") {
        const retired = retiredUrlApp(row);
        problems.push({
          file: row.id,
          problem: `${retired.name} is a prebuilt app from a URL, which this OS no longer supports: uninstall it`,
          appId: row.id,
          retired,
        });
        continue;
      }
      if (isUrlAppId(row.id)) {
        const record = this.nativeUrlRecord(row);
        if (record.ok) {
          out.push(
            ...(await this.entriesOf(record.descriptor, row, { source: record.source, trust: record.trust }, verified)),
          );
        } else {
          problems.push({
            file: row.id,
            problem: `installed from a URL, but its stored ${record.damaged} is damaged: uninstall it`,
            appId: row.id,
          });
        }
        continue;
      }
      if (descriptors.has(row.id)) continue;
      problems.push({
        file: `${row.id}.json`,
        problem: "installed, but no longer in the catalog: uninstall it",
        appId: row.id,
      });
    }
    for (const [id, k] of this.urlJobs) {
      if (!rows.has(id) || rows.get(id)?.runtime === "sandboxed")
        out.push(...(await this.entriesOf(k.d, undefined, k.url, verified)));
    }
    return { apps: out, problems };
  }

  private async entriesOf(
    d: Descriptor,
    row: InstalledRow | undefined,
    url: Known["url"],
    verified: VerifiedList,
  ): Promise<MarketplaceApp[]> {
    const out: MarketplaceApp[] = [];
    let ref = d.source.ref;
    let trust: MarketplaceApp["trust"];
    if (url) {
      const commit = row?.ref ?? url.source.commit;
      ref = verifiedEntry(verified, url.source.repo, url.source.subdir)?.commit ?? commit;
      trust = {
        ...url.trust,
        verified: isVerified(verified, { ...url.source, commit }),
      };
    }
    const recorded = row ? recordedBuild(row) : null;
    for (const a of d.apps) {
      let installed: MarketplaceApp["installed"] = null;
      const built = recorded?.entries.get(a.id);
      if (row) {
        const served = (p: string) => `marketplace/apps/${d.id}/b/${row.build_id}/${urlPath(p)}`;
        installed = {
          ref: row.ref,
          buildId: row.build_id,
          installedAt: row.installed_at,
          ...(built !== undefined && {
            entryPath: served(built.entry),
            stylePaths: built.styles.map(served),
          }),
          missing:
            built === undefined ||
            !(await exists(
              join(
                this.buildDir(d.id, row.build_id),
                row.root,
                required(recorded, "the recorded build").output,
                built.entry,
              ),
            )),
        };
      }
      out.push({
        id: a.id,
        descriptorId: d.id,
        descriptorName: d.name,
        name: a.name,
        description: a.description,
        meta: a.meta,
        type: d.type,
        icon: a.icon,
        window: a.window,
        capabilities: a.capabilities,
        multiInstance: a.multiInstance,
        opens: a.opens,
        background: built ? built.background : a.background,
        commandSources: built ? built.commandSources : a.commandSources,
        minSystemVersion: d.minSystemVersion,
        sharedKit: built ? built.sharedKit : d.sharedKit,
        catalogSharedKit: d.sharedKit,
        ref,
        runtime: "native",
        ...(url && { source: url.source, trust }),
        installed,
        job: this.jobs.get(d.id) ?? null,
        server: this.servers.status(d.id),
      });
    }
    return out;
  }

  async log(id: string): Promise<string> {
    if (!isAppId(id)) throw new NotFoundException();
    const build = await fs.readFile(this.logPath(id), "utf8").catch(() => "");
    const server = this.servers.output(id);
    return server ? `${build}\n── server ──\n${server}` : build;
  }

  async servedFile(id: string, buildId: string, segments: string[]): Promise<string> {
    const row = this.known(id) ? this.row(id) : undefined;
    if (!row || row.runtime !== "native" || row.build_id !== buildId) {
      throw new NotFoundException();
    }
    return resolveServed(this.servedRoot(row), segments);
  }

  servedRoot(row: InstalledRow): string {
    return join(
      this.buildDir(row.id, row.build_id),
      row.root,
      row.entries != null ? row.entry : posix.dirname(row.entry),
    );
  }

  refuseUnlessNative(id: string): void {
    const runtime = this.row(id)?.runtime;
    if (runtime === "sandboxed" || (isUrlAppId(id) && runtime !== "native")) {
      throw new NotFoundException();
    }
  }

  serverSpec(id: string): ServerSpec {
    const d = this.known(id)?.d;
    const row = d ? this.row(id) : undefined;
    if (!d || !row) throw new NotFoundException();
    if (!d.server) throw new ConflictException(`${d.name} has no server`);
    if (this.jobs.has(id) && this.jobs.get(id)?.state !== "failed") {
      throw new ConflictException(`${d.name} is being installed`);
    }
    const cwd = join(this.buildDir(id, row.build_id), row.root);
    return {
      command: d.server.command,
      cwd,
      env: this.childEnv({ NODE_ENV: "production" }),
      health: d.server.health,
      portEnv: d.server.portEnv,
    };
  }

  install(id: string): Job {
    this.refuseUnlessNative(id);
    const known = this.known(id);
    if (!known) throw new NotFoundException(`No app "${id}" in the catalog`);
    const { d, url } = known;
    if (this.isInstalling(id)) {
      throw new ConflictException(`${d.name} is already being installed`);
    }
    if (!url) return this.enqueue(id, { kind: "catalog", d });
    const verified = this.verified();
    const listed = verifiedEntry(verified, url.source.repo, url.source.subdir);
    const commit = listed?.commit ?? url.source.commit;
    return this.enqueue(id, {
      kind: "url",
      d: null,
      manifest: null,
      source: { ...url.source, commit },
      trust: listed ? { by: "verified", at: Date.now() } : url.trust,
      fetched: null,
    });
  }

  installFromUrl(id: string, target: Extract<BuildTarget, { kind: "url" }> & { d: Descriptor }): Job {
    if (this.isInstalling(id)) {
      throw new ConflictException(`${target.d.name} is already being installed`);
    }
    this.urlJobs.set(id, {
      d: target.d,
      url: { source: target.source, trust: target.trust },
    });
    return this.enqueue(id, target);
  }

  isVerified(source: AppSource): boolean {
    return isVerified(this.verified(), source);
  }

  async listed(id: string): Promise<MarketplaceApp[]> {
    return (await this.list()).apps.filter((a) => a.descriptorId === id);
  }

  private enqueue(id: string, target: BuildTarget): Job {
    const job: Job = { state: "queued" };
    this.jobs.set(id, job);
    this.queue = this.queue
      .then(() => this.build(id, target, job))
      .catch(async (err: unknown) => {
        job.state = "failed";
        job.reason = err instanceof Error ? err.message : String(err);
        this.logger.error(`Installing ${id} failed: ${job.reason}`);
        if (target.kind === "url" && target.fetched) {
          await fs.rm(target.fetched.dir, { recursive: true, force: true }).catch(() => undefined);
        }
      });
    return job;
  }

  settled(): Promise<void> {
    return this.queue;
  }

  runQueued<T>(work: () => Promise<T>): Promise<T> {
    const result = this.queue.then(work);
    this.queue = result.then(
      () => undefined,
      () => undefined,
    );
    return result;
  }

  async uninstall(id: string, { removeData = false }: { removeData?: boolean } = {}): Promise<void> {
    if (!isAppId(id)) throw new NotFoundException();
    const job = this.jobs.get(id);
    if (job && job.state !== "failed") {
      throw new ConflictException("It is being installed; wait for that to finish");
    }
    const row = this.row(id);
    if (!row && !job) throw new NotFoundException();
    const apps = appsOfRow(row, id);
    await this.installed.whileLeaving(apps, async () => {
      for (const app of apps) {
        this.appTokens.revokeApp(app);
        this.grants.revokeApp(app);
      }
      await this.servers.stop(id);
      if (removeData) {
        try {
          await this.data.removeFolders(apps, KEPT_DATA_KINDS);
        } catch (err) {
          throw new InternalServerErrorException(
            `Its data could not be removed, so it is still installed: ${String(err)}`,
          );
        }
        this.recent.removeApps(apps);
      }
      this.dbs.db.prepare("DELETE FROM marketplace_apps WHERE id = ?").run(id);
      this.jobs.delete(id);
      this.urlJobs.delete(id);
      await this.removeBuilds(id, null);
      await fs.rm(this.logPath(id), { force: true });
      await this.data.removeCaches(apps);
    });
  }

  private async build(id: string, target: BuildTarget, job: Job): Promise<void> {
    const url = target.kind === "url" ? target : null;
    const repo = url ? url.source.repo : required(target.d, "the descriptor").source.repo;
    const commit = url ? url.source.commit : required(target.d, "the descriptor").source.ref;
    const subdir = url ? url.source.subdir : required(target.d, "the descriptor").source.subdir;
    const buildId = url?.fetched?.buildId ?? `${commit.slice(0, 12)}-${randomBytes(4).toString("hex")}`;
    const dir = this.buildDir(id, buildId);
    const log: string[] = [];
    const writeLog = () => fs.writeFile(this.logPath(id), log.join("\n"), { mode: 0o600 });
    const fail = async (reason: string) => {
      job.state = "failed";
      job.reason = reason;
      log.push(`\n✗ ${reason}`);
      await writeLog().catch(() => undefined);
      await fs.rm(dir, { recursive: true, force: true });
    };
    const step = async (
      label: string,
      argv: readonly string[],
      cwd: string,
      env: NodeJS.ProcessEnv,
      timeoutMs: number,
    ): Promise<boolean> => {
      log.push(`$ ${argv.join(" ")}`);
      const result = await runStep(argv, { cwd, env, timeoutMs });
      if (result.output) log.push(result.output.trimEnd());
      await writeLog();
      if (!result.ok) {
        await fail(`${label}: ${result.reason ?? "failed"}`);
        return false;
      }
      return true;
    };

    await this.prepareDirs();
    const emptied = await trimNpmCache(join(this.appsDir(), ".cache", "npm"));
    if (emptied > 0) log.push(`Emptied npm's cache (over ${NPM_CACHE_CAP_BYTES / 1024 / 1024} MB)`);
    log.push(
      `Installing ${target.d?.name ?? id} from ${repo} at ${commit}` +
        (url ? ` (${url.trust.by === "verified" ? "verified" : "trusted by you"})` : ""),
    );

    job.state = "fetching";
    if (url?.fetched) {
      log.push(`Using the checked clone (${buildId})`);
    } else {
      await fs.mkdir(dir, { recursive: true });
      if (!(await this.fetchCommit(dir, repo, commit, step, fail))) return;
    }

    const rootRel = subdir ? posix.normalize(subdir) : "";
    const root = join(dir, rootRel);
    if (!(await isDirectoryWithin(dir, root))) {
      await fail(`${subdir} is not a directory in the repository`);
      return;
    }

    let d: Descriptor;
    let manifest: unknown = null;
    if (!url) d = required(target.d, "the descriptor");
    else if (url.d) {
      d = url.d;
      manifest = url.manifest;
    } else {
      const read = await this.readNativeManifest(root, url.source);
      if (!read.ok) {
        await fail(read.problem);
        return;
      }
      d = read.d;
      manifest = read.manifest;
    }
    if (d.id !== id) {
      await fail(`The app at ${commit} is not ${id}`);
      return;
    }

    job.state = "building";
    const env = this.childEnv({});
    const prebuilt = url ? undefined : d.build.prebuilt;
    const unpacked = prebuilt ? await this.unpackPrebuilt(prebuilt, root, d.build.output, log) : false;
    if (unpacked) await writeLog();
    if (
      !unpacked &&
      ((d.build.install && !(await step("Installing dependencies", d.build.install, root, env, BUILD_TIMEOUT_MS))) ||
        !(await step("Building", d.build.command, root, env, BUILD_TIMEOUT_MS)))
    ) {
      return;
    }

    const output = d.build.output;
    let realRoot: string;
    let realOutput: string | null = null;
    try {
      realRoot = await fs.realpath(root);
    } catch {
      await fail("The build removed the app's own directory");
      return;
    }
    try {
      const real = await fs.realpath(join(root, output));
      if (isInside(realRoot, real) && (await fs.stat(real)).isDirectory()) {
        realOutput = real;
      }
    } catch {
      // Reported below, as the first entry it does not hold.
    }
    for (const a of d.apps) {
      for (const file of [a.entry, ...a.styles]) {
        if (!realOutput || !(await isFileWithin(realOutput, file))) {
          await fail(`The build did not produce ${posix.join(output, file)}`);
          return;
        }
      }
    }
    const servedBytes = await directorySize(required(realOutput, "the built output"), realRoot);
    if (servedBytes > MAX_SERVED_BYTES) {
      await fail(
        `The build output is ${Math.round(servedBytes / 1048576)} MB; the most an app may serve is ${MAX_SERVED_BYTES / 1048576} MB`,
      );
      return;
    }

    if (!d.server) {
      const removed = await removeDependencies(dir, required(realOutput, "the built output"));
      if (removed > 0)
        log.push(`Removed the build's dependencies (${removed} node_modules folder${removed === 1 ? "" : "s"})`);
    } else if (d.server.install) {
      if (!(await step("Installing the server's dependencies", d.server.install, root, env, BUILD_TIMEOUT_MS))) {
        return;
      }
    }

    await this.servers.stop(id);
    const suite = d.schemaVersion === 2;
    const kit = d.sharedKit;
    this.dbs.db
      .prepare(
        `INSERT INTO marketplace_apps (id, ref, build_id, root, entry, entries, installed_at, runtime, source, manifest)
         VALUES (@id, @ref, @build_id, @root, @entry, @entries, @installed_at, 'native', @source, @manifest)
         ON CONFLICT (id) DO UPDATE SET ref = excluded.ref, build_id = excluded.build_id,
           root = excluded.root, entry = excluded.entry, entries = excluded.entries,
           installed_at = excluded.installed_at, runtime = excluded.runtime,
           source = excluded.source, manifest = excluded.manifest`,
      )
      .run({
        id,
        ref: commit,
        build_id: buildId,
        root: rootRel === "." ? "" : rootRel,
        entry: suite ? output : posix.join(output, d.apps[0].entry),
        entries: suite
          ? JSON.stringify(
              Object.fromEntries(
                d.apps.map((a) => [
                  a.id,
                  kit === null
                    ? a.entry
                    : ({
                        entry: a.entry,
                        styles: a.styles,
                        sharedKit: kit,
                        ...(a.background && { background: true as const }),
                        ...(a.commandSources && {
                          commandSources: true as const,
                        }),
                      } satisfies z.infer<typeof recordedKitApp>),
                ]),
              ),
            )
          : null,
        installed_at: Date.now(),
        source: url ? JSON.stringify({ ...url.source, trust: url.trust }) : null,
        manifest: url ? JSON.stringify(manifest) : null,
      });
    this.jobs.delete(id);
    this.urlJobs.delete(id);
    log.push(`\n✓ Installed ${d.name} (${buildId})`);
    await writeLog();
    await this.removeBuilds(id, buildId);
    this.logger.log(`Installed ${id} at ${commit}`);
  }

  private async readNativeManifest(
    root: string,
    source: AppSource,
  ): Promise<{ ok: true; d: Descriptor; manifest: unknown } | { ok: false; problem: string }> {
    let raw: unknown;
    try {
      raw = await readManifestJson(root, source.subdir ? `${source.subdir} in ${source.repo}` : source.repo);
    } catch (err) {
      return { ok: false, problem: (err as Error).message };
    }
    if (manifestVersion(raw) !== NATIVE_MANIFEST_VERSION) {
      return {
        ok: false,
        problem: `At ${source.commit.slice(0, 7)} the app's imbatranim.json is not version ${NATIVE_MANIFEST_VERSION}, the only one this OS installs.`,
      };
    }
    const parsed = parseNativeManifest(raw, source, {
      allowLocalRepos: this.config.get("MARKETPLACE_ALLOW_LOCAL_REPOS"),
    });
    return parsed.ok ? { ok: true, d: parsed.descriptor, manifest: raw } : { ok: false, problem: parsed.problem };
  }

  async fetchCommit(
    dir: string,
    repo: string,
    commit: string,
    step: StepRunner,
    fail: (reason: string) => Promise<void>,
    beforeCheckout?: (gitEnv: NodeJS.ProcessEnv) => Promise<boolean>,
  ): Promise<boolean> {
    const gitEnv = this.gitEnv(repo);
    if (
      !(await step("git init", gitArgv("init", "-q"), dir, gitEnv, 30_000)) ||
      !(await step(
        "Fetching the source",
        gitArgv("fetch", "-q", "--depth", "1", "--no-tags", "--", repo, commit),
        dir,
        gitEnv,
        FETCH_TIMEOUT_MS,
      )) ||
      (beforeCheckout && !(await beforeCheckout(gitEnv))) ||
      !(await step("Checking out", gitArgv("checkout", "-q", "--detach", "FETCH_HEAD"), dir, gitEnv, 60_000))
    ) {
      return false;
    }
    const head = await runStep(gitArgv("rev-parse", "HEAD"), {
      cwd: dir,
      env: gitEnv,
      timeoutMs: 30_000,
    });
    if (head.output.trim() !== commit) {
      await fail(`The fetched commit is ${head.output.trim() || "unknown"}, not ${commit}`);
      return false;
    }
    return true;
  }

  private async unpackPrebuilt(
    prebuilt: NonNullable<Descriptor["build"]["prebuilt"]>,
    root: string,
    output: string,
    log: string[],
  ): Promise<boolean> {
    const archive = join(this.appsDir(), ".cache", "tmp", `prebuilt-${randomBytes(6).toString("hex")}.tgz`);
    const target = join(root, output);
    const skip = (reason: string) => {
      log.push(`The published build was not used: ${reason}. Building from source instead.`);
      return false;
    };
    log.push(`Downloading the published build: ${prebuilt.url}`);
    try {
      const fetched = await fetchArchive(prebuilt.url, prebuilt.sha256, archive, FETCH_TIMEOUT_MS);
      if (!fetched.ok) return skip(fetched.reason);
      if (!(await plainFolders(root, posix.dirname(output)))) return skip(`a folder on the way to ${output} is a link`);
      await fs.rm(target, { recursive: true, force: true });
      await fs.mkdir(dirname(target), { recursive: true });
      const got = await unpackArchive(archive, target);
      log.push(
        `Unpacked the published build: ${got.files} files, ${(got.bytes / 1048576).toFixed(1)} MB, its SHA-256 the descriptor's`,
      );
      return true;
    } catch (err) {
      await fs.rm(target, { recursive: true, force: true }).catch(() => undefined);
      return skip(err instanceof Error ? err.message : String(err));
    } finally {
      await fs.rm(archive, { force: true }).catch(() => undefined);
    }
  }

  childEnv(extra: NodeJS.ProcessEnv): NodeJS.ProcessEnv {
    const cache = join(this.appsDir(), ".cache");
    const env: NodeJS.ProcessEnv = {};
    for (const name of PASSED_THROUGH) {
      if (process.env[name] !== undefined) env[name] = process.env[name];
    }
    env.PATH ??= "/usr/local/bin:/usr/bin:/bin";
    return {
      ...env,
      HOME: join(cache, "home"),
      TMPDIR: join(cache, "tmp"),
      npm_config_cache: join(cache, "npm"),
      npm_config_update_notifier: "false",
      npm_config_fund: "false",
      npm_config_audit: "false",
      CI: "1",
      ...extra,
    };
  }

  gitEnv(repo: string): NodeJS.ProcessEnv {
    return this.childEnv({
      GIT_TERMINAL_PROMPT: "0",
      GIT_CONFIG_NOSYSTEM: "1",
      GIT_CONFIG_GLOBAL: "/dev/null",
      GIT_ALLOW_PROTOCOL: new URL(repo).protocol === "file:" ? "file" : "https",
    });
  }

  async prepareDirs(): Promise<void> {
    const cache = join(this.appsDir(), ".cache");
    for (const d of ["home", "tmp", "npm"]) {
      await fs.mkdir(join(cache, d), { recursive: true, mode: 0o700 });
    }
  }

  async removeBuilds(id: string, keep: string | null): Promise<void> {
    const names = await fs.readdir(this.appsDir()).catch(() => [] as string[]);
    for (const name of names) {
      if (name.startsWith(`${id}@`) && name !== `${id}@${keep}` && !this.pendings.holds(name)) {
        await fs.rm(join(this.appsDir(), name), {
          recursive: true,
          force: true,
        });
      }
    }
  }

  private async sweepStaleBuilds(): Promise<void> {
    const live = new Set(this.rows().map((r) => `${r.id}@${r.build_id}`));
    const names = await fs.readdir(this.appsDir()).catch(() => [] as string[]);
    for (const name of names) {
      if (name.includes("@") && !live.has(name)) {
        await fs.rm(join(this.appsDir(), name), {
          recursive: true,
          force: true,
        });
      }
    }
  }
}

const KEPT_DATA_KINDS = ["config", "data", "state"] as const;

function appsOfRow(row: InstalledRow | undefined, id: string): string[] {
  const apps = row ? recordedBuild(row)?.entries.keys() : undefined;
  return apps ? [...apps] : [id];
}

function urlPath(p: string): string {
  return p.split("/").map(encodeURIComponent).join("/");
}

async function isFileWithin(realDir: string, rel: string): Promise<boolean> {
  try {
    const real = await fs.realpath(join(realDir, rel));
    return isInside(realDir, real) && (await fs.stat(real)).isFile();
  } catch {
    return false;
  }
}

export function gitArgv(...args: string[]): string[] {
  return ["git", "-c", "core.hooksPath=/dev/null", ...args];
}

export function isInside(root: string, path: string): boolean {
  const rel = relative(root, path);
  return rel !== "" && !rel.startsWith("..") && !rel.startsWith(sep);
}

export async function isDirectoryWithin(dir: string, path: string): Promise<boolean> {
  try {
    const realDir = await fs.realpath(dir);
    const realPath = await fs.realpath(path);
    if (!isInside(realDir, realPath) && realPath !== realDir) return false;
    return (await fs.stat(realPath)).isDirectory();
  } catch {
    return false;
  }
}

export async function resolveServed(servedRoot: string, segments: string[]): Promise<string> {
  if (
    segments.length === 0 ||
    segments.some((s) => s === "" || s.startsWith(".") || s.includes("/") || s.includes("\\") || s.includes("\0"))
  ) {
    throw new NotFoundException();
  }
  try {
    const realRoot = await fs.realpath(servedRoot);
    const abs = await fs.realpath(join(servedRoot, ...segments));
    if (!isInside(realRoot, abs)) throw new Error("outside");
    if (!(await fs.stat(abs)).isFile()) throw new Error("not a file");
    return abs;
  } catch {
    throw new NotFoundException();
  }
}

export async function exists(path: string): Promise<boolean> {
  try {
    await fs.stat(path);
    return true;
  } catch {
    return false;
  }
}

export async function directorySize(dir: string, within: string, cap = MAX_SERVED_BYTES): Promise<number> {
  if (!isInside(within, dir) && dir !== within) return Infinity;
  let total = 0;
  const stack = [dir];
  while (stack.length > 0 && total <= cap) {
    const current = stack.pop();
    if (current === undefined) break;
    for (const entry of await fs.readdir(current, { withFileTypes: true })) {
      const path = join(current, entry.name);
      if (entry.isDirectory()) stack.push(path);
      else if (entry.isFile()) total += (await fs.lstat(path)).size;
    }
  }
  return total;
}

async function plainFolders(root: string, rel: string): Promise<boolean> {
  let at = root;
  for (const part of rel === "." ? [] : rel.split("/")) {
    at = join(at, part);
    try {
      if (!(await fs.lstat(at)).isDirectory()) return false;
    } catch {
      return true;
    }
  }
  return true;
}

export async function trimNpmCache(cache: string, cap = NPM_CACHE_CAP_BYTES): Promise<number> {
  const size = await directorySize(cache, cache, cap).catch(() => 0);
  if (size <= cap) return 0;
  await fs.rm(cache, { recursive: true, force: true });
  await fs.mkdir(cache, { recursive: true, mode: 0o700 });
  return size;
}

export async function removeDependencies(dir: string, output: string): Promise<number> {
  let removed = 0;
  const stack = [await fs.realpath(dir)];
  while (stack.length > 0) {
    const current = stack.pop();
    if (current === undefined) break;
    const entries = await fs.readdir(current, { withFileTypes: true }).catch(() => []);
    for (const entry of entries) {
      if (!entry.isDirectory() || entry.name === ".git") continue;
      const path = join(current, entry.name);
      if (path === output) continue;
      if (entry.name === "node_modules" && !isInside(path, output)) {
        const ok = await fs.rm(path, { recursive: true, force: true }).then(
          () => true,
          () => false,
        );
        if (ok) removed++;
      } else {
        stack.push(path);
      }
    }
  }
  return removed;
}

export { isAppId, recordedBuild, type RecordedApp } from "./recorded-build";
