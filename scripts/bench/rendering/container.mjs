import { execFileSync, spawn } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import path from "node:path";
import { benchDir } from "../lib.mjs";
import { Agent } from "./agent.mjs";
import { Place } from "./place.mjs";
import { inputs, root } from "./prepare.mjs";

const NAME = process.env.BENCH_CONTAINER ?? "infrastructure-dev-1";
const GIB = 1024 ** 3;
const PERIOD = 100_000;
const DIR = "/tmp/bench";
const BACKEND_DIST = "/app/apps/backend/dist-bench";
const CGROUP = { version: 2, dir: "/sys/fs/cgroup" };

function docker(...args) {
  return execFileSync("docker", args, { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] }).trim();
}

function asRoot(script) {
  try {
    docker("exec", "-u", "root", NAME, "sh", "-c", script);
    return true;
  } catch {
    return false;
  }
}

/**
 * The dev container, borrowed for one matrix: started, its dev servers put aside, one backend of our own per cell, and
 * at the end stopped again with the limits it had.
 */
export class Container extends Place {
  #build;
  #clip;
  #started = false;
  #before = path.join(benchDir(), "limits-before.json");

  constructor({ build, clip } = {}) {
    super({
      dir: DIR,
      port: 3001,
      run: "1",
      path: "/nix/var/imbatranim/state/profile/bin:/usr/local/bin:/usr/bin:/bin",
      places: { cpu: CGROUP, usage: CGROUP, memory: CGROUP },
      backend: {
        host: "localhost",
        argv: ["node", "--max-semi-space-size=2", `${BACKEND_DIST}/main`],
        cwd: "/app",
        env: {},
      },
    });
    this.#build = build;
    this.#clip = clip;
  }

  open() {
    const state = JSON.parse(docker("inspect", "-f", "{{json .State.Running}}", NAME));
    if (state)
      throw new Error(`${NAME} is running. Stop it first (docker stop ${NAME}): the runs need it to themselves.`);
    // A file still here is from a matrix that was killed: the container has that one's limits, not its own.
    if (!existsSync(this.#before)) {
      const { CpuPeriod: period, CpuQuota: quota } = JSON.parse(docker("inspect", "-f", "{{json .HostConfig}}", NAME));
      mkdirSync(benchDir(), { recursive: true });
      writeFileSync(this.#before, JSON.stringify({ period, quota }));
    }
    docker("start", NAME);
    this.#started = true;
    docker(
      "exec",
      NAME,
      "sh",
      "-c",
      `rm -rf ${DIR} ${BACKEND_DIST}; mkdir -p ${DIR}/home ${DIR}/logs ${this.runtimeDir} && chmod 700 ${this.runtimeDir}`,
    );
    docker("cp", path.join(this.#build, "imbatranim-wayland-host"), `${NAME}:${DIR}/imbatranim-wayland-host`);
    docker("cp", path.join(this.#build, "public"), `${NAME}:${DIR}/public`);
    docker("cp", path.join(this.#build, "backend"), `${NAME}:${BACKEND_DIST}`);
    docker("cp", path.join(root, "scripts/bench/rendering-agent.mjs"), `${NAME}:${DIR}/agent.mjs`);
    for (const { from, name } of inputs(this.#clip)) docker("cp", from, `${NAME}:${DIR}/${name}`);
    this.agent = new Agent(
      spawn("docker", ["exec", "-i", NAME, "node", `${DIR}/agent.mjs`], { stdio: ["pipe", "pipe", "inherit"] }),
    );
    return this.agent.ask("quiet");
  }

  freshHome() {
    const home = `${DIR}/home`;
    docker("exec", NAME, "sh", "-c", `rm -rf ${home} && mkdir -p ${home}/data ${home}/notes ${home}/configs`);
  }

  write(file, text) {
    execFileSync("docker", ["exec", "-i", NAME, "sh", "-c", `mkdir -p "$(dirname ${file})" && cat > ${file}`], {
      input: text,
    });
  }

  hasApp(command) {
    try {
      docker("exec", NAME, "sh", "-c", `PATH=${this.path} ${command} --version`);
      return true;
    } catch {
      return false;
    }
  }

  capCpus(cpus) {
    docker("update", "--cpu-period", String(PERIOD), "--cpu-quota", String(cpus * PERIOD), NAME);
  }

  /** False where the container's cgroup files are read-only, which is Docker's default. */
  capMemory() {
    return asRoot(`echo ${GIB} > /sys/fs/cgroup/memory.max`);
  }

  uncap() {
    const { period, quota } = JSON.parse(readFileSync(this.#before, "utf8"));
    docker("update", "--cpu-period", String(period || PERIOD), "--cpu-quota", String(quota || -1), NAME);
    asRoot("echo max > /sys/fs/cgroup/memory.max");
  }

  /** Synchronous, so that it also runs to its end when the matrix is interrupted. */
  close() {
    this.agent?.kill();
    if (this.#started) this.restore();
  }

  /** What `close` does, also for a matrix that was killed before it could. */
  restore() {
    if (!existsSync(this.#before)) return;
    this.uncap();
    asRoot(`rm -rf ${DIR} ${BACKEND_DIST}`);
    docker("stop", "-t", "2", NAME);
    rmSync(this.#before);
  }
}
