import { spawn } from "node:child_process";
import { existsSync, openSync, readdirSync, readFileSync } from "node:fs";
import net from "node:net";
import path from "node:path";
import readline from "node:readline";
import { setTimeout as sleep } from "node:timers/promises";

const children = [];

function read(file) {
  try {
    return readFileSync(file, "utf8");
  } catch {
    return "";
  }
}

function processes() {
  const out = [];
  for (const dir of readdirSync("/proc")) {
    if (!/^\d+$/.test(dir)) continue;
    const stat = read(`/proc/${dir}/stat`);
    const end = stat.lastIndexOf(")");
    if (end < 0) continue;
    const fields = stat.slice(end + 2).split(" ");
    out.push({
      pid: Number(dir),
      comm: stat.slice(stat.indexOf("(") + 1, end),
      ppid: Number(fields[1]),
      ticks: Number(fields[11]) + Number(fields[12]),
    });
  }
  return out;
}

function descendants(of, all) {
  const found = new Set([of]);
  for (let size = 0; size !== found.size;) {
    size = found.size;
    for (const p of all) if (found.has(p.ppid)) found.add(p.pid);
  }
  found.delete(of);
  return [...found];
}

function threads(pid) {
  const out = {};
  try {
    for (const tid of readdirSync(`/proc/${pid}/task`)) {
      out[tid] = Number(read(`/proc/${pid}/task/${tid}/schedstat`).split(" ")[0]);
    }
  } catch {
    return out;
  }
  return out;
}

function roleOf(p, all) {
  const app = /(?:^|\0)BENCH_APP=([a-z]+)/.exec(read(`/proc/${p.pid}/environ`));
  if (app) return app[1];
  const backend = children.find((c) => c.name === "backend")?.pid;
  if (p.pid === backend) return "backend";
  if (p.comm.startsWith("imbatranim-wayl") && descendants(backend, all).includes(p.pid)) return "host";
  return null;
}

function processTimes() {
  const all = processes();
  return all.flatMap((p) => {
    const role = roleOf(p, all);
    return role ? [{ role, pid: p.pid, ticks: p.ticks, threads: threads(p.pid) }] : [];
  });
}

function profile(socket) {
  return new Promise((resolve, reject) => {
    let text = "";
    net
      .connect(socket)
      .on("data", (chunk) => (text += chunk))
      .on("end", () => resolve(JSON.parse(text)))
      .on("error", reject);
  });
}

function cgroup() {
  const field = (file, name) =>
    Number(new RegExp(`^${name} (\\d+)`, "m").exec(read(`/sys/fs/cgroup/${file}`))?.[1] ?? 0);
  return {
    cpuMax: read("/sys/fs/cgroup/cpu.max").trim(),
    memoryMax: read("/sys/fs/cgroup/memory.max").trim(),
    usageUs: field("cpu.stat", "usage_usec"),
    throttledUs: field("cpu.stat", "throttled_usec"),
    throttledPeriods: field("cpu.stat", "nr_throttled"),
    anonBytes: field("memory.stat", "anon"),
    swapBytes: Number(read("/sys/fs/cgroup/memory.swap.current")),
    oomKills: field("memory.events", "oom_kill"),
  };
}

const commands = {
  /** Frees the dev servers' ports and memory. Turbo is only paused: the container ends when its first process does. */
  quiet() {
    const own = descendants(1, processes()).map((pid) => ({
      pid,
      turbo: read(`/proc/${pid}/cmdline`).replaceAll("\0", " ").trim().endsWith("turbo dev"),
    }));
    for (const p of own) if (p.turbo) process.kill(p.pid, "SIGSTOP");
    for (const p of own) if (!p.turbo) process.kill(p.pid, "SIGKILL");
    return own.length;
  },

  async start({ name, argv, env, log, cwd, after }) {
    for (let tries = 0; after && !existsSync(after); tries++) {
      if (tries === 100) throw new Error(`${after} never appeared`);
      await sleep(100);
    }
    const out = openSync(log, "a");
    const merged = { ...process.env, ...env };
    for (const [key, value] of Object.entries(merged)) if (value === null) delete merged[key];
    const child = spawn(argv[0], argv.slice(1), { env: merged, cwd, detached: true, stdio: ["ignore", out, out] });
    child.on("error", (err) => process.stderr.write(`${name}: ${err.message}\n`));
    children.push({ name, pid: child.pid });
    return child.pid;
  },

  /** A window opens on the profile and closes on it, so the reading itself stays outside. */
  async read({ edge, runtimeDir }) {
    const socket = path.join(runtimeDir, "imbatranim-profile.sock");
    const at = () => Number(process.hrtime.bigint()) / 1e6;
    if (edge === "start") {
      const group = cgroup();
      const times = processTimes();
      return { group, times, profile: await profile(socket), at: at() };
    }
    const answer = { profile: await profile(socket), at: at() };
    return { ...answer, times: processTimes(), group: cgroup() };
  },

  stopAll() {
    for (const { pid } of children.splice(0)) {
      try {
        process.kill(-pid, "SIGKILL");
      } catch (err) {
        if (err.code !== "ESRCH") throw err;
      }
    }
    for (const p of processes()) {
      const env = read(`/proc/${p.pid}/environ`);
      if (p.pid !== process.pid && env.includes("BENCH_RUN=1")) process.kill(p.pid, "SIGKILL");
    }
    return null;
  },
};

readline.createInterface({ input: process.stdin }).on("line", (line) => {
  const { id, command, ...args } = JSON.parse(line);
  Promise.resolve()
    .then(() => commands[command](args))
    .then(
      (value) => process.stdout.write(`${JSON.stringify({ id, value })}\n`),
      (err) => process.stdout.write(`${JSON.stringify({ id, error: err.message })}\n`),
    );
});
