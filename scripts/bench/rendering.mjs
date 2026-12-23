import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import path from "node:path";
import { setTimeout as sleep } from "node:timers/promises";
import { fileURLToPath } from "node:url";
import { benchDir } from "./lib.mjs";
import { Container, PORT } from "./rendering/container.mjs";
import { buildDesktop, buildHost, makeInputs, root, sumsInUse, whatIsMissing } from "./rendering/prepare.mjs";
import { fill, hostTimes, keyDelays, spentMs, tables } from "./rendering/results.mjs";
import { ENCODINGS, Tab } from "./rendering/tab.mjs";
import { lock, machine } from "./run.mjs";
import * as firefoxClip from "./workloads/firefox-clip.mjs";
import * as firefoxScroll from "./workloads/firefox-scroll.mjs";
import * as footScroll from "./workloads/foot-scroll.mjs";
import * as footTypingBesideClip from "./workloads/foot-typing-beside-clip.mjs";
import * as footTyping from "./workloads/foot-typing.mjs";

const WORKLOADS = [footTyping, footScroll, firefoxScroll, firefoxClip, footTypingBesideClip];
const CAPS = [1, 2];
const WARMUPS = 2;
const RUNS = 10;
const MAX_LOAD = 2;
const MAX_DRIFT = 0.1;
const BAD_IN_A_ROW = 3;
const START_SECONDS = { foot: 8, firefox: 20 };
const BETWEEN_SECONDS = 2;
const PAGE = path.join(root, "corpus/wiki/research-rendering-measured.md");
const RESULTS = path.join(benchDir(), "results");

const say = (line) => process.stderr.write(`${new Date().toTimeString().slice(0, 8)} ${line}\n`);
const load = () => Number(readFileSync("/proc/loadavg", "utf8").split(" ")[0]);

function busyMs() {
  const [user, nice, system, , , irq, softirq, steal] = readFileSync("/proc/stat", "utf8")
    .split("\n", 1)[0]
    .split(/\s+/)
    .slice(1)
    .map(Number);
  return (user + nice + system + irq + softirq + steal) * 10;
}

async function waitForQuiet() {
  for (let waited = 0; load() >= MAX_LOAD; waited++) {
    if (waited % 60 === 0) say(`waiting for a load under ${MAX_LOAD}, now ${load()}`);
    await sleep(1000);
  }
}

function framesByApp(seen) {
  const frames = {};
  for (const f of seen.frames) {
    const app = seen.windows[f.toplevel]?.app.includes("firefox") ? "firefox" : "foot";
    frames[app] ??= { count: 0, bytes: 0, vp8Keyframes: 0, encodings: {} };
    frames[app].count += 1;
    frames[app].bytes += f.bytes;
    if (f.keyframe) frames[app].vp8Keyframes += 1;
    for (const e of f.encodings) frames[app].encodings[ENCODINGS[e]] = (frames[app].encodings[ENCODINGS[e]] ?? 0) + 1;
  }
  return frames;
}

async function oneRun(desk, workload, windows, cpus, maxLoad) {
  await workload.before?.(desk, windows);
  await desk.tab.reset();
  const loadStart = load();
  const [tabStart, busyStart, ownStart] = [await desk.tab.cpu(), busyMs(), process.cpuUsage()];
  const start = await desk.container.read("start");
  await workload.measure(desk, windows);
  const end = await desk.container.read("end");
  const [tabEnd, busyEnd, own] = [await desk.tab.cpu(), busyMs(), process.cpuUsage(ownStart)];
  const seen = await desk.tab.seen();
  await workload.after?.(desk, windows);

  const ms = end.at - start.at;
  const foot = seen.frames.filter((f) => !seen.windows[f.toplevel]?.app.includes("firefox"));
  const { delays, missed } = keyDelays(seen.keys, foot);
  const tab = { page: tabEnd.page - tabStart.page, all: tabEnd.all - tabStart.all };
  const groupMs = (end.group.usageUs - start.group.usageUs) / 1000;
  const run = {
    workload: workload.name,
    cpus,
    at: new Date().toISOString(),
    ms,
    load: { start: loadStart, end: load() },
    host: { ...hostTimes(start.profile, end.profile), procMs: spentMs(start.times, end.times, "host") },
    apps: Object.fromEntries(workload.apps.map((app) => [app, spentMs(start.times, end.times, app)])),
    backendMs: spentMs(start.times, end.times, "backend"),
    tab,
    frames: framesByApp(seen),
    keys: delays,
    missed,
    throttledMs: (end.group.throttledUs - start.group.throttledUs) / 1000,
    anonMiB: end.group.anonBytes / 1024 ** 2,
    swapMiB: end.group.swapBytes / 1024 ** 2,
    caps: { cpuMax: end.group.cpuMax, memoryMax: end.group.memoryMax },
    elsewhereCores: Math.max(0, busyEnd - busyStart - groupMs - tab.all - (own.user + own.system) / 1000) / ms,
  };
  return { ...run, dropped: reasonToDrop(run, workload, end.group.oomKills - start.group.oomKills, maxLoad) };
}

function reasonToDrop(run, workload, oomKills, maxLoad) {
  if (run.load.start >= maxLoad) return `it began at a load of ${run.load.start}`;
  if (oomKills > 0) return "the kernel ended a process for memory";
  const drift = Math.abs(run.host.cpuMs - run.host.procMs) / run.host.procMs;
  if (!(drift <= MAX_DRIFT) || run.host.restMs < 0)
    return `the stages and /proc differ by ${(drift * 100).toFixed(0)}%`;
  return workload.complaint(run);
}

function line(run) {
  const share = (ms) => `${((ms / run.ms) * 100).toFixed(1)}%`;
  const frames = Object.entries(run.frames).map(([app, f]) => `${f.count} ${app} frames`);
  const parts = [`load ${run.load.start}`, `host ${share(run.host.cpuMs)}`, ...frames];
  if (run.keys.length > 0)
    parts.push(`key to frame ${[...run.keys].sort((a, b) => a - b)[run.keys.length >> 1].toFixed(1)} ms`);
  if (run.dropped) parts.push(`DROPPED: ${run.dropped}`);
  return parts.join(", ");
}

const folderOf = (set, workload, cpus) => path.join(set, `${workload.name}-${cpus}cpu`);

function saved(set) {
  if (!existsSync(set)) return [];
  return readdirSync(set, { recursive: true })
    .filter((file) => /-\d+cpu\/run-.*\.json$/.test(file))
    .sort()
    .map((file) => JSON.parse(readFileSync(path.join(set, file), "utf8")));
}

const kept = (runs, workload, cpus) =>
  runs.filter((r) => r.workload === workload.name && r.cpus === cpus && !r.dropped).length;

async function cell({ container, set, workload, cpus, warmups, runs, anyLoad, memoryCap }) {
  const folder = folderOf(set, workload, cpus);
  mkdirSync(folder, { recursive: true });
  const tab = new Tab();
  try {
    container.uncap();
    await container.startBackend();
    const session = await tab.open(`http://localhost:${PORT}`);
    const desk = {
      container,
      tab,
      async open(app, title) {
        if (app.file) container.write(app.file, app.text);
        await container.startApp(app, session);
        return tab.window(app.app, title);
      },
    };
    const windows = await workload.open(desk);
    await sleep(2000);
    container.capCpus(cpus);
    if (memoryCap) container.capMemory();
    const turn = async () => {
      if (!anyLoad) await waitForQuiet();
      const run = await oneRun(desk, workload, windows, cpus, anyLoad ? Infinity : MAX_LOAD);
      await sleep(BETWEEN_SECONDS * 1000);
      return run;
    };
    for (let i = 1; i <= warmups; i++) say(`${workload.name}, ${cpus} CPU, warmup ${i}: ${line(await turn())}`);
    let have = kept(saved(set), workload, cpus);
    for (let bad = 0; have < runs;) {
      const run = await turn();
      writeFileSync(path.join(folder, `run-${run.at.replace(/[:.]/g, "-")}.json`), JSON.stringify(run, null, 1));
      if (!run.dropped) have += 1;
      say(`${workload.name}, ${cpus} CPU, run ${have} of ${runs}: ${line(run)}`);
      bad = run.dropped && !run.dropped.startsWith("it began at a load") ? bad + 1 : 0;
      if (bad === BAD_IN_A_ROW) {
        await tab.screenshot(path.join(folder, "stuck.png"));
        throw new Error(`${workload.name}: ${bad} runs in a row went wrong (${run.dropped}); see ${folder}/stuck.png`);
      }
    }
  } catch (err) {
    await tab.screenshot(path.join(folder, "stuck.png")).catch(() => undefined);
    throw err;
  } finally {
    await tab.close();
    await container.stopAll();
  }
}

function minutes(todo, warmups, runs) {
  const seconds = todo.map(({ workload, have }) => {
    const settle = workload.before ? 4 : 0;
    const starts = workload.apps.reduce((total, app) => total + START_SECONDS[app], 0);
    return starts + (warmups + runs - have) * (workload.seconds + settle + BETWEEN_SECONDS + 0.5);
  });
  return Math.ceil(seconds.reduce((a, b) => a + b, 0) / 60);
}

function describe() {
  const { cpu, cpus, memoryGiB, node } = machine();
  return { cpu, cpus, memoryGiB, node };
}

function webSum() {
  const dist = path.join(root, "apps/backend/dist");
  const scripts = readdirSync(dist, { recursive: true }).filter((f) => f.endsWith(".js"));
  const hash = createHash("sha256").update(readFileSync(path.join(root, "apps/core/dist/index.html")));
  for (const file of scripts.sort()) hash.update(readFileSync(path.join(dist, file)));
  return hash.digest("hex");
}

async function matrix({ trying, memoryCap }) {
  const missing = whatIsMissing();
  if (missing.length > 0) throw new Error(`run --prepare first; missing: ${missing.join(", ")}`);
  const sums = { ...(await sumsInUse()), desktop: webSum() };
  const id = createHash("sha256")
    .update(JSON.stringify([sums, memoryCap]))
    .digest("hex")
    .slice(0, 12);
  const set = path.join(RESULTS, trying ? "rendering-tries" : "rendering", id);
  const [warmups, runs] = trying ? [1, 1] : [WARMUPS, RUNS];
  const before = saved(set);
  const todo = WORKLOADS.flatMap((workload) =>
    CAPS.map((cpus) => ({ workload, cpus, have: kept(before, workload, cpus) })),
  ).filter(({ have }) => have < runs);

  mkdirSync(set, { recursive: true });
  const unlock = lock(benchDir());
  const container = new Container();
  const stop = (signal) => {
    say(`${signal}: putting the container back; start again to go on from here`);
    container.close();
    unlock();
    process.exit(130);
  };
  process.once("SIGINT", stop);
  process.once("SIGTERM", stop);
  try {
    say(
      `${todo.length} of ${WORKLOADS.length * CAPS.length} cells to do, about ${minutes(todo, warmups, runs)} minutes`,
    );
    if (!trying) say(`on a quiet machine; every wait for a load under ${MAX_LOAD} comes on top`);
    await container.open();
    if (memoryCap && !container.capMemory()) {
      throw new Error(
        "the container's memory limit can't be set: its cgroup files are read-only. See README.md, or pass --no-memory-cap",
      );
    }
    writeFileSync(path.join(set, "about.json"), JSON.stringify({ machine: describe(), sums, memoryCap }, null, 1));
    for (const { workload, cpus } of todo) {
      await cell({ container, set, workload, cpus, warmups, runs, anyLoad: trying, memoryCap });
    }
    say(`done: ${set}`);
  } finally {
    container.close();
    unlock();
  }
}

function newestSet() {
  const all = path.join(RESULTS, "rendering");
  const sets = existsSync(all) ? readdirSync(all).map((name) => path.join(all, name)) : [];
  return sets.sort((a, b) => statSync(a).mtimeMs - statSync(b).mtimeMs).at(-1) ?? null;
}

function fillPage() {
  const set = newestSet();
  const runs = set ? saved(set) : [];
  writeFileSync(PAGE, fill(readFileSync(PAGE, "utf8"), tables(WORKLOADS, CAPS, runs)));
  say(`${runs.filter((r) => !r.dropped).length} of ${WORKLOADS.length * CAPS.length * RUNS} runs in the tables`);
  if (set) process.stdout.write(readFileSync(path.join(set, "about.json"), "utf8") + "\n");
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const flags = new Set(process.argv.slice(2));
  const known = ["--prepare", "--raw", "--fill", "--try", "--no-memory-cap", "--restore"];
  const unknown = [...flags].filter((f) => !known.includes(f));
  if (unknown.length > 0) {
    process.stderr.write(`usage: rendering.mjs [${known.join("] [")}]\n`);
    process.exit(2);
  }
  if (flags.has("--prepare")) {
    buildHost(say);
    buildDesktop(say);
    for (const [name, sum] of Object.entries(await makeInputs(say, { raw: flags.has("--raw") }))) {
      process.stdout.write(`${sum}  ${name}\n`);
    }
  } else if (flags.has("--fill")) {
    fillPage();
  } else if (flags.has("--restore")) {
    new Container().restore();
  } else {
    await matrix({ trying: flags.has("--try"), memoryCap: !flags.has("--no-memory-cap") }).catch((err) => {
      say(err.message);
      process.exitCode = 1;
    });
  }
}
