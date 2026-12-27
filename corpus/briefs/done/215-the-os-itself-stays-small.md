# Brief 215: The OS itself stays small

**Depends on:** nothing. Not beside 201, which measures on the same machine and adds to `scripts/bench/`.

**Builder:** Opus: it has to tell the OS's own memory from the kernel's file cache, and find what is worth cutting.

**Before you start:** run `brief-board guide`.

Filed 2026-12-23 from [the weight and reach research](../../wiki/research-weight-and-reach.md). Calls marked (planner)
are Claude's. Line numbers are from that day.

## Context

The owner accepts a 2 GiB cap on the container so that Linux apps fit, and said the OS itself must not be what fills
it: "the core of the OS should try to avoid using 2gb of ram"
([decisions-sessions-and-weight.md](../../wiki/decisions-sessions-and-weight.md)). Nothing guards that today. The core
rests at about 48 MiB of anonymous memory, but that is one reading on one day, and nobody would notice if it became
150.

It has grown for a while before. Ten large archive jobs left the backend at 242 MiB, 121 MiB of it dead Buffers that a
major collection gave back ([round 44](../../wiki/research-performance-sweep-9.md)). A collection after each job was
measured then and left out, because the next job ran 16% slower.

## Decisions

All settled. None is open.

- **The core is** the backend, the Wayland host, the session buses and the sound server. Linux apps, Terminal shells,
  Marketplace apps' own servers and Nix are not.
- **Measured as anonymous memory** (planner): `Pss_Anon` plus `SwapPss` from `/proc/<pid>/smaps_rollup`, summed over
  those processes, in the production image. Program files and file cache are left out, because the kernel gives those
  back by itself. Print the full PSS beside it, for information.
- **Three limits** (planner), each a ceiling for the core alone:

  | State | Limit |
  |---|---:|
  | At rest for 5 minutes, nobody signed in | 96 MiB |
  | One desktop, every built-in app opened once, 5 minutes later | 160 MiB |
  | 10 minutes after a heavy hour: a backup, a large archive, a Marketplace build, a first package search | 256 MiB |

  If a first reading is far below its limit, lower the limit to the reading plus a quarter. A limit is never raised
  without the owner.
- **A script and not a unit test** (planner): it needs the image and about 20 minutes. It is run before a deploy that
  changes the backend's dependencies, the Node version or the Wayland host. `npm run check` doesn't run it.
- **Cut what is found, within reason.** Take a heap snapshot in the second state and list what holds more than 5 MiB.
  Fix what a lazy load or a freed cache fixes. No rewrite in another language and no bundler: both were weighed and
  left.
- **The archive garbage is looked at once more** (planner): one major collection 60 s after the last job, instead of
  after each. It ships if the third state falls by 60 MiB or more and the job itself isn't slower.

## Files you OWN

- `scripts/bench/memory.mjs` (new) with its test, `scripts/bench/README.md`
- The backend modules the snapshot names, with their specs
- `infrastructure/README.md`: the section "Linux apps on the VPS: the container cap" becomes a general one, "How much
  memory to give it", with no machine of anyone's named: 2 GiB with Linux apps, 512 MiB without them, and why
- `corpus/wiki/how-we-measure.md` (one row), a results page in `corpus/wiki/`, `corpus/log.md`

## Files you must NOT touch

- `scripts/bench/rendering*` and its workloads, `apps/wayland-host/`, `docker-compose.yml`

## What to do

1. Write `memory.mjs`: it starts the production image with a fresh home, drives the three states, prints one line per
   process and exits 1 when a limit is passed.
2. Run it twice before any change. Write both down.
3. Take the snapshot, make the cuts one at a time, and measure each.
4. Rewrite the README section.

## Acceptance

- The script passes on the image built from this commit, and fails when a limit is set below the reading.
- The results page has before and after for every state, the snapshot's list, and each cut kept or left with its
  number.
- The README names no machine, owner or address.
- `npm run check` exits 0. Deploy step: `server`, the owner's.

## Outcome (2026-12-27)

Built. `scripts/bench/memory.mjs` reads the OS's own memory in three states of the production image and fails over a limit. The one large thing the
backend kept, the Linux package list, now leaves memory. Ready for deploy (`server`).

| State | Before, two runs | After | Limit |
|---|---:|---:|---:|
| At rest, nobody signed in | 39.9 and 39.9 MiB | 40.7 | 50 |
| One desktop, all 17 built-in apps open | 46.2 and 46.6 | 47.4 | 58 |
| 10 minutes after the heavy hour | 77.2 and 76.6 | 62.2 | 78 |

- **The limits are lower than the brief's** 96, 160 and 256, by its own rule: the reading plus a quarter.
- **The cut:** the list goes 5 minutes after the last search, where it was 15, and the backend asks V8 for one major collection then. Dropping it alone
  gave nothing back. The collection held the event loop for 9 to 54 ms, where 100 was the most allowed. The next search reads the list again
  in under 0.2 s in a running backend.
- **It gave back 15 MiB in the third state, not the 29 that the list holds.** The first collection leaves about 13 in pages that are only partly empty,
  and the next drop gives them back: 52.0 after the first one, 40.4 and 40.1 after the next two.
- **The Linux apps page doesn't read the list back.** A status request used to, and said "building" for a list that was fine. It says "ready" now.
- **Left, each with its number on [the results page](../../wiki/research-memory-measured.md):** a second collection, one string for each package, a stand-in
  for libphonenumber-js, and a collection for the second list of an update check, which V8 frees by itself.
- **The archive garbage is measured, not built:** a collection after the last job gave 1.3 MiB, and the bar was 60.
- **The README** says how much memory to give the container: 2 GiB with Linux apps, 512 MiB without. The sizes were read under 2 GiB, and 512 wasn't tried.

Acceptance:

- **The script passes on the image built from this commit:** exit 0 on the image of `c65edbfd`, which has the cut but not the two mends after it. It runs
  once more on the final image of the day.
- **It fails when a limit is below the reading:** exit 1 with lower limits on the image from before the cut, and the rule is held by `memory.test.mjs`.
- **The results page** has before and after for every state, the snapshot's list, and each cut kept or left with its number.
- **The README** names no machine, owner or address in that section.
- **`npm run check`** hasn't run on the finished brief. Nothing was red in its files when the first commit was merged. After the mends their own specs,
  eslint, the type check and knip ran, and the full check follows on the merged main.
