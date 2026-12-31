import path from "node:path";
import { int, rng } from "../lib.mjs";
import { percentile } from "../run.mjs";
import { BROWSERS } from "./apps.mjs";
import { capName, STAGES, table } from "./results.mjs";
import { countStarts, describeRun, Desk, isOf, savedRuns, say } from "./runs.mjs";

export const PAIRS = 10;
/** Then both desktops open afresh, the other way round, so that no build always goes first. */
const PAIRS_A_START = 5;
const WARMUPS = 2;
const RESAMPLES = 2000;

const sum = (values) => values.reduce((a, b) => a + b, 0);
const total = (runs, pick) => sum(runs.map(pick));
const framesOf = (run) => sum(Object.values(run.frames).map((f) => f.count));
const bytesOf = (run) => sum(Object.values(run.frames).map((f) => f.bytes));
const keysOf = (runs) => runs.flatMap((r) => r.keys).sort((a, b) => a - b);
const perFrame = (pick) => (runs) => total(runs, pick) / total(runs, framesOf);
const ofACore = (pick) => (runs) => (total(runs, pick) / total(runs, (r) => r.ms)) * 100;
const aSecond = (pick) => (runs) => (total(runs, pick) / total(runs, (r) => r.ms)) * 1000;
const CLIP_RATE = 30;

/** What the table holds for a workload. Each reading is taken over all runs of a build together. */
function readings(workload) {
  const rows = [];
  if (workload.types) {
    rows.push(["Key to frame, median, ms", (runs) => percentile(keysOf(runs), 0.5)]);
    rows.push(["Key to frame, p95, ms", (runs) => percentile(keysOf(runs), 0.95)]);
    rows.push([
      "Keys shown after the next key, of 40",
      (runs) => total(runs, (r) => r.late) / runs.length,
      "difference",
    ]);
  }
  if (workload.clip) {
    const came = aSecond((r) => r.frames.browser.count);
    const [started, drawn] = [(r) => r.frames.browser.vp8Keyframes, (r) => r.frames.browser.count];
    const restarts = (runs) => (total(runs, started) / total(runs, drawn)) * 100;
    rows.push(["Frames that start a new video stream, in a hundred", restarts, "difference"]);
    rows.push(["The clip's pictures lost, in a hundred", (runs) => 100 - (came(runs) / CLIP_RATE) * 100, "difference"]);
  }
  for (const app of workload.apps) rows.push([`Frames a second, ${app}`, aSecond((r) => r.frames[app]?.count ?? 0)]);
  rows.push(["KiB a frame", perFrame((r) => bytesOf(r) / 1024)]);
  rows.push(["KiB a second", aSecond((r) => bytesOf(r) / 1024)]);
  for (const app of workload.apps) rows.push([`CPU of ${app}, % of a core`, ofACore((r) => r.apps[app])]);
  rows.push(["CPU of the backend, % of a core", ofACore((r) => r.backendMs)]);
  rows.push(["CPU of the tab's page, % of a core", ofACore((r) => r.tab.page)]);
  rows.push(["CPU of the tab, all of Chromium, % of a core", ofACore((r) => r.tab.all)]);
  rows.push(["CPU of the host, % of a core", ofACore((r) => r.host.cpuMs)]);
  rows.push(["Host, ms a frame", perFrame((r) => r.host.cpuMs)]);
  for (const [name, label] of Object.entries(STAGES)) {
    rows.push([`of which ${label}, ms a frame`, perFrame((r) => r.host.stages[name].ms)]);
  }
  rows.push(["of which the rest, ms a frame", perFrame((r) => r.host.restMs)]);
  rows.push(["Held back by the cap, ms a second", aSecond((r) => r.throttledMs), "difference"]);
  return rows;
}

/** The runs that count, side by side. A pair with a dropped run in it is left out whole. */
function pairUp(runs) {
  const pairs = new Map();
  for (const run of runs) pairs.set(run.pair, { ...pairs.get(run.pair), [run.side]: run });
  return [...pairs.values()].filter(({ a, b }) => a && b && !a.dropped && !b.dropped);
}

/**
 * The difference between the builds, and how far it moves when the same pairs are drawn again and again with some left
 * out and some counted twice (a paired bootstrap): the middle 95 of 100 draws. The draws come from a fixed seed.
 */
function differ(pairs, read, as = "percent") {
  const [a, b] = ["a", "b"].map((side) => read(pairs.map((p) => p[side])));
  const between = (from, to) => (as === "percent" ? (to / from - 1) * 100 : to - from);
  const next = rng(201);
  const draws = Array.from({ length: RESAMPLES }, () => {
    const drawn = pairs.map(() => pairs[int(next, 0, pairs.length - 1)]);
    return between(read(drawn.map((p) => p.a)), read(drawn.map((p) => p.b)));
  }).sort((x, y) => x - y);
  return { a, b, by: between(a, b), low: percentile(draws, 0.025), high: percentile(draws, 0.975) };
}

function line([label, read, as], pairs) {
  const { a, b, by, low, high } = differ(pairs, read, as);
  if (Math.max(Math.abs(a), Math.abs(b)) < 0.005) return null;
  const signed = (v) => (Number.isFinite(v) ? `${v > 0 ? "+" : ""}${v.toFixed(1)}` : "?");
  const digits = Math.max(a, b) < 10 ? 2 : 1;
  const unit = as === "difference" ? "" : "%";
  return [label, a.toFixed(digits), b.toFixed(digits), `${signed(by)}${unit}`, `${signed(low)} to ${signed(high)}`];
}

export function pairsTable({ about, runs, workloads, caps }) {
  const names = about.builds.map((b) => b.name);
  const [before, after] = names[0] === names[1] ? [`${names[0]}, one`, `${names[0]}, two`] : names;
  const { cpu, cpus } = about.machine;
  const parts = [
    `**${before} (${about.builds[0].commit}) against ${after} (${about.builds[1].commit})**, on ${cpu}, ${cpus} CPUs. ` +
      `The browser: ${BROWSERS[about.browser].title}. The clip: ${about.clip}.`,
  ];
  for (const workload of workloads) {
    for (const cap of caps) {
      const own = runs.filter(isOf(workload, cap));
      const pairs = pairUp(own);
      if (pairs.length === 0) continue;
      const loads = pairs.flatMap(({ a, b }) => [a.load.start, b.load.start]);
      const head = ["Reading", before, after, "Difference", "95 of 100 draws"];
      parts.push(
        `### ${workload.what}, ${capName(cap)}\n\n${pairs.length} pairs, ${own.filter((r) => r.dropped).length} runs dropped, load at the ` +
          `start ${Math.min(...loads)} to ${Math.max(...loads)}.\n\n` +
          table(
            head,
            readings(workload).flatMap((row) => [line(row, pairs)].filter(Boolean)),
          ),
      );
    }
  }
  return parts.join("\n\n");
}

/** Takes the pairs a cell still lacks: both desktops are up, one of them works while the other stands still. */
export async function takePairs({ places, browser, workload, cpus, set, memoryCap, trying }) {
  const folder = path.join(set, `${workload.name}-${cpus}cpu`);
  const [warmups, wanted, aStart] = trying ? [1, 1, 1] : [WARMUPS, PAIRS, PAIRS_A_START];
  const all = () => savedRuns(set).filter(isOf(workload, cpus));
  const kept = () => pairUp(all()).length;
  const started = countStarts(`${workload.name}, ${cpus} CPU`);
  for (let start = Math.max(0, ...all().map((r) => r.start)) + 1; kept() < wanted; start++) {
    const desks = places.map((place, i) => {
      return new Desk({ place, browser, workload, cpus, folder, about: { side: "ab"[i], start } });
    });
    if (start % 2 === 0) desks.reverse();
    const label = `${workload.name}, ${cpus} CPU, start ${start}`;
    const before = kept();
    const upTo = Math.min(wanted, before + aStart);
    try {
      for (const desk of desks) await desk.start({ memoryCap });
      for (let i = 1; i <= warmups; i++) {
        for (const desk of desks)
          say(`${label}, warmup ${i} ${desk.about.side}: ${describeRun(await desk.turn({ anyLoad: trying }))}`);
      }
      do {
        const pair = new Date().toISOString();
        for (const desk of desks) {
          desk.about.pair = pair;
          say(`${label}, ${desk.about.side}: ${describeRun(await desk.turn({ anyLoad: trying, keep: true }))}`);
        }
        say(`${label}: ${kept()} of ${wanted} pairs`);
      } while (kept() < upTo && !desks.some((desk) => desk.full));
    } finally {
      for (const desk of desks) await desk.close();
    }
    started(kept() - before);
  }
}
