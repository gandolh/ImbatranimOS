---
summary: How much memory the OS itself takes, in three states of the production image, with a limit for each (brief 215, 2026-12-27). It takes 40 MiB at rest, 47 with every built-in app open and 77 after heavy work, 29 of which is the Linux package list. What holds the memory, the one cut (the list goes after 5 minutes, with one collection) and the ones left, each with its number.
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

Two runs before any change, on the production image at commit 20f138c0. Each had a fresh home, a container with 2 GiB and
no swap, and the image's own defaults.

| State | Before, run 1 | Before, run 2 | After | Limit |
|---|---:|---:|---:|---:|
| At rest for 5 minutes, nobody signed in | 39.9 | 39.9 | not measured yet | 50 |
| One desktop, all 17 built-in apps opened, 5 minutes later | 46.2 | 46.6 | not measured yet | 58 |
| 10 minutes after a backup, an archive, a Marketplace build and a first package search | 77.2 | 76.6 | not measured yet | 97 |

**After** waits for a production image with the cut in it. The third limit is taken again from that reading.

- **The limits** are the higher run plus a quarter. The brief started with 96, 160 and 256, and its rule lowers a limit that
  is far above the reading. A limit is never raised without the owner.
- **By process**, in the third state: the backend 76.4, the Wayland host 0.6 with no Linux app open, the session bus 0.1.
- **In between**, the backend starts at 44 and rests from its second minute. It peaks at about 130 during the heavy work,
  in samples 30 seconds apart, and is under 78 half a minute later.
- Other work ran beside both runs, with a load from 1 to 24. The readings didn't follow it.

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
finds a `gc`. Where V8 gives none, the list still goes. The inspector's `HeapProfiler.collectGarbage` was tried too: with
the session closed right after it, the memory didn't fall.

Measured on the built backend's modules with the real list, without the server running:

| What | Result |
|---|---|
| The collection holds the event loop, ten drops each after 45 quiet seconds | 24 54 43 9 11 13 12 10 11 11 ms. The first rounds ran beside other work, at a load near 50 |
| The same, ten drops 3 seconds apart | 18 19 15 16 15 13 16 18 11 15 ms |
| The backend's memory a minute after a search, then 10 seconds after the drop | 69.2, then 40.6. At rest it was 41.7 |
| The same with the drop alone, no collection | 69.2, then still 69.2 a minute later |
| The first search after a drop, when the list is read again | 0.15 to 0.31 s, and 0.6 to 1.4 s at that load |
| The very first search on a new Nix volume, which builds the list | 6 to 8 s |

The memory comes back 5 to 10 seconds after the collection, not at once, because V8 keeps the freed pages for a while. On the
busy machine it took more than 12 seconds twice.

**Another pin's list.** An update check reads the list of a second nixpkgs commit, compares and lets it go. It gets the same
timer and the same one collection. It didn't need it here: the backend read 119 to 121 just after such a comparison and
37 to 39 a minute later, before the timer. Reading a list allocates enough for V8 to collect by itself, and by then nobody
holds this one. The drop after it gave back at most 1.3.

## Left as it is

| What | Number | Why |
|---|---|---|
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
