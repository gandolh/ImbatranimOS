---
summary: How much memory the OS itself takes, in three states of the production image, with a limit for each (brief 215, 2026-12-27). It takes 41 MiB at rest, 47 with every built-in app open and 62 after heavy work, where it was 77. What holds the memory, the one cut (the Linux package list goes 5 minutes after the last search, with one collection), and the ones left, each with its number.
updated: 2026-12-27
---

# Research: the OS's own memory, measured

[Two GiB are for the apps, not for the OS](decisions-sessions-and-weight.md#two-gib-are-for-the-apps-not-for-the-os).
`scripts/bench/memory.mjs` holds the OS to that. [Its README](../../scripts/bench/README.md) says how to run it.

**What counts.** `Pss_Anon` plus `SwapPss` from `/proc/<pid>/smaps_rollup`, added up over the backend, the Wayland host and
the session buses. That is anonymous memory: the kernel gives program files and file cache back by itself, so they are
left out. The sound server is a part of the Wayland host. Linux apps, Terminal shells, the Marketplace apps' own servers
and Nix don't count. All sizes here are MiB.

## The three states

Two runs before any change, on the production image at commit 20f138c0, and one with the cut, on the image at c65edbfd. Each
had a fresh home, a container with 2 GiB and no swap, and the image's own defaults.

| State | Before, run 1 | Before, run 2 | After | Limit |
|---|---:|---:|---:|---:|
| At rest for 5 minutes, nobody signed in | 39.9 | 39.9 | 40.7 | 50 |
| One desktop, all 17 built-in apps opened, 5 minutes later | 46.2 | 46.6 | 47.4 | 58 |
| 10 minutes after a backup, an archive, a Marketplace build and a first package search | 77.2 | 76.6 | 62.2 | 78 |

**The image at c65edbfd** also holds other briefs of 2026-12-27, so the 0.8 more in the first two states is not from the
cut. It is from before two small changes to the cut: another pin's list got no collection of its own, and the status reads
nothing back. The script runs once more on the final image of that day, as a pass or a fail.

- **The limits** are the reading plus a quarter: the higher run before the change for the first two, the reading after it for
  the third. The brief started with 96, 160 and 256, and its rule lowers a limit that
  is far above the reading. A limit is never raised without the owner.
- **By process**, in the third state: the backend 76.4 before and 61.4 after, the Wayland host 0.6 with no Linux app open,
  the session bus 0.1.
- **In between**, the backend starts at 44 and rests from its second minute. It peaks at about 130 during the heavy work,
  in samples 30 seconds apart, and is under 78 half a minute later.
- Other work ran beside all three runs, with a load from 1 to 24. The readings didn't follow it.

## What holds it

From heap snapshots of the backend, in the second and the third state. **No module holds more than 5 MiB in the second
state.** What passes 5 there is Node, and the plain cost of about 1,500 loaded modules:

| What | Size | Would a lazy load or a freed cache give it back? |
|---|---:|---|
| Node with an empty script | 9.7 | No |
| Compiled code of all modules | 9.2 | Only for a module that is never loaded |
| Source text of all modules | 9.0 | The same |
| Names, object shapes and shared strings | 8.9 | No |
| NestJS with rxjs and reflect-metadata | 3.7 | No, it is the server |
| zod | 3.3 | No, the environment is checked with it at start |
| class-validator and what it loads | 2.6 | 1.6 of it, see below |
| The backend's own code | 2.6 | No part is worth it, the largest is 0.4 |
| Every other package together | 2.8 | No |
| **In the third state only:** the package list, 143,160 packages | 28.9 | Yes, with a collection |

The first three rows are different cuts through the same heap, so the column doesn't add up.

## The cut: the package list goes sooner, and is collected

The list was dropped 15 minutes after the last search, and that gave nothing back. An idle backend allocates too little
for V8 to run a major collection: the core read 72.0 before the drop, 72.3 two minutes after it and 71.6 four minutes
after. Now it goes after 5 minutes, and `lib/collect-garbage.ts` asks V8 for one major collection.

**How it asks.** V8 gives `gc` only to a context made while `--expose-gc` is on. So the backend switches the flag on, takes
`gc` from a fresh context, switches it off and calls it once. The image's start command stays as it is, and no other code
finds a `gc`. Where V8 gives none, the list still goes. The Linux apps page goes on saying that the list is ready, and only a
search reads it again. The inspector's `HeapProfiler.collectGarbage` was tried too: with
the session closed right after it, the memory didn't fall.

**What it gives back** in a running backend with the real list, its home new and no desktop open. A round is a search, the
drop after 5 minutes, a status request and the next search:

| Round | Before the drop | After it | After the status request | The status | The next search |
|---|---:|---:|---:|---|---:|
| 1, after the search that built the list | 70.1 | 52.0 | 52.6 | "ready" in 15 ms | 186 ms |
| 2 | 71.8 | 40.4 | 40.4 | "ready" in 6 ms | 155 ms |
| 3 | 72.1 | 40.1 | 40.2 | "ready" in 5 ms | 160 ms |
| Another start, with the heavy work first | 73.8 | 55.5 | | | |

**The first drop gives back about 18, and not the whole 30.** The heap in use falls by 30 every time. But the first list was
built between other things, so 13 of what it leaves stays in pages that are only partly empty. That is
most likely why the third state reads 62 and not 47; the image's heap wasn't looked into. The next drop gives those back too.

The pause, on the built backend's modules without the server running:

| What | Result |
|---|---|
| The collection holds the event loop, ten drops each after 45 quiet seconds | 24 54 43 9 11 13 12 10 11 11 ms. The first rounds ran beside other work, at a load near 50 |
| The same, ten drops 3 seconds apart | 18 19 15 16 15 13 16 18 11 15 ms |
| The backend's memory a minute after a search, then 10 seconds after the drop | 69.2, then 40.6. At rest it was 41.7 |
| The same with the drop alone, no collection | 69.2, then still 69.2 a minute later |
| The first search after a drop, when the list is read again | 0.15 to 0.31 s, and 0.6 to 1.4 s beside other work, at a load near 50 |
| The very first search on a new Nix volume, which builds the list | 6 to 10 s |

The memory comes back 5 to 10 seconds after the collection, not at once, because V8 keeps the freed pages for a while. On the
busy machine it took more than 12 seconds twice.

## Left as it is

| What | Number | Why |
|---|---|---|
| A second collection right after the first | 11, after the heavy work | One was the decision. The next drop gives the same back. A second pause for it wasn't weighed |
| The same drop for a list of another pin, which an update check reads to compare versions and lets go | at most 1.3 | V8 collects that one by itself: the backend read 119 to 121 just after a comparison, and 37 to 39 a minute later. A collection that buys nothing is a pause for nothing |
| One string for each package in place of an array | 15.2 in place of 33.5, in a test apart | With the cut, the list is in memory for minutes |
| An empty stand-in for libphonenumber-js, which only class-validator's phone check loads | 1.6 | It replaces a dependency's own dependency, and breaks the day somebody uses that check |
| One collection 60 seconds after the last archive job | 1.3, and the brief's bar was 60 | Measured, not built. [Round 44](research-performance-sweep-9.md) found 121 of dead Buffers after ten jobs. In this image the backend was back at 76 within 30 seconds of a job of 5,604 files |

## Linux apps, for comparison

One session, Firefox from the Nix store, read from the container's cgroup on 2026-11-05:

| State | `memory.current` | Anonymous | File cache |
|---|---:|---:|---:|
| At rest, signed in, no Linux app | 388 | 67 | 162 |
| One Firefox window, idle | 1.16 GiB | 590 | 391 |
| Firefox playing a 480p WebM, no limit | 1.2 GiB | 619 | 401 |
| The same with a limit of 1 GiB | 621 | 489 | 100 |

At rest the image of 2026-12-18 read 121 of `memory.current`. Under a limit the kernel gives file cache back, the video
keeps playing and the cgroup records no memory pressure.
