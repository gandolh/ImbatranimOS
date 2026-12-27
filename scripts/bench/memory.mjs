import { execFileSync } from "node:child_process";
import { randomBytes } from "node:crypto";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import os from "node:os";
import path from "node:path";
import { setTimeout as sleep } from "node:timers/promises";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";
import { benchDir, rng } from "./lib.mjs";
import { lock } from "./run.mjs";

const NAME = process.env.BENCH_CONTAINER ?? "bench-memory";
const PORT = process.env.BENCH_PORT ?? "8215";
const ADDRESS = `http://localhost:${PORT}`;
const CAP = "2g";
const SUITE = "accessories";
const TRY_SETTLE_SECONDS = 10;
const FILES = { folders: 56, inEach: 100, large: 4, largeMiB: 32 };

export const STATES = [
  { name: "rest", what: "nobody signed in", limit: 50, settle: 300, needs: ["backend"] },
  {
    name: "used",
    what: "one desktop, every built-in app opened once",
    limit: 58,
    settle: 300,
    needs: ["backend", "Wayland host", "session bus"],
  },
  {
    name: "heavy",
    what: "after a backup, an archive, a Marketplace build and a package search",
    limit: 97,
    settle: 600,
    needs: ["backend", "Wayland host", "session bus"],
  },
];

/** The OS's own processes. The sound server has none: it is a part of the Wayland host. */
const CORE = {
  backend: /^(\S*\/)?node .*\bapps\/backend\/dist\/main(\.js)?( |$)/,
  "Wayland host": /^(\S*\/)?imbatranim-wayland-host( |$)/,
  "session bus": /^(\S*\/)?dbus-daemon( |$)/,
};

const READ = `for d in /proc/[0-9]*; do
  [ "$d" = "/proc/$$" ] && continue
  line=$(tr '\\0\\n' '  ' 2>/dev/null < "$d/cmdline")
  [ -n "$line" ] || continue
  printf '@@ %s %s\\n' "\${d#/proc/}" "$line"
  cat "$d/smaps_rollup" 2>/dev/null
done
true`;

const say = (line) => process.stderr.write(`${new Date().toTimeString().slice(0, 8)} ${line}\n`);

/** One entry for each process in what `READ` printed, sizes in MiB. `role` is null for a process that is not the OS's. */
export function processesIn(text) {
  const found = [];
  for (const block of text.split(/^@@ /m).slice(1)) {
    const [, pid, command] = /^(\d+) (.*)$/m.exec(block);
    const role = Object.keys(CORE).find((name) => CORE[name].test(command)) ?? null;
    const mib = (field) => {
      const kb = new RegExp(`^${field}:\\s+(\\d+) kB$`, "m").exec(block)?.[1];
      return kb === undefined ? null : Number(kb) / 1024;
    };
    const sizes = { anon: mib("Pss_Anon"), swap: mib("SwapPss"), pss: mib("Pss") };
    if (Object.values(sizes).includes(null)) {
      if (role) throw new Error(`the memory of the ${role} (process ${pid}) can't be read`);
      continue;
    }
    found.push({ pid: Number(pid), role, command: command.trim(), ...sizes });
  }
  return found;
}

/** The core's anonymous memory against its limit. A part that isn't running would pass every limit, so it throws. */
export function judge({ name, limit, needs }, processes) {
  const missing = needs.filter((role) => !processes.some((p) => p.role === role));
  if (missing.length > 0) throw new Error(`${name}: no ${missing.join(" and no ")} is running`);
  const core = processes.filter((p) => p.role).reduce((sum, p) => sum + p.anon + p.swap, 0);
  return { core, limit, over: core > limit };
}

function docker(args, input) {
  return execFileSync("docker", args, { encoding: "utf8", input, stdio: [input ? "pipe" : "ignore", "pipe", "pipe"] });
}

let ours = false;

/** Create and start apart: when the name is taken, nothing of ours is there to remove. */
function startContainer(image) {
  docker(["create", "--name", NAME, "--memory", CAP, "--memory-swap", CAP, "-p", `127.0.0.1:${PORT}:8080`, image]);
  ours = true;
  docker(["start", NAME]);
}

function removeContainer() {
  if (!ours) return;
  try {
    docker(["rm", "-f", "-v", NAME]);
  } catch (err) {
    say(`${NAME} was not removed: ${err.message}`);
  }
}

async function until(what, seconds, ask) {
  const end = performance.now() + seconds * 1000;
  while (performance.now() < end) {
    const answer = await ask();
    if (answer) return answer;
    await sleep(1000);
  }
  throw new Error(`${what} took over ${seconds} s`);
}

/** The owner of the fresh home, with the session cookie of the sign-in. */
class Owner {
  cookie = "";

  async ask(method, route, body) {
    const answer = await fetch(`${ADDRESS}/api/${route}`, {
      method,
      headers: { cookie: this.cookie, "content-type": "application/json" },
      body: body && JSON.stringify(body),
    });
    if (!answer.ok) throw new Error(`${method} ${route} answered ${answer.status}: ${await answer.text()}`);
    return answer;
  }

  async json(method, route, body) {
    return (await this.ask(method, route, body)).json();
  }

  async signIn() {
    const username = process.env.BENCH_USERNAME ?? "bench";
    const password = process.env.BENCH_PASSWORD ?? randomBytes(18).toString("base64url");
    await this.ask("POST", "identity/local/setup", { username, password });
    const answer = await this.ask("POST", "identity/local/sign-in", { password });
    [this.cookie] = answer.headers.getSetCookie()[0].split(";");
  }
}

async function openDesktop(owner) {
  const { chromium } = createRequire(new URL("../../apps/core/package.json", import.meta.url))("@playwright/test");
  const browser = await chromium.launch();
  try {
    const context = await browser.newContext({ viewport: { width: 1920, height: 1080 } });
    const [name, value] = owner.cookie.split("=");
    await context.addCookies([{ name, value, url: ADDRESS }]);
    const page = await context.newPage();
    await page.goto(ADDRESS);
    await page.getByTestId("taskbar").waitFor();
    return { browser, page };
  } catch (err) {
    await browser.close();
    throw err;
  }
}

/** Opens every app that Start lists, which on a fresh home are the built-in ones, and leaves the windows open. */
async function openEveryApp(page) {
  const listed = page.getByRole("menu", { name: "Start menu" }).locator("section").getByRole("menuitem");
  const windows = page.locator("[data-window-id]");
  const openStart = async () => {
    await page.getByRole("button", { name: "Start", exact: true }).click();
    await listed.first().waitFor();
  };
  await openStart();
  const names = (await listed.allInnerTexts()).map((text) => text.trim().split("\n", 1)[0]);
  await page.keyboard.press("Escape");
  for (const [i, name] of names.entries()) {
    await openStart();
    await listed.nth(i).click();
    await until(`opening ${name}`, 30, async () => (await windows.count()) > i);
    await until(`loading ${name}`, 30, async () => (await windows.getByText("Loading…").count()) === 0);
  }
  return names;
}

/** Runs in the container: 5,600 small text files and 4 large ones, the same bytes each time. */
const MAKE_FILES = `import { mkdirSync, writeFileSync } from "node:fs";
${rng.toString()}
const next = rng(215);
const words = Array.from({ length: 4000 }, () => Math.floor(next() * 36 ** 6).toString(36));
let text = "";
while (text.length < 2 ** 21) text += words[Math.floor(next() * words.length)] + (next() < 0.1 ? "\\n" : " ");
const slice = (length) => text.substr(Math.floor(next() * (2 ** 21 - length)), length);
for (let f = 0; f < ${FILES.folders}; f++) {
  const folder = process.env.HOME + "/bench-files/" + f;
  mkdirSync(folder, { recursive: true });
  for (let i = 0; i < ${FILES.inEach}; i++) writeFileSync(folder + "/" + i + ".txt", slice(2000 + Math.floor(next() * 18000)));
}
for (let i = 0; i < ${FILES.large}; i++) {
  const parts = Array.from({ length: ${FILES.largeMiB} }, () => slice(2 ** 20));
  writeFileSync(process.env.HOME + "/bench-files/large-" + i + ".txt", parts.join(""));
}`;

const HEAVY = {
  async backup(owner) {
    let bytes = 0;
    for await (const chunk of (await owner.ask("GET", "backup")).body) bytes += chunk.length;
    return `${Math.round(bytes / 1024 ** 2)} MiB`;
  },
  async archive(owner) {
    const zip = "bench-files.zip";
    const packed = { root: "home", paths: ["bench-files"], dest: zip, format: "zip" };
    const { bytes } = await owner.json("POST", "archive/compress", packed);
    const { id } = await owner.json("POST", "archive/extract-job", {
      root: "home",
      path: zip,
      dest: "bench-files-again",
    });
    const { result } = await until("the extraction", 600, async () => {
      const job = await owner.json("GET", `archive/job/${id}`);
      if (job.state === "failed") throw new Error(`the extraction failed: ${job.error}`);
      return job.state === "done" && job;
    });
    return `${result.entries} files, ${Math.round(bytes / 1024 ** 2)} MiB`;
  },
  async "Marketplace build"(owner) {
    await owner.ask("POST", `marketplace/apps/${SUITE}/install`);
    const built = await until("the Marketplace build", 900, async () => {
      const app = (await owner.json("GET", "marketplace")).apps.find((a) => a.descriptorId === SUITE);
      if (app.job?.state === "failed") throw new Error(`the Marketplace build failed: ${app.job.reason}`);
      return !app.job && app.installed;
    });
    return `${SUITE} at ${built.ref.slice(0, 8)}`;
  },
  async "first package search"(owner) {
    const found = await owner.json("GET", "linux-apps/search?q=firefox");
    if (found.length === 0) throw new Error("the package search found nothing");
    return `${found.length} packages`;
  },
};

async function heavyHour(owner) {
  docker(["exec", "-i", NAME, "node", "--input-type=module", "-"], MAKE_FILES);
  const jobs = [];
  for (const [name, work] of Object.entries(HEAVY)) {
    const from = performance.now();
    const what = await work(owner);
    jobs.push({ name, what, seconds: Math.round((performance.now() - from) / 100) / 10 });
    say(`${name}: ${what}, ${jobs.at(-1).seconds} s`);
  }
  return jobs;
}

const machineNow = () => ({
  load: Number(readFileSync("/proc/loadavg", "utf8").split(" ")[0]),
  availableMiB: Math.round(Number(/^MemAvailable:\s+(\d+)/m.exec(readFileSync("/proc/meminfo", "utf8"))[1]) / 1024),
});

function report(state, { core, limit, over }, processes, { load, availableMiB }) {
  const size = (mib) => mib.toFixed(1).padStart(6);
  const line = (what, sizes, end) =>
    process.stdout.write(`${state.name.padEnd(6)}${what.padEnd(14)}${sizes}  ${end}\n`);
  for (const p of processes.toSorted((a, b) => b.anon - a.anon)) {
    line(
      p.role ?? "(not counted)",
      `${size(p.anon)}${size(p.swap)}${size(p.pss)}`,
      `${p.pid} ${p.command.slice(0, 70)}`,
    );
  }
  const verdict = `MiB of ${limit}${over ? ", OVER THE LIMIT" : ""} (load ${load}, ${availableMiB} MiB available)`;
  line("the core", size(core), verdict);
}

async function measure(image, limits, trying) {
  const started = performance.now();
  const result = { image, at: new Date().toISOString(), trying, cpus: os.cpus().length, states: [] };
  const owner = new Owner();
  let desktop;
  const readAfter = async (state) => {
    const settle = trying ? TRY_SETTLE_SECONDS : state.settle;
    say(`${state.name} (${state.what}): reading in ${settle} s`);
    await sleep(settle * 1000);
    const machine = machineNow();
    const processes = processesIn(docker(["exec", NAME, "sh", "-c", READ]));
    const verdict = judge({ ...state, limit: limits[STATES.indexOf(state)] }, processes);
    report(state, verdict, processes, machine);
    result.states.push({ name: state.name, ...verdict, machine, processes });
  };

  process.stdout.write(`${"state".padEnd(6)}${"process".padEnd(14)}  anon  swap   PSS  in MiB\n`);
  try {
    startContainer(image);
    await until("the backend's start", 60, () =>
      fetch(`${ADDRESS}/health`).then(
        (r) => r.ok,
        () => false,
      ),
    );
    await readAfter(STATES[0]);
    await owner.signIn();
    desktop = await openDesktop(owner);
    result.apps = await openEveryApp(desktop.page);
    say(`opened ${result.apps.length} apps: ${result.apps.join(", ")}`);
    await readAfter(STATES[1]);
    result.jobs = await heavyHour(owner);
    await readAfter(STATES[2]);
  } finally {
    await desktop?.browser.close();
  }
  return { ...result, minutes: Math.round((performance.now() - started) / 6000) / 10 };
}

function save(result) {
  const folder = path.join(benchDir(), "results");
  mkdirSync(folder, { recursive: true });
  const file = path.join(folder, `memory-${result.at.replace(/[:.]/g, "-")}.json`);
  writeFileSync(file, JSON.stringify(result, null, 1));
  say(`${result.minutes} minutes, saved as ${file}`);
}

function options() {
  const { values, positionals } = parseArgs({
    allowPositionals: true,
    options: { limits: { type: "string" }, try: { type: "boolean", default: false } },
  });
  const limits = values.limits?.split(",").map(Number) ?? STATES.map((s) => s.limit);
  if (positionals.length !== 1 || limits.length !== STATES.length || !limits.every((n) => n > 0)) {
    throw new Error("one image, and --limits takes three numbers");
  }
  return { image: positionals[0], limits, trying: values.try };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  let asked;
  try {
    asked = options();
  } catch (err) {
    process.stderr.write(
      `${err.message}\nusage: memory.mjs <image> [--limits ${STATES.map((s) => s.limit)}] [--try]\n`,
    );
    process.exit(2);
  }
  mkdirSync(benchDir(), { recursive: true });
  const unlock = lock(benchDir());
  const close = () => {
    removeContainer();
    unlock();
  };
  for (const signal of ["SIGINT", "SIGTERM"]) {
    process.once(signal, () => {
      close();
      process.exit(2);
    });
  }
  try {
    const result = await measure(asked.image, asked.limits, asked.trying);
    save(result);
    if (result.states.some((s) => s.over)) process.exitCode = 1;
  } catch (err) {
    say(err.message);
    process.exitCode = 2;
  } finally {
    close();
  }
}
