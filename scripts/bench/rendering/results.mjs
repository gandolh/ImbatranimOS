import { percentile } from "../run.mjs";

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

const sum = (values) => values.reduce((a, b) => a + b, 0);
const sorted = (values) => [...values].sort((a, b) => a - b);
export const median = (values) => percentile(sorted(values), 0.5);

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

/** From each key to the first frame of the window after it. A key whose frame hadn't come by the next key is missed. */
export function keyDelays(keys, frames) {
  const delays = [];
  for (const [i, key] of keys.entries()) {
    const frame = frames.find((f) => f.at > key);
    if (frame && frame.at < (keys[i + 1] ?? Infinity)) delays.push(frame.at - key);
  }
  return { delays, missed: keys.length - delays.length };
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
const table = (head, rows) => [row(head), row(head.map(() => "---")), ...rows.map(row)].join("\n");
const share = (ms, run) => (ms / run.ms) * 100;

export function tables(workloads, caps, runs) {
  const cells = workloads.flatMap((w) =>
    caps.map((cpus) => ({ w, cpus, runs: runs.filter((r) => r.workload === w.name && r.cpus === cpus) })),
  );
  const kept = (cell) => cell.runs.filter((r) => !r.dropped);
  const shown = (w, r) => r.frames[w.app];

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
        all.length ? sum(kept(cell).map((r) => r.missed)) : NOT_YET,
      ];
    });

  const cpu = cells.map((cell) => {
    const of = (pick, digits) => spread(kept(cell).map(pick), digits);
    const apps = cell.w.apps.map((app) => `${app} ${of((r) => share(r.apps[app], r))}`).join("<br>");
    const measured = kept(cell).length > 0;
    return [
      cell.w.what,
      cell.cpus,
      measured ? apps : NOT_YET,
      of((r) => share(r.host.cpuMs, r)),
      of((r) => share(r.backendMs, r)),
      of((r) => share(r.tab.page, r)),
      of((r) => share(r.tab.all, r)),
      of((r) => (shown(cell.w, r).count / r.ms) * 1000),
      of((r) => r.host.cpuMs / sum(Object.values(r.frames).map((f) => f.count)), 2),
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
    return `### The host by stage, ${cpus === 1 ? "one CPU" : "two CPUs"}\n\n${table(["Stage", ...columns.map((c) => c.w.what)], rows)}`;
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
    `### Key to frame\n\n${table([...by, "Median", "p95", "The runs' medians, ms", "Keys without a frame"], keys)}`,
    `### CPU by process, in percent of one core\n\n${table([...by, "App", "Host", "Backend", "Tab, its page", "Tab, all of Chromium", "Frames a second", "Host ms a frame"], cpu)}`,
    ...stages,
    `### The conditions\n\n${table([...by, "Runs (dropped)", "Load at the start", "Other work, cores", "Throttled, ms a second", "Memory in use, MiB", "Memory cap"], conditions)}`,
  ].join("\n\n");
}

export function fill(page, text) {
  const [from, to] = [page.indexOf(START), page.indexOf(END)];
  if (from < 0 || to < from) throw new Error("the page has lost the marks around its tables");
  return `${page.slice(0, from + START.length)}\n\n${text}\n\n${page.slice(to)}`;
}
