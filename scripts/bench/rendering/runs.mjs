import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { setTimeout as sleep } from "node:timers/promises";
import { hostTimes, keyDelays, spentMs } from "./results.mjs";
import { ENCODINGS, Tab } from "./tab.mjs";

export const MAX_LOAD = 2;
export const BETWEEN_SECONDS = 2;
const MAX_ELSEWHERE_CORES = 0.25;
const MAX_DRIFT = 0.1;
const FULL_MIB = 800;
const MAX_SWAPPED_MIB = 8;
const BAD_IN_A_ROW = 3;
const EMPTY_IN_A_ROW = 3;
const LAST_KEYS_MS = 1000;

export const say = (line) => process.stderr.write(`${new Date().toTimeString().slice(0, 8)} ${line}\n`);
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

/** One desktop with the workload's apps open and the cap on, ready for run after run. */
export class Desk {
  #folder;
  #windows;
  #wrong = 0;
  /** Memory grew near the cap of 1 GiB: the next run would measure the swapping, so it wants a fresh start. */
  full = false;

  constructor({ place, browser, workload, cpus, folder, about = {} }) {
    Object.assign(this, { place, browser, workload, cpus, about, tab: new Tab() });
    this.#folder = folder;
  }

  async start({ memoryCap }) {
    const { place, tab, workload } = this;
    mkdirSync(this.#folder, { recursive: true });
    await this.#orPicture(async () => {
      place.uncap();
      await place.startBackend();
      this.session = await tab.open(place.url);
      this.#windows = await workload.open(this);
      await sleep(2000);
      place.capCpus(this.cpus);
      if (memoryCap) place.capMemory();
    });
  }

  async open(app, title) {
    if (app.file) this.place.write(app.file, app.text);
    await this.place.startApp(app, this.session);
    return this.tab.window(title, app.id);
  }

  async turn({ anyLoad, keep = false }) {
    if (!anyLoad) await waitForQuiet();
    const run = await this.#orPicture(() => oneRun(this, this.#windows, anyLoad ? Infinity : MAX_LOAD));
    this.full = run.anonMiB > FULL_MIB;
    await sleep(BETWEEN_SECONDS * 1000);
    if (!keep) return run;
    writeFileSync(path.join(this.#folder, `run-${run.at.replace(/[:.]/g, "-")}.json`), JSON.stringify(run, null, 1));
    this.#wrong = run.dropped && !run.dropped.startsWith("busy") ? this.#wrong + 1 : 0;
    if (this.#wrong === BAD_IN_A_ROW) {
      await this.#orPicture(() => {
        throw new Error(`${this.workload.name}: ${this.#wrong} runs in a row went wrong (${run.dropped})`);
      });
    }
    return run;
  }

  async #orPicture(act) {
    try {
      return await act();
    } catch (err) {
      const picture = path.join(this.#folder, "stuck.png");
      await this.tab.screenshot(picture).then(
        () => say(`the screen as it was: ${picture}`),
        () => undefined,
      );
      throw err;
    }
  }

  async close() {
    await this.tab.close();
    await this.place.stopAll();
  }
}

function framesByApp(seen) {
  const frames = {};
  for (const f of seen.frames) {
    const app = seen.windows[f.toplevel]?.app.includes("foot") ? "foot" : "browser";
    frames[app] ??= { count: 0, bytes: 0, vp8Keyframes: 0, encodings: {} };
    frames[app].count += 1;
    frames[app].bytes += f.bytes;
    if (f.keyframe) frames[app].vp8Keyframes += 1;
    for (const e of f.encodings) frames[app].encodings[ENCODINGS[e]] = (frames[app].encodings[ENCODINGS[e]] ?? 0) + 1;
  }
  return frames;
}

async function oneRun(desk, windows, maxLoad) {
  const { workload, place, tab, cpus, about } = desk;
  await workload.before?.(desk, windows);
  await tab.reset();
  const loadStart = load();
  const [tabStart, busyStart, ownStart] = [await tab.cpu(), busyMs(), process.cpuUsage()];
  const start = await place.read("start");
  await workload.measure(desk, windows);
  const end = await place.read("end");
  const [tabEnd, busyEnd, own] = [await tab.cpu(), busyMs(), process.cpuUsage(ownStart)];
  const seen = await tab.seen();
  // The last keys' frames may still be on their way. They count for the keys, not for the run's frames and bytes.
  if (workload.types) await sleep(LAST_KEYS_MS);
  const later = await tab.seen();
  await workload.after?.(desk, windows);

  const ms = end.at - start.at;
  const { delays, late, missed } = keyDelays(
    later.keys,
    later.frames.filter((f) => later.windows[f.toplevel]?.app.includes("foot")),
  );
  const tabMs = { page: tabEnd.page - tabStart.page, all: tabEnd.all - tabStart.all };
  const groupMs = (end.group.usageUs - start.group.usageUs) / 1000;
  const run = {
    ...about,
    workload: workload.name,
    cpus,
    at: new Date().toISOString(),
    ms,
    load: { start: loadStart, end: load() },
    host: { ...hostTimes(start.profile, end.profile), procMs: spentMs(start.times, end.times, "host") },
    apps: Object.fromEntries(workload.apps.map((app) => [app, spentMs(start.times, end.times, app)])),
    backendMs: spentMs(start.times, end.times, "backend"),
    groupMs,
    tab: tabMs,
    frames: framesByApp(seen),
    keys: delays,
    late,
    missed,
    throttledMs: (end.group.throttledUs - start.group.throttledUs) / 1000,
    anonMiB: end.group.anonBytes / 1024 ** 2,
    swappedMiB: (end.group.swapBytes - start.group.swapBytes) / 1024 ** 2,
    caps: { cpuMax: end.group.cpuMax, memoryMax: end.group.memoryMax },
    elsewhereCores: Math.max(0, busyEnd - busyStart - groupMs - tabMs.all - (own.user + own.system) / 1000) / ms,
  };
  return { ...run, dropped: reasonToDrop(run, workload, end.group.oomKills - start.group.oomKills, maxLoad) };
}

function reasonToDrop(run, workload, oomKills, maxLoad) {
  // The load is a minute's average: it can still be low when another program has just begun.
  if (run.load.start >= maxLoad) return `busy: it began at a load of ${run.load.start}`;
  if (maxLoad !== Infinity && run.elsewhereCores > MAX_ELSEWHERE_CORES)
    return `busy: other programs used ${run.elsewhereCores.toFixed(2)} CPUs`;
  if (oomKills > 0) return "the kernel ended a process for memory";
  if (run.swappedMiB > MAX_SWAPPED_MIB) return `memory: ${run.swappedMiB.toFixed(0)} MiB went to swap during it`;
  const drift = Math.abs(run.host.cpuMs - run.host.procMs) / run.host.procMs;
  if (!(drift <= MAX_DRIFT) || run.host.restMs < 0)
    return `the stages and /proc differ by ${(drift * 100).toFixed(0)}%`;
  return workload.complaint(run);
}

/** Ends a cell whose starts bring nothing: a build that fills the memory at once would start for ever. */
export function countStarts(label) {
  let empty = 0;
  return (gained) => {
    empty = gained > 0 ? 0 : empty + 1;
    if (empty === EMPTY_IN_A_ROW) throw new Error(`${label}: ${empty} starts in a row gave no run that counts`);
  };
}

export function describeRun(run) {
  const share = (ms) => `${((ms / run.ms) * 100).toFixed(1)}%`;
  const frames = Object.entries(run.frames).map(([app, f]) => `${f.count} ${app} frames`);
  const parts = [`load ${run.load.start}`, `host ${share(run.host.cpuMs)}`, ...frames];
  if (run.keys.length > 0)
    parts.push(`key to frame ${[...run.keys].sort((a, b) => a - b)[run.keys.length >> 1].toFixed(1)} ms`);
  if (run.dropped) parts.push(`DROPPED: ${run.dropped}`);
  return parts.join(", ");
}

/** Every run in a set's folder, oldest first. */
export function savedRuns(set) {
  if (!existsSync(set)) return [];
  return readdirSync(set, { recursive: true })
    .filter((file) => /(^|\/)run-[^/]*\.json$/.test(file))
    .map((file) => JSON.parse(readFileSync(path.join(set, file), "utf8")))
    .sort((a, b) => a.at.localeCompare(b.at));
}

export const isOf = (workload, cpus) => (run) => run.workload === workload.name && run.cpus === cpus;
