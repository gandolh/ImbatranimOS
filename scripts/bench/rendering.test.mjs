import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { findHomes } from "./rendering/cgroup.mjs";
import { pairsTable } from "./rendering/compare.mjs";
import { fill, hostTimes, keyDelays, spentMs, STAGES, tables } from "./rendering/results.mjs";

const totals = (cpuNs, own) => ({
  cpu_ns: cpuNs,
  stages: Object.fromEntries(Object.keys(STAGES).map((name) => [name, { ns: 0, calls: 0, ...own[name] }])),
});

describe("a run's readings", () => {
  it("gives the rest of the host's CPU once every stage is taken off", () => {
    const before = totals(100e6, { vp8: { ns: 10e6, calls: 1 } });
    const after = totals(400e6, { vp8: { ns: 130e6, calls: 21 }, convert: { ns: 60e6, calls: 20 } });
    const host = hostTimes(before, after);
    assert.equal(host.cpuMs, 300);
    assert.deepEqual(host.stages.vp8, { ms: 120, calls: 20 });
    assert.equal(host.restMs, 120);
  });

  it("adds up a role's processes, one of them started inside the window", () => {
    const before = [{ role: "firefox", pid: 5, ticks: 10, threads: { 5: 100e6 } }];
    const after = [
      { role: "firefox", pid: 5, ticks: 14, threads: { 5: 130e6, 6: 5e6 } },
      { role: "firefox", pid: 9, ticks: 1, threads: { 9: 7e6 } },
      { role: "host", pid: 3, ticks: 50, threads: { 3: 500e6 } },
    ];
    assert.equal(spentMs(before, after, "firefox"), 42);
  });

  it("takes the process's own total when a thread ended, since its nanoseconds are gone", () => {
    const before = [{ role: "firefox", pid: 5, ticks: 10, threads: { 5: 60e6, 6: 40e6 } }];
    const after = [{ role: "firefox", pid: 5, ticks: 25, threads: { 5: 90e6 } }];
    assert.equal(spentMs(before, after, "firefox"), 150);
  });

  it("finds the frame that shows a key, not the first one after it", () => {
    // A terminal of 100 letters, 8 pixels each: "$ ", one letter and the cursor end at 32.
    const frame = (at, right) => ({ at, right, width: 800 });
    const frames = [frame(90, 24), frame(112, 32), frame(260, 32), frame(410, 48), frame(470, 48)];
    assert.deepEqual(keyDelays([100, 250, 400, 550], frames), { delays: [12, 160, 10], late: 1, missed: 1 });
  });
});

describe("the page's tables", () => {
  const typing = { name: "typing", what: "Typing", app: "foot", apps: ["foot"], types: true };
  const run = (hostMs, extra) => ({
    workload: "typing",
    cpus: 1,
    ms: 1000,
    load: { start: 0.5 },
    host: { ...hostTimes(totals(0, {}), totals(hostMs * 1e6, { lossless: { ns: 5e6, calls: 4 } })), procMs: hostMs },
    apps: { foot: 10 },
    backendMs: 20,
    tab: { page: 30, all: 40 },
    frames: { foot: { count: 4, bytes: 4096 } },
    keys: [5, 7],
    late: 0,
    missed: 0,
    elsewhereCores: 0,
    throttledMs: 0,
    anonMiB: 100,
    caps: { memoryMax: "1073741824" },
    ...extra,
  });

  it("leaves a cell without runs unmeasured, and a dropped run out", () => {
    const text = tables(
      [typing],
      [1, 2],
      [run(10), run(20), run(20), run(900, { dropped: "it began at a load of 3" })],
    );
    assert.match(text, /\| Typing \| 1 \| foot 1\.0 .* \| 2\.0 \(1\.0 to 2\.0\) \| 2\.0 /);
    assert.match(text, /\| Lossless WebP \| 0\.50 \(25%\) \|/);
    assert.match(text, /\| Typing \| 1 \| 3 \(1\) \|/);
    assert.match(text, /\| Typing \| 2 \| not measured yet \|/);
  });

  it("replaces what is between the marks and nothing else", () => {
    const page = `a\n${fill("<!-- tables: node scripts/bench/rendering.mjs --fill -->\n<!-- end of the tables -->\nz", "old")}`;
    const again = fill(page, "new");
    assert.ok(
      again.startsWith("a\n") && again.endsWith("\nz") && again.includes("\n\nnew\n\n") && !again.includes("old"),
    );
    assert.throws(() => fill("no marks", "new"), /lost the marks/);
  });
});

describe("two builds that take turns", () => {
  const workload = { name: "typing", what: "Typing", apps: ["foot"], types: true };
  const machine = { cpu: "a processor", cpus: 2 };
  const about = {
    machine,
    browser: "chrome",
    builds: ["before", "after"].map((name) => ({ name, commit: `${name}1` })),
  };
  const run = (side, pair, key, extra) => ({
    workload: "typing",
    cpus: 0.5,
    side,
    pair,
    ms: 1000,
    load: { start: 1 },
    keys: [key, key, key, key * 3],
    late: 0,
    frames: { foot: { count: 4, bytes: 4096 } },
    apps: { foot: 10 },
    backendMs: 20,
    tab: { page: 30, all: 40 },
    host: { ...hostTimes(totals(0, {}), totals(8e6, {})), procMs: 8 },
    throttledMs: 0,
    ...extra,
  });
  const rowOf = (runs, label) =>
    pairsTable({ about, runs, workloads: [workload], caps: [0.5] })
      .split("\n")
      .find((line) => line.startsWith(`| ${label}`));

  it("gives the change and no spread when every pair says the same", () => {
    const runs = [1, 2, 3].flatMap((pair) => [run("a", pair, 10), run("b", pair, 12)]);
    assert.equal(
      rowOf(runs, "Key to frame, median"),
      "| Key to frame, median, ms | 10.0 | 12.0 | +20.0% | +20.0 to +20.0 |",
    );
    assert.equal(rowOf(runs, "Key to frame, p95"), "| Key to frame, p95, ms | 30.0 | 36.0 | +20.0% | +20.0 to +20.0 |");
    assert.equal(rowOf(runs, "Host, ms a frame"), "| Host, ms a frame | 2.00 | 2.00 | 0.0% | 0.0 to 0.0 |");
  });

  it("lets the spread reach over zero when the pairs disagree", () => {
    const pairs = [8, 12, 9, 11, 10, 10].map((key, i) => [run("a", i, 10), run("b", i, key)]);
    const [low, high] = rowOf(pairs.flat(), "Key to frame, median")
      .match(/\| (\S+) to (\S+) \|$/)
      .slice(1)
      .map(Number);
    assert.ok(low < 0 && high > 0, `${low} to ${high}`);
  });

  it("leaves out both runs of a pair when one of them was dropped", () => {
    const runs = [run("a", 1, 10), run("b", 1, 12), run("a", 2, 10), run("b", 2, 90, { dropped: "a load of 4" })];
    assert.match(rowOf(runs, "Key to frame, median"), /\| 12\.0 \|/);
  });
});

describe("where the capped group goes", () => {
  const split = ["cpu", "cpuacct", "memory"]
    .map((c) => `cgroup /sys/fs/cgroup/${c} cgroup rw,relatime,${c} 0 0`)
    .join("\n");
  const joint =
    "cgroup /sys/fs/cgroup/systemd cgroup rw,name=systemd 0 0\ncgroup /sys/fs/cgroup/cpu,cpuacct cgroup rw,cpu,cpuacct 0 0\n" +
    "cgroup /sys/fs/cgroup/memory cgroup rw,memory 0 0\ncgroup2 /sys/fs/cgroup/unified cgroup2 rw 0 0";
  const v2 = "proc /proc proc rw 0 0\ncgroup2 /sys/fs/cgroup cgroup2 rw 0 0\n";

  it("finds version 1's trees, each on its own or two in one", () => {
    const own = "4:memory:/user/me\n1:cpu:/\n0::/";
    assert.deepEqual(findHomes({ mounts: split, own, isRoot: true }), {
      cpu: { version: 1, dir: "/sys/fs/cgroup/cpu" },
      usage: { version: 1, dir: "/sys/fs/cgroup/cpuacct" },
      memory: { version: 1, dir: "/sys/fs/cgroup/memory" },
    });
    const homes = findHomes({ mounts: joint, own: "5:cpu,cpuacct:/mine\n2:memory:/mine", isRoot: false });
    assert.equal(homes.cpu.dir, "/sys/fs/cgroup/cpu,cpuacct/mine");
    assert.equal(homes.usage.dir, "/sys/fs/cgroup/cpu,cpuacct/mine");
  });

  it("puts root at the top of version 2's tree and anyone else in the group they were given", () => {
    const own = "0::/user.slice/run-1.scope\n";
    assert.equal(findHomes({ mounts: v2, own, isRoot: true }).memory.dir, "/sys/fs/cgroup");
    assert.deepEqual(findHomes({ mounts: v2, own, isRoot: false }).cpu, {
      version: 2,
      dir: "/sys/fs/cgroup/user.slice/run-1.scope",
    });
  });
});
