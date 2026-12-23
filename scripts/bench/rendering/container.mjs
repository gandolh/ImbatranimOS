import { execFileSync, spawn } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import path from "node:path";
import readline from "node:readline";
import { benchDir } from "../lib.mjs";
import { files, hostBinary, root } from "./prepare.mjs";

const NAME = process.env.BENCH_CONTAINER ?? "infrastructure-dev-1";
const GIB = 1024 ** 3;
const PERIOD = 100_000;
const DIR = "/tmp/bench";
const BACKEND_DIST = "/app/apps/backend/dist-bench";
const RUNTIME_DIR = `${DIR}/run`;

export const inside = (name) => `${DIR}/${name}`;
export const PORT = 3001;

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
export class Container {
  #agent = null;
  #started = false;
  #waiting = new Map();
  #next = 1;
  #before = path.join(benchDir(), "limits-before.json");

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
      `rm -rf ${DIR} ${BACKEND_DIST}; mkdir -p ${DIR}/home ${RUNTIME_DIR} && chmod 700 ${RUNTIME_DIR}`,
    );
    docker("cp", hostBinary, `${NAME}:${DIR}/imbatranim-wayland-host`);
    docker("cp", path.join(root, "apps/core/dist"), `${NAME}:${DIR}/public`);
    docker("cp", path.join(root, "apps/backend/dist"), `${NAME}:${BACKEND_DIST}`);
    docker("cp", path.join(root, "scripts/bench/container-agent.mjs"), `${NAME}:${DIR}/agent.mjs`);
    for (const file of Object.values(files)) docker("cp", path.join(benchDir(), file), `${NAME}:${DIR}/${file}`);
    this.#agent = spawn("docker", ["exec", "-i", NAME, "node", `${DIR}/agent.mjs`], {
      stdio: ["pipe", "pipe", "inherit"],
    });
    readline.createInterface({ input: this.#agent.stdout }).on("line", (line) => {
      const { id, value, error } = JSON.parse(line);
      const { resolve, reject } = this.#waiting.get(id);
      this.#waiting.delete(id);
      if (error) reject(new Error(`in the container: ${error}`));
      else resolve(value);
    });
    this.#agent.on("exit", () => {
      for (const { reject } of this.#waiting.values()) reject(new Error("the container's agent ended"));
      this.#waiting.clear();
    });
    return this.#ask("quiet");
  }

  #ask(command, args = {}) {
    const id = this.#next++;
    return new Promise((resolve, reject) => {
      this.#waiting.set(id, { resolve, reject });
      this.#agent.stdin.write(`${JSON.stringify({ id, command, ...args })}\n`);
    });
  }

  startBackend() {
    const env = {
      HOME: `${DIR}/home`,
      NODE_ENV: "production",
      PORT: String(PORT),
      FRONTEND_URL: `http://localhost:${PORT}`,
      BROWSER_PROXY_PORT: null,
      STATIC_ROOT: `${DIR}/public`,
      DB_PATH: `${DIR}/home/data/db.sqlite`,
      NOTES_DIR: `${DIR}/home/notes`,
      CONFIGS_DIR: `${DIR}/home/configs`,
      XDG_RUNTIME_DIR: RUNTIME_DIR,
      WAYLAND_HOST_BIN: `${DIR}/imbatranim-wayland-host`,
      BENCH_RUN: "1",
    };
    docker(
      "exec",
      NAME,
      "sh",
      "-c",
      `rm -rf ${DIR}/home && mkdir -p ${DIR}/home/data ${DIR}/home/notes ${DIR}/home/configs`,
    );
    const argv = ["node", "--max-semi-space-size=2", `${BACKEND_DIST}/main`];
    return this.#ask("start", { name: "backend", argv, env, cwd: "/app", log: `${DIR}/backend.log` });
  }

  startApp({ app, argv }, session) {
    const env = {
      HOME: `${DIR}/home`,
      XDG_RUNTIME_DIR: RUNTIME_DIR,
      WAYLAND_DISPLAY: `wayland-${session}`,
      DISPLAY: null,
      PATH: "/nix/var/imbatranim/state/profile/bin:/usr/local/bin:/usr/bin:/bin",
      PS1: "$ ",
      BENCH_APP: app,
      BENCH_RUN: "1",
    };
    const display = `${RUNTIME_DIR}/wayland-${session}`;
    return this.#ask("start", { name: app, argv, env, cwd: `${DIR}/home`, log: `${DIR}/${app}.log`, after: display });
  }

  write(file, text) {
    execFileSync("docker", ["exec", "-i", NAME, "sh", "-c", `mkdir -p "$(dirname ${file})" && cat > ${file}`], {
      input: text,
    });
  }

  read(edge) {
    return this.#ask("read", { edge, runtimeDir: RUNTIME_DIR });
  }

  stopAll() {
    return this.#ask("stopAll");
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
    this.#agent?.kill();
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
