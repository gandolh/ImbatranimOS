import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { judge, processesIn, STATES } from "./memory.mjs";

const NODE = "node --max-semi-space-size=2 apps/backend/dist/main";
const HOST = "/usr/local/bin/imbatranim-wayland-host --control /run/user/1000/imbatranim-wayland/control.sock";
const BUS = "dbus-daemon --session --address=unix:path=/run/user/1000/imbatranim-bus/a1 --nofork --nopidfile";

/** A process as the script reads it: its command, then the kernel's `smaps_rollup`, all of whose lines are here. */
const recorded = (pid, command, { rss, pss, anon, file, swap = 0 }) => `@@ ${pid} ${command} 
158fd80000-7ffe344d9000 ---p 00000000 00:00 0                            [rollup]
Rss:              ${rss} kB
Pss:               ${pss} kB
Pss_Dirty:         ${anon} kB
Pss_Anon:          ${anon} kB
Pss_File:          ${file} kB
Pss_Shmem:             0 kB
Shared_Clean:      50280 kB
Shared_Dirty:          0 kB
Private_Clean:     14376 kB
Private_Dirty:     ${anon} kB
Referenced:       ${rss} kB
Anonymous:         ${anon} kB
KSM:                   0 kB
LazyFree:              0 kB
AnonHugePages:         0 kB
ShmemPmdMapped:        0 kB
FilePmdMapped:         0 kB
Shared_Hugetlb:        0 kB
Private_Hugetlb:       0 kB
Swap:              99999 kB
SwapPss:               ${swap} kB
Locked:                0 kB
`;

const tini = recorded(1, `/sbin/tini -- /entrypoint.sh ${NODE}`, { rss: 564, pss: 78, anon: 32, file: 46 });
const backend = recorded(7, NODE, { rss: 105384, pss: 64404, anon: 46592, file: 17812 });
const host = recorded(220, HOST, { rss: 4408, pss: 3610, anon: 660, file: 2950 });
const bus = recorded(221, BUS, { rss: 1228, pss: 737, anon: 124, file: 613 });
const shell = recorded(229, "/bin/bash", { rss: 2508, pss: 1998, anon: 664, file: 1334 });

const used = STATES.find((s) => s.name === "used");

describe("a reading", () => {
  it("tells the OS's processes from the others, tini too, whose command names the backend's", () => {
    const roles = processesIn(tini + host + bus + shell + backend).map((p) => [p.pid, p.role]);
    assert.deepEqual(roles, [
      [1, null],
      [220, "Wayland host"],
      [221, "session bus"],
      [229, null],
      [7, "backend"],
    ]);
  });

  it("gives each size in MiB, the swapped part from SwapPss", () => {
    const [found] = processesIn(recorded(7, NODE, { rss: 105384, pss: 64512, anon: 46592, file: 17920, swap: 1536 }));
    assert.deepEqual(found, { pid: 7, role: "backend", command: NODE, anon: 45.5, swap: 1.5, pss: 63 });
  });

  it("leaves out a process that ended while it was read, and stops when that is the backend", () => {
    assert.deepEqual(processesIn("@@ 300 tar -cz . \n"), []);
    assert.throws(() => processesIn(`${host}@@ 7 ${NODE} \n`), /memory of the backend \(process 7\) can't be read/);
  });
});

describe("the limit", () => {
  // 46592 + 660 + 124 = 47376 kB, which is 46.265625 MiB. The shell and tini are not in it.
  const all = processesIn(tini + backend + host + bus + shell);

  it("holds the sum of the core alone, and is passed only above it", () => {
    assert.deepEqual(judge({ ...used, limit: 46.265625 }, all), { core: 46.265625, limit: 46.265625, over: false });
    assert.equal(judge({ ...used, limit: 46.26 }, all).over, true);
  });

  it("counts what was swapped out, so a full swap can't hide the core's size", () => {
    const swapped = processesIn(
      recorded(7, NODE, { rss: 9000, pss: 9000, anon: 1024, file: 7976, swap: 204800 }) + host + bus,
    );
    assert.equal(judge(used, swapped).over, true);
  });

  it("can't be met by a part of the OS that isn't running", () => {
    assert.throws(() => judge(used, processesIn(backend + shell)), /no Wayland host and no session bus is running/);
    assert.throws(() => judge(STATES[0], processesIn(tini)), /no backend is running/);
  });
});
