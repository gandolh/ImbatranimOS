import { percentile } from "../run.mjs";
import { BROWSERS, TERMINAL } from "./apps.mjs";

export const STAGES = {
  copy: "Copy and compare",
  compose: "Compose",
  scroll: "Scroll search",
  choose: "Choosing",
  convert: "Colour conversion",
  vp8_start: "Starting a VP8 stream",
  vp8: "VP8",
  jpeg: "JPEG",
  lossless: "Lossless WebP",
  write: "Writing to the control socket",
};

const TICK_MS = 10;
const START = "<!-- tables: node scripts/bench/rendering.mjs --fill -->";
const END = "<!-- end of the tables -->";
const NOT_YET = "not measured yet";
const CLIP_RATE = 30;
const CAP_NAMES = { 0.5: "half a CPU", 1: "one CPU", 2: "two CPUs" };

export const capName = (cpus) => CAP_NAMES[cpus];

const sum = (values) => values.reduce((a, b) => a + b, 0);
const sorted = (values) => [...values].sort((a, b) => a - b);
const median = (values) => percentile(sorted(values), 0.5);

/**
 * A role's CPU between two readings. Threads give nanoseconds, but one that ended took its time with it; the process's
 * own total keeps it, in ticks of 10 ms, so that is used for a process that lost a thread.
 */
export function spentMs(before, after, role) {
  const of = (p) => before.find((b) => b.pid === p.pid) ?? { ticks: 0, threads: {} };
  return sum(
    after
      .filter((p) => p.role === role)
      .map((p) => {
        const from = of(p);
        if (Object.keys(from.threads).some((tid) => !(tid in p.threads))) return (p.ticks - from.ticks) * TICK_MS;
        return sum(Object.entries(p.threads).map(([tid, ns]) => ns - (from.threads[tid] ?? 0))) / 1e6;
      }),
  );
}

/**
 * From each key to the first frame that shows it. A slow computer draws two or three keys at once, so the first frame
 * after a key can still be an earlier one's. A frame's right edge tells: a typed line grows by a letter a key, and the
 * cursor stands behind the letter. `late` counts the keys that came after the next one was pressed.
 */
export function keyDelays(keys, frames) {
  const delays = [];
  let late = 0;
  for (const [i, key] of keys.entries()) {
    const letters = TERMINAL.prompt.length + i + 2;
    const frame = frames.find((f) => f.at > key && f.right >= (letters * f.width) / TERMINAL.columns);
    if (!frame) continue;
    delays.push(frame.at - key);
    if (frame.at > (keys[i + 1] ?? Infinity)) late += 1;
  }
  return { delays, late, missed: keys.length - delays.length };
}

export function hostTimes(before, after) {
  const stages = {};
  for (const name of Object.keys(STAGES)) {
    const [a, b] = [before.stages[name], after.stages[name]];
    stages[name] = { ms: (b.ns - a.ns) / 1e6, calls: b.calls - a.calls };
  }
  const cpuMs = (after.cpu_ns - before.cpu_ns) / 1e6;
  return { cpuMs, stages, restMs: cpuMs - sum(Object.values(stages).map((s) => s.ms)) };
}

function spread(values, digits = 1) {
  if (values.length === 0) return NOT_YET;
  const [low, ...rest] = sorted(values);
  return `${median(values).toFixed(digits)} (${low.toFixed(digits)} to ${(rest.at(-1) ?? low).toFixed(digits)})`;
}

const row = (cells) => `| ${cells.join(" | ")} |`;
export const table = (head, rows) => [row(head), row(head.map(() => "---")), ...rows.map(row)].join("\n");
const share = (ms, run) => (ms / run.ms) * 100;

function conditionsLine(about) {
  if (!about) return "No set of runs yet.";
  const { cpu, cpus, memoryGiB, native } = about.machine;
  const where = native ? "natively, without a container" : "in the dev container";
  return (
    `**Read** ${where}, on ${cpu}, ${cpus} CPUs, ${memoryGiB} GiB. **The browser** is ${BROWSERS[about.browser].title}. ` +
    `**The build** is ${about.builds.map((b) => b.commit).join(", ")}.`
  );
}

export function tables(workloads, caps, runs, about = null) {
  const cells = workloads.flatMap((w) =>
    caps.map((cpus) => ({ w, cpus, runs: runs.filter((r) => r.workload === w.name && r.cpus === cpus) })),
  );
  const kept = (cell) => cell.runs.filter((r) => !r.dropped);

  const keys = cells
    .filter(({ w }) => w.types)
    .map((cell) => {
      const all = sorted(kept(cell).flatMap((r) => r.keys));
      const ms = (p) => (all.length ? `${percentile(all, p).toFixed(1)} ms` : NOT_YET);
      const perRun = spread(kept(cell).map((r) => median(r.keys)));
      return [
        cell.w.what,
        cell.cpus,
        ms(0.5),
        ms(0.95),
        perRun,
        all.length ? `${sum(kept(cell).map((r) => r.late))} of ${all.length}` : NOT_YET,
      ];
    });

  const cpu = cells.map((cell) => {
    const of = (pick, digits) => spread(kept(cell).map(pick), digits);
    const measured = kept(cell).length > 0;
    const byApp = (pick) =>
      measured ? cell.w.apps.map((app) => `${app} ${of((r) => pick(r, app))}`).join("<br>") : NOT_YET;
    const aSecond = (r, app) => ((r.frames[app]?.count ?? 0) / r.ms) * 1000;
    const frames = (r) => sum(Object.values(r.frames).map((f) => f.count));
    return [
      cell.w.what,
      cell.cpus,
      byApp((r, app) => share(r.apps[app], r)),
      of((r) => share(r.host.cpuMs, r)),
      of((r) => share(r.backendMs, r)),
      of((r) => share(r.tab.page, r)),
      of((r) => share(r.tab.all, r)),
      byApp(aSecond),
      cell.w.clip ? of((r) => 100 - (aSecond(r, "browser") / CLIP_RATE) * 100, 0) : "",
      of((r) => sum(Object.values(r.frames).map((f) => f.bytes)) / 1024 / frames(r)),
      of((r) => r.host.cpuMs / frames(r), 2),
    ];
  });

  const stages = caps.map((cpus) => {
    const columns = cells.filter((c) => c.cpus === cpus);
    const line = (label, pick) => [
      label,
      ...columns.map((cell) => {
        const own = kept(cell);
        if (own.length === 0) return NOT_YET;
        const part = median(own.map((r) => (pick(r) / r.host.cpuMs) * 100));
        return `${median(own.map((r) => share(pick(r), r))).toFixed(2)} (${part.toFixed(0)}%)`;
      }),
    ];
    const rows = Object.entries(STAGES).map(([name, label]) => line(label, (r) => r.host.stages[name].ms));
    rows.push(line("The rest: Wayland, input, the event loop", (r) => r.host.restMs));
    rows.push(line("**Stages and rest**", (r) => r.host.cpuMs));
    rows.push(line("The host from `/proc`", (r) => r.host.procMs));
    return `### The host by stage, ${capName(cpus)}, in percent of one core\n\n${table(["Stage", ...columns.map((c) => c.w.what)], rows)}`;
  });

  const conditions = cells.map((cell) => {
    const of = (pick, digits) => spread(kept(cell).map(pick), digits);
    const limits = [...new Set(kept(cell).map((r) => (r.caps.memoryMax === "max" ? "none" : "1 GiB")))].join(", ");
    return [
      cell.w.what,
      cell.cpus,
      `${kept(cell).length} (${cell.runs.length - kept(cell).length})`,
      of((r) => r.load.start, 2),
      of((r) => r.elsewhereCores, 2),
      of((r) => (r.throttledMs / r.ms) * 1000, 0),
      of((r) => r.anonMiB, 0),
      limits || NOT_YET,
    ];
  });

  const by = ["Workload", "CPUs"];
  return [
    conditionsLine(about),
    `### Key to frame\n\n${table([...by, "Median", "p95", "The runs' medians, ms", "Shown after the next key"], keys)}`,
    `### CPU by process, in percent of one core\n\n${table([...by, "App", "Host", "Backend", "Tab, its page", "Tab, all of Chromium", "Frames a second", "Of the clip's 30 a second, lost, %", "KiB a frame", "Host ms a frame"], cpu)}`,
    ...stages,
    `### The conditions\n\n${table([...by, "Runs (dropped)", "Load at the start", "Other work, cores", "Throttled, ms a second", "Memory in use, MiB", "Memory cap"], conditions)}`,
  ].join("\n\n");
}

export function fill(page, text) {
  const [from, to] = [page.indexOf(START), page.indexOf(END)];
  if (from < 0 || to < from) throw new Error("the page has lost the marks around its tables");
  return `${page.slice(0, from + START.length)}\n\n${text}\n\n${page.slice(to)}`;
}
