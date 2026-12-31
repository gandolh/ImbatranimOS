import { mkdirSync, readFileSync, rmdirSync, writeFileSync } from "node:fs";
import path from "node:path";

const PERIOD_US = 100_000;
const DIED = ["ESRCH", "ENOENT"];

const lines = (file) => readFileSync(file, "utf8").split("\n").filter(Boolean);
const pause = (ms) => Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms);

/**
 * Where a group of ours goes for each of the three things it needs. A computer has one tree for all of them (version 2),
 * a tree for each (version 1), or a mix. Root starts at the top of a tree, anyone else at the group they are in, which
 * has to be theirs to divide. `mounts` and `own` are the texts of /proc/self/mounts and /proc/self/cgroup.
 */
export function findHomes({ mounts, own, isRoot }) {
  const mounted = mounts.split("\n").map((line) => line.split(" "));
  const groups = own.split("\n").map((line) => line.split(":"));
  const inside = (tree) => (isRoot ? "" : (groups.find(([, names]) => names !== undefined && tree(names))?.[2] ?? ""));
  const home = (controller) => {
    const v1 = mounted.find(([, , type, options]) => type === "cgroup" && options.split(",").includes(controller));
    if (v1)
      return {
        version: 1,
        dir: path.join(
          v1[1],
          inside((names) => names.split(",").includes(controller)),
        ),
      };
    const v2 = mounted.find(([, , type]) => type === "cgroup2");
    if (v2)
      return {
        version: 2,
        dir: path.join(
          v2[1],
          inside((names) => names === ""),
        ),
      };
    throw new Error("this computer has no cgroups mounted, so nothing can be capped");
  };
  const cpu = home("cpu");
  return { cpu, usage: cpu.version === 2 ? cpu : home("cpuacct"), memory: home("memory") };
}

function refusal(err, { version, dir }) {
  if (!["EACCES", "EPERM", "EROFS"].includes(err.code)) return err;
  const orDelegated =
    version === 2
      ? ", or in a group that is yours: systemd-run --user --scope -p Delegate=yes node scripts/bench/rendering.mjs --native"
      : "";
  return new Error(
    `the caps need a cgroup, and this user may not make one in ${dir} (${err.code}). Run it as root${orDelegated}`,
  );
}

/** One group with a CPU and a memory limit. Everything started in it stays in it, and goes with it. */
export class Group {
  #homes;
  #name;
  #undo = [];

  /** `homes` comes from `findHomes`. */
  constructor(name, homes) {
    this.#name = name;
    this.#homes = homes;
  }

  #dirs() {
    return [...new Set(Object.values(this.#homes).map(({ dir }) => path.join(dir, this.#name)))];
  }

  /** What the agent reads: the same three, with our own group's folder. */
  get places() {
    const own = ({ version, dir }) => ({ version, dir: path.join(dir, this.#name) });
    return Object.fromEntries(Object.entries(this.#homes).map(([what, home]) => [what, own(home)]));
  }

  open() {
    this.remove();
    this.#divide();
    for (const home of Object.values(this.#homes)) {
      try {
        mkdirSync(path.join(home.dir, this.#name), { recursive: true });
      } catch (err) {
        this.close();
        throw refusal(err, home);
      }
    }
  }

  /** Version 2 gives a group's children a limit only when the group says so, and only when it holds no process itself. */
  #divide() {
    const wanted = ["cpu", "memory"].filter((what) => this.#homes[what].version === 2);
    if (wanted.length === 0) return;
    const { dir } = this.#homes[wanted[0]];
    const has = (file) => readFileSync(path.join(dir, file), "utf8").trim().split(" ");
    const lacking = wanted.filter((what) => !has("cgroup.controllers").includes(what));
    if (lacking.length > 0) {
      throw new Error(
        `the group ${dir} was not given the ${lacking.join(" and the ")} controller, so it can't cap anything`,
      );
    }
    const off = wanted.filter((what) => !has("cgroup.subtree_control").includes(what));
    if (off.length === 0) return;
    try {
      if (process.getuid() !== 0) this.#stepAside(dir);
      const control = path.join(dir, "cgroup.subtree_control");
      writeFileSync(control, off.map((what) => `+${what}`).join(" "));
      this.#undo.unshift(() => writeFileSync(control, off.map((what) => `-${what}`).join(" ")));
    } catch (err) {
      this.close();
      throw refusal(err, this.#homes[wanted[0]]);
    }
  }

  #stepAside(dir) {
    const aside = path.join(dir, `${this.#name}-aside`);
    mkdirSync(aside, { recursive: true });
    this.#undo.unshift(() => {
      move(aside, dir);
      rmdirSync(aside);
    });
    move(dir, aside);
  }

  add(pid) {
    for (const dir of this.#dirs()) writeFileSync(path.join(dir, "cgroup.procs"), String(pid));
  }

  capCpus(cpus) {
    const { version, dir } = this.places.cpu;
    const quota = cpus === null ? null : Math.round(cpus * PERIOD_US);
    if (version === 2) writeFileSync(path.join(dir, "cpu.max"), `${quota ?? "max"} ${PERIOD_US}`);
    else {
      writeFileSync(path.join(dir, "cpu.cfs_period_us"), String(PERIOD_US));
      writeFileSync(path.join(dir, "cpu.cfs_quota_us"), String(quota ?? -1));
    }
  }

  capMemory(bytes) {
    const { version, dir } = this.places.memory;
    if (version === 2) writeFileSync(path.join(dir, "memory.max"), String(bytes ?? "max"));
    else writeFileSync(path.join(dir, "memory.limit_in_bytes"), String(bytes ?? -1));
  }

  /** Ends everything in the group but `spared`. Waits, because a process holds its files until it is gone. */
  kill(spared) {
    const [dir] = this.#dirs();
    for (let tries = 0; tries < 200; tries++) {
      const left = processesOf(dir).filter((pid) => pid !== spared);
      if (left.length === 0) return;
      for (const pid of left) killOne(pid);
      pause(25);
    }
    throw new Error(`processes in ${dir} don't end`);
  }

  /** The group and what is in it, also one that a killed benchmark left. */
  remove() {
    this.kill();
    for (const dir of this.#dirs()) {
      for (let tries = 0; ; tries++) {
        try {
          rmdirSync(dir);
          break;
        } catch (err) {
          if (err.code === "ENOENT") break;
          if (err.code !== "EBUSY" || tries === 100) throw err;
          pause(25);
        }
      }
    }
  }

  close() {
    this.remove();
    for (const undo of this.#undo.splice(0)) undo();
  }
}

function processesOf(dir) {
  try {
    return lines(path.join(dir, "cgroup.procs")).map(Number);
  } catch (err) {
    if (err.code === "ENOENT") return [];
    throw err;
  }
}

function killOne(pid) {
  try {
    process.kill(pid, "SIGKILL");
  } catch (err) {
    if (!DIED.includes(err.code)) throw err;
  }
}

function move(from, to) {
  for (const pid of processesOf(from)) {
    try {
      writeFileSync(path.join(to, "cgroup.procs"), String(pid));
    } catch (err) {
      if (!DIED.includes(err.code)) throw err;
    }
  }
}
