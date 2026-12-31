import { execFileSync, spawn } from "node:child_process";
import {
  chmodSync,
  copyFileSync,
  cpSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  statSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import net from "node:net";
import os from "node:os";
import path from "node:path";
import { Agent } from "./agent.mjs";
import { findHomes, Group } from "./cgroup.mjs";
import { Place } from "./place.mjs";
import { inputs, root } from "./prepare.mjs";

const NAME = "imbatranim-bench";
const GIB = 1024 ** 3;
const PATH = "/usr/local/bin:/usr/bin:/bin:/usr/games";

let homes = null;

/** Looked up once, before the first group opens: opening one can move this process to another group. */
function groupOf(side) {
  homes ??= findHomes({
    mounts: readFileSync("/proc/self/mounts", "utf8"),
    own: readFileSync("/proc/self/cgroup", "utf8"),
    isRoot: process.getuid() === 0,
  });
  return new Group(`${NAME}-${side}`, homes);
}

function idsOf(user) {
  const id = (flag) =>
    Number(execFileSync("id", [flag, user], { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] }));
  return { uid: id("-u"), gid: id("-g") };
}

/** Nobody runs a desktop as root, so root hands it to whoever called sudo, or to the owner of this checkout. */
function ordinaryUser() {
  if (process.getuid() !== 0) return {};
  const named = process.env.BENCH_USER ?? process.env.SUDO_USER;
  const { uid, gid } = named ? idsOf(named) : statSync(root);
  if (uid === 0) throw new Error("the desktop runs as an ordinary user: name one with BENCH_USER=<name>");
  return { uid, gid };
}

function freePort() {
  return new Promise((resolve, reject) => {
    const server = net.createServer().on("error", reject);
    server.listen(0, "127.0.0.1", () => {
      const { port } = server.address();
      server.close(() => resolve(port));
    });
  });
}

/**
 * One build's desktop on this computer, without a container: the backend, the host, the session bus and the apps run as
 * an ordinary user, in a cgroup of their own that holds the cap. `side` keeps two of them apart.
 */
export class Native extends Place {
  #build;
  #clip;
  #user;
  #group;

  constructor({ build, clip = "clip", side = "a" }) {
    const group = groupOf(side);
    const dir = mkdtempSync(path.join(os.tmpdir(), `${NAME}-${side}-`));
    super({
      dir,
      port: null,
      run: path.basename(dir),
      path: PATH,
      places: group.places,
      backend: {
        host: "127.0.0.1",
        argv: [process.execPath, "--max-semi-space-size=2", path.join(dir, "backend/dist/main.js")],
        cwd: dir,
        env: {
          LISTEN_ADDRESS: "127.0.0.1",
          MARKETPLACE_DIR: path.join(dir, "home/marketplace"),
          NIX_STATE_HOME: path.join(dir, "home/nix"),
          SHELL: "/bin/sh",
        },
      },
    });
    this.#build = build;
    this.#clip = clip;
    this.#group = group;
  }

  async open() {
    this.#user = ordinaryUser();
    this.#group.open();
    this.port = await freePort();
    chmodSync(this.dir, 0o755);
    copyFileSync(path.join(this.#build, "imbatranim-wayland-host"), this.inside("imbatranim-wayland-host"));
    chmodSync(this.inside("imbatranim-wayland-host"), 0o755);
    cpSync(path.join(this.#build, "public"), this.inside("public"), { recursive: true });
    cpSync(path.join(this.#build, "backend"), this.inside("backend/dist"), { recursive: true });
    symlinkSync(path.join(root, "apps/backend/node_modules"), this.inside("backend/node_modules"));
    symlinkSync(path.join(root, "node_modules"), this.inside("node_modules"));
    copyFileSync(path.join(root, "package.json"), this.inside("package.json"));
    copyFileSync(path.join(root, "scripts/bench/rendering-agent.mjs"), this.inside("agent.mjs"));
    for (const { from, name } of inputs(this.#clip)) copyFileSync(from, this.inside(name));
    this.#makeOwn("run", "logs");
    const agent = spawn(process.execPath, [this.inside("agent.mjs")], {
      ...this.#user,
      cwd: this.dir,
      env: { PATH, LANG: "C.UTF-8", HOME: this.inside("home") },
      stdio: ["pipe", "pipe", "inherit"],
    });
    this.#group.add(agent.pid);
    this.agent = new Agent(agent);
  }

  #makeOwn(...names) {
    for (const name of names) {
      mkdirSync(this.inside(name), { recursive: true, mode: 0o700 });
      this.#giveAway(this.inside(name));
    }
  }

  #giveAway(file) {
    if (this.#user.uid !== undefined) execFileSync("chown", ["-R", `${this.#user.uid}:${this.#user.gid}`, file]);
  }

  freshHome() {
    rmSync(this.inside("home"), { recursive: true, force: true });
    this.#makeOwn("home", "home/data", "home/notes", "home/configs", "home/marketplace", "home/nix");
  }

  write(file, text) {
    const folder = path.dirname(file);
    mkdirSync(folder, { recursive: true });
    writeFileSync(file, text);
    this.#giveAway(folder);
  }

  hasApp(command) {
    try {
      execFileSync(command, ["--version"], { ...this.#user, env: { PATH, HOME: this.dir }, stdio: "ignore" });
      return true;
    } catch {
      return false;
    }
  }

  capCpus(cpus) {
    this.#group.capCpus(cpus);
  }

  capMemory() {
    this.#group.capMemory(GIB);
    return true;
  }

  uncap() {
    this.#group.capCpus(null);
    this.#group.capMemory(null);
  }

  async stopAll() {
    await super.stopAll();
    this.#group.kill(this.agent.pid);
  }

  /** Synchronous, so that it also runs to its end when the benchmark is interrupted. */
  close() {
    this.#group.close();
    rmSync(this.dir, { recursive: true, force: true });
  }

  /** Clears what a benchmark left that was killed before it could. */
  static restore() {
    for (const side of ["a", "b"]) groupOf(side).close();
    for (const name of readdirSync(os.tmpdir())) {
      if (name.startsWith(`${NAME}-`)) rmSync(path.join(os.tmpdir(), name), { recursive: true, force: true });
    }
  }
}
