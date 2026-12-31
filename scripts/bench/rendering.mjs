import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";
import { benchDir } from "./lib.mjs";
import { BROWSERS, findBrowser } from "./rendering/apps.mjs";
import { PAIRS, pairsTable, takePairs } from "./rendering/compare.mjs";
import { Container } from "./rendering/container.mjs";
import { Native } from "./rendering/native.mjs";
import {
  aboutBuild,
  buildFolder,
  CLIPS,
  inputSums,
  keepBuild,
  makeInputs,
  missingInputs,
  root,
} from "./rendering/prepare.mjs";
import { fill, tables } from "./rendering/results.mjs";
import { BETWEEN_SECONDS, countStarts, describeRun, Desk, isOf, MAX_LOAD, savedRuns, say } from "./rendering/runs.mjs";
import { lock, machine } from "./run.mjs";
import * as browserClip from "./workloads/browser-clip.mjs";
import * as browserScroll from "./workloads/browser-scroll.mjs";
import * as footScroll from "./workloads/foot-scroll.mjs";
import * as footTypingBesideClip from "./workloads/foot-typing-beside-clip.mjs";
import * as footTyping from "./workloads/foot-typing.mjs";

const WORKLOADS = [footTyping, footScroll, browserScroll, browserClip, footTypingBesideClip];
const CAPS = [0.5, 1, 2];
const WARMUPS = 2;
const RUNS = 10;
const START_SECONDS = { foot: 8, browser: 20 };
const PAGE = path.join(root, "corpus/wiki/research-rendering-measured.md");
const RESULTS = path.join(benchDir(), "results");

const USAGE = `usage: rendering.mjs [--native] [build]            the matrix: every workload under every cap
       rendering.mjs [--native] --prepare [build]  build this checkout and make the inputs
       rendering.mjs --native --compare <a> <b>    two builds, taking turns
       rendering.mjs --fill                        the matrix's tables into the wiki page
       rendering.mjs [--native] --restore          clear what a killed run left
  --workloads ${WORKLOADS.map((w) => w.name).join(",")}
  --caps ${CAPS.join(",")}   --browser ${Object.keys(BROWSERS).join("|")}   --clip ${Object.keys(CLIPS).join("|")}
  --try   --no-memory-cap   --raw (with --prepare)
`;

/**
 * One benchmark at a time, and whatever it borrowed goes back: at the end, after an error and on Ctrl+C. `work` gets a
 * function that hands over what has to be closed.
 */
async function guarded(work) {
  const unlock = lock(benchDir());
  const open = [];
  const close = () => {
    for (const place of open.splice(0)) {
      try {
        place.close();
      } catch (err) {
        say(`not all of it could be cleared (${err.message}); --restore tries again`);
      }
    }
    unlock();
  };
  const stop = (signal) => {
    say(`${signal}: clearing up; start again to go on from here`);
    close();
    process.exit(130);
  };
  process.once("SIGINT", stop);
  process.once("SIGTERM", stop);
  try {
    await work((place) => {
      open.push(place);
      return place;
    });
  } finally {
    close();
  }
}

/** A set never spans two builds, two browsers or two processors: what it was measured with names its folder. */
function setFolder(name, about, trying) {
  const id = createHash("sha256").update(JSON.stringify(about)).digest("hex").slice(0, 12);
  const set = path.join(RESULTS, trying ? `${name}-tries` : name, id);
  if (trying) rmSync(set, { recursive: true, force: true });
  mkdirSync(set, { recursive: true });
  writeFileSync(path.join(set, "about.json"), JSON.stringify(about, null, 1));
  return set;
}

async function conditions({ builds, browser, clip, native, memoryCap }) {
  const { cpu, cpus, memoryGiB, node } = machine();
  return {
    machine: { cpu, cpus, memoryGiB, node, native },
    browser: browser.kind,
    builds: builds.map(({ name, commit, sums }) => ({ name, commit, sums })),
    clip,
    inputs: await inputSums(clip),
    memoryCap,
  };
}

function needInputs(clip) {
  const missing = missingInputs(clip);
  if (missing.length > 0) throw new Error(`run --prepare first; missing: ${missing.join(", ")}`);
}

function minutes(todo, warmups, runs) {
  const seconds = todo.map(({ workload, have }) => {
    const settle = workload.before ? 4 : 0;
    const starts = workload.apps.reduce((total, app) => total + START_SECONDS[app], 0);
    return starts + (warmups + runs - have) * (workload.seconds + settle + BETWEEN_SECONDS + 0.5);
  });
  return Math.ceil(seconds.reduce((a, b) => a + b, 0) / 60);
}

async function matrix({ name, native, wanted, clip, workloads, caps, trying, memoryCap }) {
  needInputs(clip);
  const about = aboutBuild(name);
  const [warmups, runs] = trying ? [1, 1] : [WARMUPS, RUNS];
  await guarded(async (closing) => {
    const place = closing(new (native ? Native : Container)({ build: buildFolder(name), clip }));
    await place.open();
    const browser = findBrowser(place, wanted);
    if (memoryCap && !place.capMemory()) {
      throw new Error(
        "the container's memory limit can't be set: its cgroup files are read-only. See README.md, or pass --no-memory-cap",
      );
    }
    const set = setFolder("rendering", await conditions({ builds: [about], browser, clip, native, memoryCap }), trying);
    const kept = (cell) => savedRuns(set).filter((r) => isOf(cell.workload, cell.cpus)(r) && !r.dropped).length;
    const todo = workloads
      .flatMap((workload) => caps.map((cpus) => ({ workload, cpus })))
      .map((cell) => ({ ...cell, have: kept(cell) }))
      .filter(({ have }) => have < runs);
    say(`${BROWSERS[browser.kind].title}; ${todo.length} cells to do, about ${minutes(todo, warmups, runs)} minutes`);
    if (!trying) say(`on a quiet machine; every wait for a load under ${MAX_LOAD} comes on top`);
    for (const { workload, cpus, have } of todo) {
      const folder = path.join(set, `${workload.name}-${cpus}cpu`);
      const label = `${workload.name}, ${cpus} CPU`;
      const started = countStarts(label);
      for (let done = have; done < runs;) {
        const before = done;
        const desk = new Desk({ place, browser, workload, cpus, folder });
        try {
          await desk.start({ memoryCap });
          for (let i = 1; i <= warmups; i++)
            say(`${label}, warmup ${i}: ${describeRun(await desk.turn({ anyLoad: trying }))}`);
          do {
            const run = await desk.turn({ anyLoad: trying, keep: true });
            if (!run.dropped) done += 1;
            say(`${label}, run ${done} of ${runs}: ${describeRun(run)}`);
          } while (done < runs && !desk.full);
        } finally {
          await desk.close();
        }
        started(done - before);
      }
    }
    say(`done: ${set}`);
  });
}

async function compare({ names, wanted, clip, workloads, caps, trying, memoryCap }) {
  needInputs(clip);
  const builds = names.map(aboutBuild);
  await guarded(async (closing) => {
    const places = names.map((name, i) => closing(new Native({ build: buildFolder(name), clip, side: "ab"[i] })));
    for (const place of places) await place.open();
    const browser = findBrowser(places[0], wanted);
    const about = await conditions({ builds, browser, clip, native: true, memoryCap });
    const set = setFolder("rendering-compare", about, trying);
    say(`${names[0]} against ${names[1]}, ${BROWSERS[browser.kind].title}, ${PAIRS} pairs a cell`);
    for (const workload of workloads) {
      for (const cpus of caps) await takePairs({ places, browser, workload, cpus, set, memoryCap, trying });
    }
    process.stdout.write(`${pairsTable({ about, runs: savedRuns(set), workloads, caps })}\n`);
    say(`done: ${set}`);
  });
}

function newestSet() {
  const all = path.join(RESULTS, "rendering");
  const sets = existsSync(all) ? readdirSync(all).map((name) => path.join(all, name)) : [];
  const ofThePage = sets.filter(
    (set) => JSON.parse(readFileSync(path.join(set, "about.json"), "utf8")).clip === "clip",
  );
  return ofThePage.sort((a, b) => statSync(a).mtimeMs - statSync(b).mtimeMs).at(-1) ?? null;
}

function fillPage() {
  const set = newestSet();
  const runs = set ? savedRuns(set) : [];
  const about = set ? JSON.parse(readFileSync(path.join(set, "about.json"), "utf8")) : null;
  writeFileSync(PAGE, fill(readFileSync(PAGE, "utf8"), tables(WORKLOADS, CAPS, runs, about)));
  say(`${runs.filter((r) => !r.dropped).length} of ${WORKLOADS.length * CAPS.length * RUNS} runs in the tables`);
  if (about) process.stdout.write(`${JSON.stringify(about, null, 1)}\n`);
}

const OPTIONS = {
  native: { type: "boolean", default: false },
  prepare: { type: "boolean" },
  compare: { type: "boolean" },
  fill: { type: "boolean" },
  restore: { type: "boolean" },
  raw: { type: "boolean", default: false },
  try: { type: "boolean", default: false },
  "no-memory-cap": { type: "boolean", default: false },
  browser: { type: "string" },
  clip: { type: "string", default: "clip" },
  workloads: { type: "string", default: WORKLOADS.map((w) => w.name).join(",") },
  caps: { type: "string", default: CAPS.join(",") },
};

function readArguments(args) {
  const { values, positionals } = parseArgs({ args, options: OPTIONS, allowPositionals: true });
  const chosen = (text, all, nameOf) =>
    text.split(",").map((name) => {
      const found = all.find((one) => nameOf(one) === name);
      if (found === undefined) throw new Error(`there is no ${name}; there is ${all.map(nameOf).join(", ")}`);
      return found;
    });
  if (values.browser && !(values.browser in BROWSERS)) throw new Error(`there is no browser called ${values.browser}`);
  if (!(values.clip in CLIPS))
    throw new Error(`there is no clip called ${values.clip}; there is ${Object.keys(CLIPS).join(", ")}`);
  if (positionals.length !== (values.compare ? 2 : positionals.length && 1))
    throw new Error("too many or too few builds");
  if (values.compare && !values.native) throw new Error("two builds are compared natively only: add --native");
  return {
    ...values,
    names: positionals,
    // One build from each way: a host built in Alpine doesn't run on another Linux, nor the other way round.
    name: positionals[0] ?? (values.native ? "here" : "container"),
    wanted: values.browser,
    workloads: chosen(values.workloads, WORKLOADS, (w) => w.name),
    caps: chosen(values.caps, CAPS, String),
    trying: values.try,
    memoryCap: !values["no-memory-cap"],
  };
}

async function main(args) {
  if (args.prepare) {
    const { commit, sums } = await keepBuild(say, args.name, args);
    process.stdout.write(`${sums.host}  the host of ${args.name} (${commit})\n`);
    for (const [name, sum] of Object.entries(await makeInputs(say, args))) process.stdout.write(`${sum}  ${name}\n`);
  } else if (args.fill) fillPage();
  else if (args.restore && args.native) Native.restore();
  else if (args.restore) new Container().restore();
  else if (args.compare) await compare(args);
  else await matrix(args);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  let args = null;
  try {
    args = readArguments(process.argv.slice(2));
  } catch (err) {
    process.stderr.write(`${err.message}\n${USAGE}`);
    process.exit(2);
  }
  await main(args).catch((err) => {
    say(err.message);
    process.exitCode = 1;
  });
}
