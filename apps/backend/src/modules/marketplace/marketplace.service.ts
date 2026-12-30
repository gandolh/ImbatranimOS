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
import { basename, dirname, join, posix, relative, resolve, sep } from "path";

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
import { fetchFailure } from "./fetch-failure";
import { fetchArchive, unpackArchive } from "./prebuilt";
import { readManifestJson, manifestVersion } from "./manifest-file";
import { namesOwnBuild } from "./installed-build";
import type { InstalledRow } from "./installed-row";
import { NATIVE_MANIFEST_VERSION, parseNativeManifest } from "./native-manifest";
import { isAppId, recordedBuild, recordedKitApp } from "./recorded-build";
import { runStep, type StepResult } from "./run-step";
import { isUrlAppId, type AppSource } from "./source-url";
import { readAcceptedUrlInstall, readNativeUrlRow, retiredUrlApp, type UrlTrust } from "./url-app-record";
import { isVerified, loadVerified, verifiedEntry, type VerifiedList } from "./verified";

const FETCH_TIMEOUT_MS = 5 * 60_000;
const BUILD_TIMEOUT_MS = 15 * 60_000;
const NPM_CACHE_CAP_BYTES = 256 * 1024 * 1024;
const CUT_OFF = "The server restarted before this was installed. Install it again.";
/** Reads for every source: it stands in for a stored manifest, to read the source beside it alone. */
const READABLE_MANIFEST = {
  schemaVersion: NATIVE_MANIFEST_VERSION,
  name: "App",
  type: "static",
  build: { command: ["true"], entry: "dist/app.mjs" },
  capabilities: [],
  minSystemVersion: 1,
};
/** The most a build may leave in the directory it serves from. */
export const MAX_SERVED_BYTES = 256 * 1024 * 1024;

/**
 * Where installed apps live: beside the database, so on the home volume
 * (`~/.imbatranim/apps`) in the image. Each build is its own directory,
 * `<id>@<buildId>`; the database row names the live one. The backup leaves the
 * whole directory out: it is rebuilt from the catalog.
 */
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

/**
 * Something the listing could not show as an app: a catalog file that did not
 * parse, or an installed app that cannot run. `appId` is set for the latter:
 * it is still installed, and `DELETE marketplace/apps/:appId` removes it.
 * `retired` marks a leftover prebuilt app from a URL, which this OS no longer
 * runs, with its name and source as far as its row still reads.
 * `neverInstalled` marks a failed install from a URL whose stored record no
 * longer reads: the same `DELETE` clears it.
 */
export interface ListingProblem {
  file: string;
  problem: string;
  appId?: string;
  retired?: { name: string; source: AppSource | null };
  neverInstalled?: true;
}

/**
 * What the Marketplace pane and the desktop's registry read: one app. A
 * version 2 descriptor lists one per item of its `apps`, each
 * carrying the descriptor's ref, type, install, job and server.
 */
export interface MarketplaceApp {
  id: string;
  /**
   * The descriptor that installs it, and what the routes keyed by `:id`
   * (install, uninstall, log, lease, server, built files) take. Equal to
   * `id` for a version 1 descriptor's app and for a URL app.
   */
  descriptorId: string;
  /** The descriptor's name: the pane's heading for a suite. `name` otherwise. */
  descriptorName: string;
  name: string;
  description: string;
  meta: string[];
  type: Descriptor["type"];
  icon: string;
  window: CatalogApp["window"];
  capabilities: CatalogApp["capabilities"];
  /** Whether a second launch opens a second window. False unless the descriptor says so. */
  multiInstance: boolean;
  /** The file types it offers to open (Open With). Empty when none. */
  opens: string[];
  /**
   * A kit app whose module exports `Background`, which the desktop mounts
   * with no window. Installed: what the live build declared, like
   * `sharedKit`. False for a mount app and a URL app; older desktops ignore it.
   */
  background: boolean;
  /** A kit app whose module exports `commandSources`, read like `background`. */
  commandSources: boolean;
  minSystemVersion: number;
  /**
   * The shared kit version a kit app was built against, or null
   * for an app that exports `mount`. Installed: what the live build was made
   * against, so the desktop runs it the way it was built until a reinstall.
   * Not installed: what the descriptor says now.
   */
  sharedKit: number | null;
  /**
   * What the catalog's descriptor says now, whatever was built.
   * Beside an installed `sharedKit` it tells the desktop whether a rebuild
   * at the same ref would fix a kit mismatch. Null for an app that exports
   * `mount` and for a URL app. Older desktops ignore it.
   */
  catalogSharedKit: number | null;
  /** The commit the catalog pins now; for a URL app, the installed one. */
  ref: string;
  /** It runs in the desktop's page: a catalog app, or an app from a URL built from source. */
  runtime: "native";
  /** Where a URL app came from. Absent for a catalog app. */
  source?: AppSource;
  /**
   * A URL app that runs natively: how it came to be trusted at its installed
   * commit when it was installed (`by`, `at`, the stored record), and whether
   * the verified list this OS carries names that commit now (`verified`).
   * The badge reads `verified` first, so an entry a later release drops stops
   * showing as Verified. Absent for a catalog app.
   */
  trust?: UrlTrust & { verified: boolean };
  installed: {
    ref: string;
    buildId: string;
    installedAt: number;
    /**
     * What the desktop imports, relative to the API's base (`/api`). Absent
     * when the live build recorded no module for the app.
     */
    entryPath?: string;
    /**
     * A kit app's stylesheets, served paths like {@link entryPath} (brief
     * 163). Empty for a mount app; absent with `entryPath`.
     */
    stylePaths?: string[];
    /** The build's directory is gone (a restored backup leaves it out): reinstall. */
    missing: boolean;
  } | null;
  job: Job | null;
  server: ReturnType<MarketplaceServers["status"]>;
}

/**
 * Runs one command of a fetch or a build and says whether it worked. The
 * caller decides what a failure means: the catalog's install logs it and
 * fails the job, a URL check throws the HTTP error the pane shows.
 */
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
      /** The descriptor at the commit being built, once known. */
      d: Descriptor | null;
      /** Its `imbatranim.json` as read, when `d` is known. */
      manifest: unknown;
      source: AppSource;
      trust: UrlTrust;
      /** A clone a URL check already fetched at the commit: built in place. */
      fetched: { dir: string; buildId: string } | null;
    };

const PASSED_THROUGH = ["PATH", "LANG", "LC_ALL", "TZ"] as const;

/**
 * The marketplace: installs the apps the in-repo catalog
 * describes, by cloning each at its pinned commit and building it in the live
 * container.
 *
 * What keeps this from being "run anything from the internet" is the catalog:
 * an id that is not described there cannot be installed or served, and the
 * descriptor fixes the repository, the commit and the commands. An app from a
 * URL built from source goes through the same installer once the verified
 * list names its commit or the owner trusts it (`MarketplaceUrlApps`); its
 * descriptor is its `imbatranim.json` at that commit, kept with its row. A build still
 * runs that repository's code (its npm scripts) as this user, which is the
 * weight the brief accepted; it does so with a minimal environment, its own
 * HOME and npm cache (so no secret of the backend's and no `~/.npmrc` token
 * reaches it), a deadline, and its own process group.
 */
@Injectable()
export class MarketplaceService implements OnModuleInit {
  private readonly logger = new Logger(MarketplaceService.name);
  private readonly jobs = new Map<string, Job>();
  /**
   * A URL app's install queued or failed before it has a row: what the
   * listing shows for its job, and what Clear forgets.
   */
  private readonly urlJobs = new Map<string, Known>();
  /**
   * The descriptors being uninstalled, with how many uninstalls each has. Such an app takes no install, whose job and
   * build the uninstall would delete, and starts no server, which would outlive it.
   */
  private readonly uninstalling = new Map<string, number>();
  /**
   * The folders of the checked clones that accepted installs build in place, by name, until the app's row names one or
   * its build has failed. No row and no check names such a folder while it waits its turn.
   */
  private readonly acceptedClones = new Set<string>();
  /**
   * Builds run one at a time: two at once is twice the memory and CPU. A URL
   * check's clone takes its turn here too, so git work never
   * overlaps.
   */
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
    if (this.dbs.migrationFailure || !this.dbs.db?.open) return;
    this.failCutOffInstalls();
    await this.sweepStaleBuilds();
  }

  /**
   * An accepted install that this process has no job for did not end: a restart cut it off, or it had failed before
   * that, or it came with a backup that was restored since the start. It becomes a failed job. It doesn't start again
   * by itself, since a build that took the server down would do that at every start.
   *
   * A row from before the app was installed says nothing about it and goes: a version without this table can install
   * an app and leave the row.
   */
  private failCutOffInstalls(): void {
    const accepted = this.dbs.db
      .prepare(
        `SELECT kept.id, kept.source, kept.manifest, app.installed_at > kept.accepted_at AS stale
           FROM marketplace_installs kept LEFT JOIN marketplace_apps app ON app.id = kept.id
          ORDER BY kept.id`,
      )
      .all() as (Pick<InstalledRow, "id" | "source" | "manifest"> & { stale: number | null })[];
    for (const row of accepted) {
      if (this.jobs.has(row.id)) continue;
      if (row.stale) {
        this.forgetAccepted(row.id);
        continue;
      }
      this.jobs.set(row.id, { state: "failed", reason: CUT_OFF });
      if (!isUrlAppId(row.id)) continue;
      const read = this.readAccepted(row);
      if (read) this.urlJobs.set(row.id, { d: read.descriptor, url: { source: read.source, trust: read.trust } });
      else if (row.stale === null) {
        const part = this.acceptedSource(row) ? "manifest" : "source";
        this.logger.warn(`${row.id}, from a URL, did not finish installing, and its stored ${part} is damaged`);
      }
    }
  }

  /**
   * The failed installs of apps from a URL that aren't installed and that the listing can't show as an app, since their
   * record no longer reads. It names the repository where the record still has it. A reinstall of an installed app keeps
   * no manifest, so one with a row of its own is never damaged here.
   */
  private damagedInstalls(): ListingProblem[] {
    const kept = this.dbs.db
      .prepare(
        `SELECT id, source FROM marketplace_installs
          WHERE id NOT IN (SELECT id FROM marketplace_apps) ORDER BY id`,
      )
      .all() as Pick<InstalledRow, "id" | "source">[];
    return kept
      .filter(({ id }) => isUrlAppId(id) && !this.urlJobs.has(id))
      .map((row) => ({
        file: this.acceptedSource(row)?.repo.replace(/^https?:\/\//, "") ?? row.id,
        problem: "from a URL, did not finish installing, and its stored record is damaged. Clear it",
        appId: row.id,
        neverInstalled: true,
      }));
  }

  appsDir(): string {
    return marketplaceAppsDir(this.dbs.path());
  }

  /**
   * Read on every call rather than once: it is a handful of small files, and
   * in development a descriptor being edited takes effect without a restart.
   */
  catalog(): Catalog {
    return loadCatalog(resolve(this.config.get("MARKETPLACE_DIR")), {
      allowLocalRepos: this.config.get("MARKETPLACE_ALLOW_LOCAL_REPOS"),
    });
  }

  /**
   * The verified apps from a URL (`verified.ts`). Read on every call, like the
   * catalog.
   */
  verified(): VerifiedList {
    return loadVerified(resolve(this.config.get("MARKETPLACE_DIR")), {
      allowLocalRepos: this.config.get("MARKETPLACE_ALLOW_LOCAL_REPOS"),
    });
  }

  /**
   * The descriptor `id` names: the catalog's, or an installed URL app's that
   * runs natively and whose row reads back. Null for anything else.
   */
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

  /** True while an install of `id` is queued or running. */
  isInstalling(id: string): boolean {
    const job = this.jobs.get(id);
    return !!job && job.state !== "failed";
  }

  /** A 409 while the app is being uninstalled. */
  private refuseWhileUninstalling(d: Descriptor): void {
    if (this.uninstalling.has(d.id)) {
      throw new ConflictException(`${d.name} is being uninstalled; wait for that to finish`);
    }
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

  /** The app's folder in the live build. Null for a row that names no build an install wrote. */
  private installedRoot(row: InstalledRow): string | null {
    return namesOwnBuild(row) ? join(this.buildDir(row.id, row.build_id), row.root) : null;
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
    this.failCutOffInstalls();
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
            problem: `installed from a URL, but its stored ${record.damaged} is damaged. Uninstall it`,
            appId: row.id,
          });
        }
        continue;
      }
      if (descriptors.has(row.id)) continue;
      problems.push({
        file: `${row.id}.json`,
        problem: "installed, but no longer in the catalog. Uninstall it",
        appId: row.id,
      });
    }
    for (const [id, k] of this.urlJobs) {
      if (!rows.has(id) || rows.get(id)?.runtime === "sandboxed")
        out.push(...(await this.entriesOf(k.d, undefined, k.url, verified)));
    }
    problems.push(...this.damagedInstalls());
    return { apps: out, problems };
  }

  /**
   * One descriptor's apps as the listing shows them. For a URL app, `ref` is
   * the commit the verified list names for it when it names one (so a
   * verified app's update shows as the catalog's does), else its installed
   * commit.
   */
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
    const root = row ? this.installedRoot(row) : null;
    const recorded = row && root !== null ? recordedBuild(row) : null;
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
            root === null ||
            !(await exists(join(root, required(recorded, "the recorded build").output, built.entry))),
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

  /**
   * The file a request for an installed descriptor's build names, as a real
   * path inside its served directory. `id` is the descriptor's:
   * the apps of a suite share the directory, and the chunks in it. Anything
   * else is a 404: an id outside the catalog and no native URL app's, a build
   * that is not the live one, a path that climbs out or reaches through a
   * symlink, a dotfile. A leftover sandboxed URL app's files are never
   * served.
   */
  async servedFile(id: string, buildId: string, segments: string[]): Promise<string> {
    const row = this.known(id) ? this.row(id) : undefined;
    if (!row || row.runtime !== "native" || row.build_id !== buildId) {
      throw new NotFoundException();
    }
    return resolveServed(this.servedRoot(row), segments);
  }

  /**
   * The directory an installed row's files are served from: a version 2
   * build's `output`, otherwise its entry's directory (see `InstalledRow`).
   * A 404 for a row that names no build an install wrote.
   */
  servedRoot(row: InstalledRow): string {
    const root = this.installedRoot(row);
    if (root === null) throw new NotFoundException();
    return join(root, row.entries != null ? row.entry : posix.dirname(row.entry));
  }

  /**
   * A 404 for an id only a URL app could have, unless its row runs natively,
   * on a route of the native runtime: install, the build's files, the lease
   * and the server proxy. A leftover sandboxed app from a URL has no build
   * and no server, and runs nothing. A URL app that runs natively uses these
   * routes as a catalog app does.
   */
  refuseUnlessNative(id: string): void {
    const runtime = this.row(id)?.runtime;
    if (runtime === "sandboxed" || (isUrlAppId(id) && runtime !== "native")) {
      throw new NotFoundException();
    }
  }

  /**
   * What the supervisor needs to start an installed service descriptor's
   * server, or a 404 when there is no such descriptor, a 409 when it is not a
   * service or not built. One server per descriptor: every
   * window of a suite's apps leases this one, by the descriptor's id.
   */
  serverSpec(id: string): ServerSpec {
    const d = this.known(id)?.d;
    const row = d ? this.row(id) : undefined;
    if (!d || !row) throw new NotFoundException();
    if (!d.server) throw new ConflictException(`${d.name} has no server`);
    if (this.jobs.has(id) && this.jobs.get(id)?.state !== "failed") {
      throw new ConflictException(`${d.name} is being installed`);
    }
    this.refuseWhileUninstalling(d);
    const cwd = this.installedRoot(row);
    if (cwd === null) throw new ConflictException(`${d.name} has no build here. Reinstall it`);
    return {
      command: d.server.command,
      cwd,
      env: this.childEnv({ NODE_ENV: "production" }),
      health: d.server.health,
      portEnv: d.server.portEnv,
    };
  }

  /**
   * Queue an install (or an update, or a reinstall: the same thing, a fresh
   * build at the catalog's ref) of a descriptor, and so of every app in it.
   * Answers at once; the pane polls `list`.
   *
   * An installed URL app that runs natively builds again too: at the commit
   * the verified list names for it, if it names one (a verified app updates
   * as the list moves), otherwise at its installed commit, which it was
   * trusted at (a reinstall). Any other commit goes through a URL check and,
   * unless verified, the owner's trust (`MarketplaceUrlApps`).
   *
   * One that was never installed has only its accepted install, which a
   * restart cut off or which failed. That builds again as it was accepted: at
   * the commit that was checked, on the trust it was given.
   */
  install(id: string): Job {
    const accepted = this.acceptedUrlApp(id);
    if (accepted) {
      const { descriptor, manifest, source, trust } = accepted;
      return this.installFromUrl(id, { kind: "url", d: descriptor, manifest, source, trust, fetched: null });
    }
    this.refuseUnlessNative(id);
    const known = this.known(id);
    if (!known) throw new NotFoundException(`No app "${id}" in the catalog`);
    const { d, url } = known;
    if (this.isInstalling(id)) {
      throw new ConflictException(`${d.name} is already being installed`);
    }
    this.refuseWhileUninstalling(d);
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

  /** The accepted install of an app from a URL that isn't installed. Null when there is none, or it no longer reads. */
  private acceptedUrlApp(id: string): ReturnType<typeof readAcceptedUrlInstall> {
    if (!isUrlAppId(id) || this.row(id)) return null;
    const row = this.dbs.db.prepare("SELECT id, source, manifest FROM marketplace_installs WHERE id = ?").get(id);
    return row ? this.readAccepted(row as Pick<InstalledRow, "id" | "source" | "manifest">) : null;
  }

  private readAccepted(row: Pick<InstalledRow, "id" | "source" | "manifest">) {
    return readAcceptedUrlInstall(row, { allowLocalRepos: this.config.get("MARKETPLACE_ALLOW_LOCAL_REPOS") });
  }

  /** The source of an accepted install, whatever its manifest is like. Null when it no longer reads. */
  private acceptedSource(row: Pick<InstalledRow, "id" | "source">): AppSource | null {
    return this.readAccepted({ ...row, manifest: JSON.stringify(READABLE_MANIFEST) })?.source ?? null;
  }

  /**
   * Queue a URL app's native install from a check's clone, which is built in
   * place, or without one from a fetch of its commit. The caller has made sure
   * it is verified at that commit or the owner trusts it.
   */
  installFromUrl(id: string, target: Extract<BuildTarget, { kind: "url" }> & { d: Descriptor }): Job {
    if (this.isInstalling(id)) {
      throw new ConflictException(`${target.d.name} is already being installed`);
    }
    this.refuseWhileUninstalling(target.d);
    const job = this.enqueue(id, target);
    this.urlJobs.set(id, {
      d: target.d,
      url: { source: target.source, trust: target.trust },
    });
    return job;
  }

  /**
   * True when the verified list vouches for an app from a URL at exactly its
   * commit.
   */
  isVerified(source: AppSource): boolean {
    return isVerified(this.verified(), source);
  }

  /** The listing's entries for one descriptor, for a URL install's answer. */
  async listed(id: string): Promise<MarketplaceApp[]> {
    return (await this.list()).apps.filter((a) => a.descriptorId === id);
  }

  /**
   * The install is in the database before it is accepted, and stays there until the app has its row or is uninstalled,
   * also when it fails: a restart would lose the failure otherwise ({@link failCutOffInstalls}). An update is never
   * written down as older than the app it is for, whatever the clock says.
   */
  private enqueue(id: string, target: BuildTarget): Job {
    const url = target.kind === "url" ? target : null;
    const acceptedAt = Math.max(Date.now(), this.row(id)?.installed_at ?? 0);
    this.dbs.db
      .prepare("INSERT OR REPLACE INTO marketplace_installs (id, accepted_at, source, manifest) VALUES (?, ?, ?, ?)")
      .run(id, acceptedAt, url && sourceColumn(url), url?.d ? JSON.stringify(url.manifest) : null);
    const job: Job = { state: "queued" };
    this.jobs.set(id, job);
    const clone = url?.fetched ? basename(url.fetched.dir) : null;
    if (clone !== null) this.acceptedClones.add(clone);
    this.queue = this.queue
      .then(() => this.build(id, target, job))
      .catch(async (err: unknown) => {
        job.state = "failed";
        job.reason = err instanceof Error ? err.message : String(err);
        this.logger.error(`Installing ${id} failed: ${job.reason}`);
        if (target.kind === "url" && target.fetched) {
          await fs.rm(target.fetched.dir, { recursive: true, force: true }).catch(() => undefined);
        }
      })
      .finally(() => clone !== null && this.acceptedClones.delete(clone));
    return job;
  }

  /** Wait for every queued install to settle. For tests. */
  settled(): Promise<void> {
    return this.queue;
  }

  /**
   * Run `work` when the builds queued before it are done, and answer with its
   * result. A URL check uses it: its HTTP call waits for the clone, which
   * still never runs beside a build.
   */
  runQueued<T>(work: () => Promise<T>): Promise<T> {
    const result = this.queue.then(work);
    this.queue = result.then(
      () => undefined,
      () => undefined,
    );
    return result;
  }

  /**
   * Remove an installed descriptor: its server, row, builds and log, and the
   * caches of its apps. Their settings, data and state stay for a reinstall,
   * and so do their recents, unless `removeData`, which takes those folders
   * first (if they can't be removed, the app stays installed and the error
   * says so), then their recents. Until it ends, the app is {@link uninstalling}.
   */
  async uninstall(id: string, { removeData = false }: { removeData?: boolean } = {}): Promise<void> {
    if (!isAppId(id)) throw new NotFoundException();
    const job = this.jobs.get(id);
    if (job && job.state !== "failed") {
      throw new ConflictException("It is being installed; wait for that to finish");
    }
    const row = this.row(id);
    if (!row && !job) throw new NotFoundException();
    const apps = appsOfRow(row, id);
    this.uninstalling.set(id, (this.uninstalling.get(id) ?? 0) + 1);
    try {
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
        this.dbs.db.transaction(() => {
          this.dbs.db.prepare("DELETE FROM marketplace_apps WHERE id = ?").run(id);
          this.forgetAccepted(id);
        })();
        this.jobs.delete(id);
        this.urlJobs.delete(id);
        await this.removeBuilds(id, null);
        await fs.rm(this.logPath(id), { force: true });
        await this.data.removeCaches(apps);
      });
    } finally {
      const left = (this.uninstalling.get(id) ?? 1) - 1;
      if (left > 0) this.uninstalling.set(id, left);
      else this.uninstalling.delete(id);
    }
  }

  /** Forgets that the last install of an installed app failed. The app, its build, its data and its log stay. */
  dismissFailure(id: string): void {
    const job = this.jobs.get(id);
    if (job && job.state !== "failed") {
      throw new ConflictException("It is being installed; wait for that to finish");
    }
    if (!job || !this.row(id)) throw new NotFoundException();
    this.forgetAccepted(id);
    this.jobs.delete(id);
    this.urlJobs.delete(id);
  }

  private forgetAccepted(id: string): void {
    this.dbs.db.prepare("DELETE FROM marketplace_installs WHERE id = ?").run(id);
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
    const logged =
      (why: (label: string, result: StepResult) => string): StepRunner =>
      async (label, argv, cwd, env, timeoutMs) => {
        log.push(`$ ${argv.join(" ")}`);
        const result = await runStep(argv, { cwd, env, timeoutMs });
        if (result.output) log.push(result.output.trimEnd());
        await writeLog();
        if (!result.ok) {
          await fail(why(label, result));
          return false;
        }
        return true;
      };
    const step = logged((label, result) => `${label}: ${result.reason ?? "failed"}`);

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
      const gitStep = logged((label, result) => fetchFailure(label, result, repo));
      if (!(await this.fetchCommit(dir, repo, commit, gitStep, fail))) return;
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
    const writeRow = this.dbs.db.prepare(
      `INSERT INTO marketplace_apps (id, ref, build_id, root, entry, entries, installed_at, runtime, source, manifest)
         VALUES (@id, @ref, @build_id, @root, @entry, @entries, @installed_at, 'native', @source, @manifest)
         ON CONFLICT (id) DO UPDATE SET ref = excluded.ref, build_id = excluded.build_id,
           root = excluded.root, entry = excluded.entry, entries = excluded.entries,
           installed_at = excluded.installed_at, runtime = excluded.runtime,
           source = excluded.source, manifest = excluded.manifest`,
    );
    this.dbs.db.transaction(() => {
      writeRow.run({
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
        source: url && sourceColumn(url),
        manifest: url ? JSON.stringify(manifest) : null,
      });
      this.forgetAccepted(id);
    })();
    this.jobs.delete(id);
    this.urlJobs.delete(id);
    // From here on the row names the folder, and an uninstall may remove it.
    this.acceptedClones.delete(basename(dir));
    log.push(`\n✓ Installed ${d.name} (${buildId})`);
    await writeLog();
    await this.removeBuilds(id, buildId);
    this.logger.log(`Installed ${id} at ${commit}`);
  }

  /**
   * A URL app's `imbatranim.json` in a fetched clone, read as the descriptor
   * it installs as. It must be a version 2 manifest.
   */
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

  /**
   * Fetch exactly `commit` of `repo` into the empty directory `dir`: hooks
   * off, one commit deep, no tags, and `HEAD` checked against the commit
   * afterwards. Shared by the catalog's builds and the URL apps' clones
   *, which run no step after it. `fail` is told when the fetched
   * commit is another; a failed command is `step`'s to report.
   *
   * `beforeCheckout` runs once the commit is fetched and before anything is
   * written outside `.git`; false stops there. The URL check measures what
   * the checkout would write with it. The catalog's builds pass none.
   */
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

  /**
   * Put a descriptor's published build where its own build would have written it: download the archive, check its
   * SHA-256 against the descriptor's, unpack it into `output` under `root`. False, with the reason in the log, when
   * anything fails; the caller then builds from source, so a missing or changed archive costs the install its speed
   * and nothing else.
   */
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

  /**
   * The environment of a build step or an app's server: an allowlist, not the
   * backend's own minus a few names. None of the backend's configuration is a
   * build's business, and its HOME is not the user's, so neither `~/.npmrc`
   * nor `~/.gitconfig` (with whatever tokens they hold) is read.
   */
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

  /** {@link childEnv}, plus git told to use the descriptor's protocol and nothing else. */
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

  /**
   * Remove `<id>@*` build directories except `keep`, except a URL check's
   * clone still cloning or waiting for consent (it is not a build yet), and
   * except the clone of an accepted install that waits for its turn.
   */
  async removeBuilds(id: string, keep: string | null): Promise<void> {
    const names = await fs.readdir(this.appsDir()).catch(() => [] as string[]);
    for (const name of names) {
      const waits = this.pendings.holds(name) || this.acceptedClones.has(name);
      if (name.startsWith(`${id}@`) && name !== `${id}@${keep}` && !waits) {
        await fs.rm(join(this.appsDir(), name), {
          recursive: true,
          force: true,
        });
      }
    }
  }

  /**
   * At boot: a build directory no row names is what an install interrupted
   * by a restart left behind ({@link failCutOffInstalls} says so). Nothing is in flight yet, so it can go. That
   * includes a URL check's clone: pending checks live in memory, so none
   * survives the restart, and this runs only here, before any request.
   */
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

/** The `source` column of an app from a URL. */
function sourceColumn(url: { source: AppSource; trust: UrlTrust }): string {
  return JSON.stringify({ ...url.source, trust: url.trust });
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

/** git with nothing from the repository allowed to run during the fetch. */
export function gitArgv(...args: string[]): string[] {
  return ["git", "-c", "core.hooksPath=/dev/null", ...args];
}

export function isInside(root: string, path: string): boolean {
  const rel = relative(root, path);
  return rel !== "" && !rel.startsWith("..") && !rel.startsWith(sep);
}

/** True when `path` is a directory that really (through symlinks) is `dir` or inside it. */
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

/**
 * The real path of the file `segments` name inside `servedRoot`, or a 404:
 * for an empty or dot segment (dotfiles are never served, and `..` is one),
 * one holding a separator, a path that climbs out or reaches through a
 * symlink, or anything that is not a file.
 */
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

/**
 * Bytes under `dir`, without following symlinks (a link out of the build is
 * not served: `servedFile` refuses it). Stops counting once past `cap`.
 */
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

/**
 * Empties npm's cache `cache` when it holds more than `cap` bytes, and returns the bytes counted (0 when it was kept).
 * npm never removes a package it fetched, and `npm cache verify` keeps whatever its index names, which is every
 * version ever fetched, so each update of an app adds the versions it changed for good. The next install fetches what
 * it needs again. Builds run one at a time, and nothing else uses this cache.
 */
export async function trimNpmCache(cache: string, cap = NPM_CACHE_CAP_BYTES): Promise<number> {
  const size = await directorySize(cache, cache, cap).catch(() => 0);
  if (size <= cap) return 0;
  await fs.rm(cache, { recursive: true, force: true });
  await fs.mkdir(cache, { recursive: true, mode: 0o700 });
  return size;
}

/**
 * Removes every `node_modules` folder in a finished build's directory `dir`, and returns how many. `output` (a real
 * path) is never touched: the walk does not enter it, and keeps any folder on the way to it. Symlinks are not
 * followed, `.git` is not entered, and a folder that cannot be removed is left.
 */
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
