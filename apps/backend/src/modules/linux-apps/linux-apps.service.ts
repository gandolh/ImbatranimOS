import { required } from "../../lib/required";
import {
  BadRequestException,
  ConflictException,
  Injectable,
  Logger,
  NotFoundException,
  OnModuleDestroy,
} from "@nestjs/common";
import { execFile, spawn, type ChildProcess } from "child_process";
import { existsSync, promises as fs } from "fs";
import { homedir } from "os";
import { basename, extname, join, resolve, sep } from "path";
import { promisify } from "util";
import { childEnv } from "../../child-env";
import { terminalEnv } from "../pty/pty.constants";
import { isValidSessionId } from "../wayland/wayland.protocol";
import { OomKills, raiseOomScore, REAPPLY_OOM_SCORE_AFTER_MS } from "./oom";
import { closureSpeaksX11 } from "./xwayland";
import { WaylandGateway } from "../wayland/wayland.gateway";
import { SessionApps } from "../wayland/session-apps";
import { execArgv, execTakesFile, parseDesktopEntry, pickLocalized } from "./desktop-entry";
import { claimsOf, loadGlobs, type MimeGlobs } from "./mime-globs";
import {
  linuxAppsPaths,
  parsePin,
  pinIndexDir,
  pinStateFile,
  xwaylandBinary,
  type LinuxAppsPaths,
} from "./linux-apps.paths";
import { buildIndex, isValidAttr, searchIndex, type PackageRow, type SearchResult } from "./package-index";
import { effectivePin, imagePin, readPinState, type Pin, type PinState } from "./pins";

const run = promisify(execFile);

export const SEARCH_LIMIT = 50;
const LOG_MAX = 64 * 1024;
const JOB_TIMEOUT_MS = 30 * 60_000;
const INDEX_IDLE_MS = 15 * 60_000;
const STORE_SIZE_TTL_MS = 15_000;

export type IndexState = "ready" | "building" | "missing" | "mismatch" | "failed";

export interface LinuxAppsStatus {
  available: boolean;
  index: IndexState;
  release: string | null;
  pinCommit: string | null;
  indexCommit: string | null;
}

export interface InstalledApp {
  name: string;
  attr: string;
  version: string;
  nixpkgs: boolean;
}

export type JobAction = "install" | "remove" | "free-space" | "check" | "update" | "upgrade" | "go-back";

export interface Job {
  id: number;
  action: JobAction;
  target: string;
  state: "running" | "done" | "failed";
  phase: string | null;
  log: string;
  startedAt: number;
  finishedAt: number | null;
  error: string | null;
}

export interface JobSteps {
  job: Job;
  run(cmd: string, args: string[]): Promise<void>;
  log(text: string): void;
  phase(text: string): void;
}

export interface PinsNow {
  pinFile: Record<string, string>;
  image: Pin | null;
  state: PinState;
  effective: Pin | null;
  fromImage: boolean;
  indexDir: string;
}

export interface Launcher {
  id: string;
  name: string;
  comment: string;
  hasIcon: boolean;
  actions: { id: string; name: string }[];
  opens: string[];
}

export type FileRoot = "home" | "notes";

function homeDir(): string {
  return resolve(process.env.FILES_ROOT || homedir());
}

const NO_SUCH_FILE = "That file cannot be opened";

export async function resolveFileInHome(root: FileRoot, path: string): Promise<string> {
  const refuse = () => new NotFoundException(NO_SUCH_FILE);
  if (path.includes("\0")) throw refuse();
  const rootDir = root === "notes" ? resolve(process.env.NOTES_DIR || resolve(process.cwd(), "data/notes")) : homeDir();
  const real = await fs.realpath(resolve(rootDir, path)).catch(() => null);
  const home = await fs.realpath(homeDir()).catch(() => null);
  if (!real || !home || !real.startsWith(home + sep)) throw refuse();
  const stat = await fs.stat(real).catch(() => null);
  if (!stat?.isFile()) throw refuse();
  return real;
}

const LAUNCHER_ID = /^[A-Za-z0-9][A-Za-z0-9._-]{0,127}$/;

/** A desktop action's id, as the spec allows them. */
const ACTION_ID = /^[A-Za-z0-9-]{1,128}$/;

const LANGUAGE_TAG = /^[A-Za-z]{1,8}(-[A-Za-z0-9]{1,8}){0,4}$/;

export function parseLanguages(raw: unknown): string[] {
  if (typeof raw !== "string") return [];
  return raw
    .split(",")
    .map((t) => t.trim())
    .filter((t) => LANGUAGE_TAG.test(t))
    .slice(0, 10);
}

const ICON_DIRS = [
  "scalable",
  "512x512",
  "256x256",
  "192x192",
  "128x128",
  "96x96",
  "64x64",
  "48x48",
  "32x32",
  "24x24",
  "16x16",
];

@Injectable()
export class LinuxAppsService implements OnModuleDestroy {
  private readonly logger = new Logger(LinuxAppsService.name);
  paths: LinuxAppsPaths | null = linuxAppsPaths();
  private rows: PackageRow[] | null = null;
  private building: Promise<PackageRow[]> | null = null;
  private indexError: string | null = null;
  private indexEpoch = 0;
  private idleTimer: NodeJS.Timeout | null = null;
  private job: Job | null = null;
  private jobChild: ChildProcess | null = null;
  private nextJobId = 1;
  private storeSize: { bytes: number; at: number } | null = null;

  private readonly oomKills = new OomKills();

  constructor(
    private readonly wayland: WaylandGateway,
    private readonly sessionApps: SessionApps,
  ) {}

  onModuleDestroy(): void {
    if (this.idleTimer) clearTimeout(this.idleTimer);
    this.killJob();
  }

  async pins(): Promise<PinsNow | null> {
    const p = this.paths;
    if (!p) return null;
    const values = parsePin(await fs.readFile(p.pinFile, "utf8").catch(() => ""));
    const image = imagePin(values);
    const state = await readPinState(pinStateFile(p));
    const { pin, fromImage } = effectivePin(image, state);
    return {
      pinFile: values,
      image,
      state,
      effective: pin,
      fromImage,
      indexDir: fromImage || !pin ? p.indexDir : pinIndexDir(p, pin.commit),
    };
  }

  private async readCommits(): Promise<{
    release: string | null;
    pin: string | null;
    index: string | null;
    indexDir: string | null;
  }> {
    const pins = await this.pins();
    if (!pins) return { release: null, pin: null, index: null, indexDir: null };
    const index = (await fs.readFile(join(pins.indexDir, "git-revision"), "utf8").catch(() => "")).trim();
    return {
      release: pins.effective?.release ?? (pins.pinFile.NIXPKGS_RELEASE || null),
      pin: pins.effective?.commit ?? (pins.pinFile.NIXPKGS_COMMIT || null),
      index: index || null,
      indexDir: pins.indexDir,
    };
  }

  async status(): Promise<LinuxAppsStatus> {
    const c = await this.readCommits();
    const available = !!this.paths && existsSync(join(this.paths.indexDir, "packages.json.br"));
    let index: IndexState;
    if (!available || !c.index || !c.pin || !c.indexDir || !existsSync(join(c.indexDir, "packages.json.br")))
      index = "missing";
    else if (c.index !== c.pin) index = "mismatch";
    else if (this.rows) index = "ready";
    else if (this.indexError) index = "failed";
    else {
      index = "building";
      void this.ensureIndex().catch(() => undefined);
    }
    return {
      available,
      index,
      release: c.release,
      pinCommit: c.pin,
      indexCommit: c.index,
    };
  }

  async ensureIndex(): Promise<PackageRow[]> {
    this.touchIndex();
    if (this.rows) return this.rows;
    if (this.building) return this.building;
    const p = this.paths;
    if (!p) throw new NotFoundException("Linux apps are not available here");
    this.building = (async () => {
      const c = await this.readCommits();
      if (!c.index || !c.pin) throw new NotFoundException("The package list is not in this image");
      if (c.index !== c.pin)
        throw new ConflictException(
          `The package list is from ${c.index.slice(0, 12)}, but the pin is ${c.pin.slice(0, 12)}`,
        );
      return this.loadRows(c.index, required(c.indexDir, "the index folder"));
    })();
    const epoch = this.indexEpoch;
    try {
      const rows = await this.building;
      if (epoch !== this.indexEpoch) return rows;
      this.rows = rows;
      this.indexError = null;
      return rows;
    } catch (err) {
      this.indexError = (err as Error).message;
      throw err;
    } finally {
      this.building = null;
    }
  }

  private async loadRows(commit: string, dir: string): Promise<PackageRow[]> {
    const p = required(this.paths, "the Linux apps paths");
    const cached = join(p.cacheDir, `index-${commit}.json`);
    try {
      const rows = JSON.parse(await fs.readFile(cached, "utf8")) as PackageRow[];
      if (Array.isArray(rows)) return rows;
    } catch {
      // Not made yet, or damaged: make it.
    }
    const started = Date.now();
    const rows = await buildIndex(join(dir, "packages.json.br"));
    this.logger.log(`Package index built: ${rows.length} packages in ${Date.now() - started} ms`);
    await fs.mkdir(p.cacheDir, { recursive: true });
    const tmp = `${cached}.${process.pid}.tmp`;
    await fs.writeFile(tmp, JSON.stringify(rows));
    await fs.rename(tmp, cached);
    return rows;
  }

  async rowsFor(commit: string): Promise<PackageRow[]> {
    const pins = await this.pins();
    if (!pins) throw new NotFoundException("Linux apps are not available here");
    if (commit === pins.effective?.commit) return this.ensureIndex();
    const dir =
      commit === pins.image?.commit
        ? required(this.paths, "the Linux apps paths").indexDir
        : pinIndexDir(required(this.paths, "the Linux apps paths"), commit);
    return this.loadRows(commit, dir);
  }

  invalidateIndex(): void {
    this.indexEpoch++;
    this.rows = null;
    this.indexError = null;
  }

  async pruneIndexes(): Promise<void> {
    const p = this.paths;
    const pins = await this.pins();
    if (!p || !pins) return;
    const keep = new Set(
      [
        pins.effective?.commit,
        pins.state.previous?.commit,
        pins.state.update?.commit,
        pins.state.upgrade?.commit,
      ].filter((c): c is string => !!c),
    );
    for (const f of await fs.readdir(p.cacheDir).catch(() => [] as string[])) {
      const m = /^index-([0-9a-f]{40})\.json$/.exec(f);
      if (m && !keep.has(m[1])) await fs.rm(join(p.cacheDir, f), { force: true });
    }
    const pinsDir = join(p.cacheDir, "pins");
    for (const f of await fs.readdir(pinsDir).catch(() => [] as string[])) {
      if (!keep.has(f)) await fs.rm(join(pinsDir, f), { recursive: true, force: true });
    }
  }

  private touchIndex(): void {
    if (this.idleTimer) clearTimeout(this.idleTimer);
    this.idleTimer = setTimeout(() => {
      this.rows = null;
    }, INDEX_IDLE_MS);
    this.idleTimer.unref();
  }

  async search(query: string): Promise<SearchResult[]> {
    const rows = await this.ensureIndex();
    return searchIndex(rows, query.slice(0, 100), SEARCH_LIMIT);
  }

  private nixEnv(): NodeJS.ProcessEnv {
    return childEnv();
  }

  async installed(): Promise<InstalledApp[]> {
    if (!this.paths) return [];
    let stdout: string;
    try {
      ({ stdout } = await run("nix", ["profile", "list", "--json"], {
        env: this.nixEnv(),
        maxBuffer: 16 * 1024 * 1024,
        timeout: 60_000,
      }));
    } catch {
      return [];
    }
    return parseProfileList(stdout);
  }

  getJob(): Job | null {
    return this.job;
  }

  requireSession(session: unknown): string {
    if (!isValidSessionId(session) || !this.wayland.hasSession(session)) {
      throw new ConflictException(
        "Linux apps are installed and started from a desktop tab whose session is open. Reload this tab and try again.",
      );
    }
    return session;
  }

  requireNoJob(): void {
    if (this.job?.state === "running")
      throw new ConflictException(
        this.job.action === "install" || this.job.action === "remove" || this.job.action === "free-space"
          ? "Another install or removal is running. Wait for it to finish."
          : "An update is running. Wait for it to finish.",
      );
  }

  async install(attr: unknown, session: unknown): Promise<Job> {
    this.requireSession(session);
    this.requireNoJob();
    if (!isValidAttr(attr)) throw new BadRequestException("That is not a package name");
    const rows = await this.ensureIndex();
    const row = rows.find((r) => r[0] === attr);
    if (!row) throw new BadRequestException(`There is no package ${attr} in this release's list`);
    const args = ["profile", "add"];
    if (row[4] === 1) args.push("--impure");
    args.push(`nixpkgs#${attr}`);
    return this.runJob("install", attr, async (steps) => {
      await steps.run("nix", args);
      await this.xwaylandSteps(steps);
    });
  }

  async remove(name: unknown, session: unknown): Promise<Job> {
    this.requireSession(session);
    this.requireNoJob();
    if (typeof name !== "string" || name === "") throw new BadRequestException("Which app?");
    const installed = await this.installed();
    if (!installed.some((a) => a.name === name)) throw new NotFoundException(`${name} is not installed`);
    return this.runJob("remove", name, async (steps) => {
      await steps.run("nix", ["profile", "remove", name]);
      await this.xwaylandSteps(steps);
    });
  }

  async xwaylandSteps(steps: JobSteps): Promise<void> {
    const next = await this.xwaylandStep(steps.job);
    if (next) await steps.run("nix", next);
  }

  private async xwaylandStep(job: Job): Promise<string[] | null> {
    const p = this.paths;
    if (!p) return null;
    const wanted = await this.profileSpeaksX11();
    if (wanted === null) return null;
    const installed = existsSync(xwaylandBinary(p));
    if (wanted && !installed) {
      job.log += "\nAn installed app speaks X11, so Xwayland comes with it.\n";
      return ["profile", "add", "--profile", p.xwaylandProfile, "nixpkgs#xwayland"];
    }
    if (!wanted && installed) {
      job.log += "\nNo installed app speaks X11 any more, so Xwayland goes.\n";
      return ["profile", "remove", "--profile", p.xwaylandProfile, "--all"];
    }
    return null;
  }

  private async profileSpeaksX11(): Promise<boolean | null> {
    const p = this.paths;
    if (!p) return null;
    const target = await fs.realpath(p.profile).catch(() => null);
    if (!target) return false;
    try {
      const { stdout } = await run("nix", ["path-info", "--recursive", target], {
        env: this.nixEnv(),
        maxBuffer: 16 * 1024 * 1024,
        timeout: 60_000,
      });
      return closureSpeaksX11(stdout);
    } catch {
      return null;
    }
  }

  freeSpace(session: unknown): Job {
    this.requireSession(session);
    this.requireNoJob();
    return this.runJob("free-space", "", (steps) => steps.run("nix-collect-garbage", ["-d"]));
  }

  runJob(action: JobAction, target: string, body: (steps: JobSteps) => Promise<void>): Job {
    const job: Job = {
      id: this.nextJobId++,
      action,
      target,
      state: "running",
      phase: null,
      log: "",
      startedAt: Date.now(),
      finishedAt: null,
      error: null,
    };
    this.job = job;
    const steps: JobSteps = {
      job,
      run: (cmd, args) =>
        new Promise<void>((ok, fail) =>
          this.runStep(job, cmd, args, (error) => (error ? fail(new Error(error)) : ok())),
        ),
      log: (text) => appendLog(job, text),
      phase: (text) => {
        job.phase = text;
        appendLog(job, `${job.log ? "\n" : ""}${text}\n`);
      },
    };
    body(steps).then(
      () => this.finishJob(job, null),
      (err: Error) => this.finishJob(job, err.message),
    );
    return job;
  }

  private runStep(job: Job, cmd: string, args: string[], done: (error: string | null) => void): void {
    job.log += `$ ${cmd} ${args.join(" ")}\n`;
    let child: ChildProcess;
    try {
      child = spawn(cmd, args, {
        env: this.nixEnv(),
        stdio: ["ignore", "pipe", "pipe"],
        detached: true,
      });
    } catch (err) {
      done((err as Error).message);
      return;
    }
    this.jobChild = child;
    const append = (chunk: Buffer) => appendLog(job, chunk.toString("utf8"));
    child.stdout?.on("data", append);
    child.stderr?.on("data", append);
    const timer = setTimeout(() => {
      append(Buffer.from("\nStopped: it ran past 30 minutes.\n"));
      this.killJob();
    }, JOB_TIMEOUT_MS);
    timer.unref();
    let answered = false;
    const answer = (error: string | null) => {
      if (answered) return;
      answered = true;
      clearTimeout(timer);
      if (this.jobChild === child) this.jobChild = null;
      done(error);
    };
    child.on("error", (err) => answer(`cannot run ${cmd}: ${err.message}`));
    child.on("close", (code, signal) =>
      answer(code === 0 ? null : signal ? `${cmd} was stopped (${signal})` : `${cmd} exited with ${code}`),
    );
  }

  private finishJob(job: Job, error: string | null): void {
    if (job.state !== "running") return;
    job.state = error ? "failed" : "done";
    job.phase = null;
    job.error = error;
    job.finishedAt = Date.now();
    this.jobChild = null;
    this.storeSize = null;
  }

  private killJob(): void {
    const child = this.jobChild;
    if (child?.pid) {
      try {
        process.kill(-child.pid, "SIGTERM");
      } catch {
        // Already gone.
      }
    }
  }

  async storeBytes(): Promise<number | null> {
    if (!this.paths) return null;
    if (this.storeSize && Date.now() - this.storeSize.at < STORE_SIZE_TTL_MS) return this.storeSize.bytes;
    try {
      const { stdout } = await run("du", ["-sk", this.paths.store], {
        env: childEnv(),
        timeout: 120_000,
      });
      const kb = Number(stdout.split(/\s/)[0]);
      if (!Number.isFinite(kb)) return null;
      this.storeSize = { bytes: kb * 1024, at: Date.now() };
      return this.storeSize.bytes;
    } catch {
      return null;
    }
  }

  private applicationsDir(): string | null {
    return this.paths ? join(this.paths.profile, "share", "applications") : null;
  }

  async launchers(languages: readonly string[] = []): Promise<Launcher[]> {
    const dir = this.applicationsDir();
    if (!dir) return [];
    const files = await fs.readdir(dir).catch(() => [] as string[]);
    const globs = await this.globs();
    const out: Launcher[] = [];
    for (const f of files.sort()) {
      if (!f.endsWith(".desktop")) continue;
      const id = f.slice(0, -".desktop".length);
      if (!LAUNCHER_ID.test(id)) continue;
      const entry = parseDesktopEntry(await fs.readFile(join(dir, f), "utf8").catch(() => ""));
      if (!entry || !execArgv(entry.exec)) continue;
      out.push({
        id,
        name: pickLocalized(entry.name, entry.names, languages),
        comment: pickLocalized(entry.comment, entry.comments, languages),
        hasIcon: (await this.iconFile(entry.icon)) !== null,
        actions: entry.actions
          .filter((a) => execArgv(a.exec))
          .map((a) => ({
            id: a.id,
            name: pickLocalized(a.name, a.names, languages),
          })),
        opens: globs && execTakesFile(entry.exec) ? claimsOf(globs, entry.mimeTypes) : [],
      });
    }
    return out;
  }

  private globsMissing: string | null = null;

  private async globs(): Promise<MimeGlobs | null> {
    if (!this.paths) return null;
    const found = await loadGlobs(this.paths.profile);
    if ("globs" in found) {
      this.globsMissing = null;
      return found.globs;
    }
    if (this.globsMissing !== found.missing) {
      this.globsMissing = found.missing;
      this.logger.warn(
        `No Linux app is offered in Open with: ${found.missing}, so file names can't be matched to types`,
      );
    }
    return null;
  }

  private async entry(id: string) {
    const dir = this.applicationsDir();
    if (!dir || !LAUNCHER_ID.test(id)) return null;
    return parseDesktopEntry(await fs.readFile(join(dir, `${id}.desktop`), "utf8").catch(() => ""));
  }

  private async iconFile(icon: string): Promise<string | null> {
    if (!this.paths || !icon) return null;
    const paths = this.paths;
    const store = await fs.realpath(paths.store).catch(() => paths.store);
    const inStore = async (path: string) => {
      const real = await fs.realpath(path).catch(() => null);
      return real && (real.startsWith(store + "/") || real.startsWith("/nix/store/")) ? real : null;
    };
    if (icon.startsWith("/")) {
      const ext = extname(icon).toLowerCase();
      return ext === ".png" || ext === ".svg" ? inStore(icon) : null;
    }
    if (!/^[A-Za-z0-9._+-]+$/.test(icon)) return null;
    const themes = join(this.paths.profile, "share", "icons", "hicolor");
    for (const size of ICON_DIRS) {
      for (const ext of size === "scalable" ? [".svg"] : [".png"]) {
        const found = await inStore(join(themes, size, "apps", icon + ext));
        if (found) return found;
      }
    }
    for (const ext of [".svg", ".png"]) {
      const found = await inStore(join(this.paths.profile, "share", "pixmaps", icon + ext));
      if (found) return found;
    }
    return null;
  }

  async icon(id: string): Promise<{ path: string; type: string }> {
    const entry = await this.entry(id);
    const path = entry ? await this.iconFile(entry.icon) : null;
    if (!path) throw new NotFoundException("No icon");
    return {
      path,
      type: path.endsWith(".svg") ? "image/svg+xml" : "image/png",
    };
  }

  async launch(
    id: string,
    session: unknown,
    action?: string,
    file?: { root: FileRoot; path: string },
  ): Promise<{ pid: number }> {
    const sid = this.requireSession(session);
    const entry = await this.entry(id);
    if (!entry) throw new NotFoundException("No such Linux app");
    let exec = entry.exec;
    if (action !== undefined) {
      const found = ACTION_ID.test(action) ? entry.actions.find((a) => a.id === action) : undefined;
      if (!found) throw new NotFoundException(`${entry.name} has no such action`);
      exec = found.exec;
    }
    let real: string | undefined;
    if (file) {
      if (action !== undefined || !execTakesFile(exec))
        throw new BadRequestException(`${entry.name} doesn't open files`);
      real = await resolveFileInHome(file.root, file.path);
    }
    const argv = execArgv(exec, real);
    if (!argv) throw new NotFoundException("No such Linux app");
    const env = terminalEnv(childEnv(), sid, this.wayland.x11Display(sid));
    const child = spawn(argv[0], argv.slice(1), {
      env,
      cwd: resolve(env.HOME ?? "/"),
      stdio: "ignore",
      detached: true,
    });
    const pid = await new Promise<number>((ok, fail) => {
      child.once("spawn", () => {
        const childPid = required(child.pid, "the child's pid");
        raiseOomScore(childPid);
        ok(childPid);
      });
      child.once("error", (err) => fail(new BadRequestException(`Cannot start ${entry.name}: ${err.message}`)));
    });
    child.unref();
    this.sessionApps.record(sid, pid);
    // Firefox (and apps like it) sets its own main process's score back to
    // 0 while it starts, which ties it with the backend; once it is up, the
    // score stays where it is put. Its content processes keep the ones
    // Firefox gives them.
    const reRaise = REAPPLY_OOM_SCORE_AFTER_MS.map((ms) =>
      setTimeout(() => {
        if (child.exitCode === null && child.signalCode === null) raiseOomScore(pid);
      }, ms).unref(),
    );
    child.once("exit", (_code, signal) => {
      for (const t of reRaise) clearTimeout(t);
      this.sessionApps.exited(sid, pid);
      if (signal === "SIGKILL" && this.oomKills.happened()) {
        this.wayland.sendToTab(sid, {
          type: "app_stopped",
          app: entry.name,
          reason: "memory",
        });
      }
    });
    this.logger.log(`Started ${entry.name} (${id}) in a session's display, group ${pid}`);
    return { pid };
  }
}

function appendLog(job: Job, text: string): void {
  job.log += text;
  if (job.log.length > LOG_MAX) job.log = job.log.slice(job.log.length - LOG_MAX);
}

export function parseProfileList(json: string): InstalledApp[] {
  let parsed: unknown;
  try {
    parsed = JSON.parse(json);
  } catch {
    return [];
  }
  const elements = (parsed as { elements?: unknown })?.elements;
  if (!elements || typeof elements !== "object") return [];
  const out: InstalledApp[] = [];
  for (const [name, raw] of Object.entries(elements as Record<string, unknown>)) {
    const e = raw as {
      attrPath?: unknown;
      storePaths?: unknown;
      originalUrl?: unknown;
    };
    const attrPath = typeof e.attrPath === "string" ? e.attrPath : "";
    const attr = attrPath.replace(/^(legacyPackages|packages)\.[^.]+\./, "") || name;
    const store = Array.isArray(e.storePaths) && typeof e.storePaths[0] === "string" ? e.storePaths[0] : "";
    const version = /-(\d[^-]*)$/.exec(basename(store))?.[1] ?? "";
    out.push({
      name,
      attr,
      version,
      nixpkgs: e.originalUrl === "flake:nixpkgs",
    });
  }
  return out.sort((a, b) => a.name.localeCompare(b.name));
}
