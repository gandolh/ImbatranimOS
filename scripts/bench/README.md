# scripts/bench: measuring, the same way every time

The inputs, recorder, replayer and runner behind every brief that ships only if a number passes a bar. The
rules (generate once, keep inputs out of the repo, write the bar before measuring, two warmups and ten runs,
never two benchmarks at once, production's cap) and the expected sums are on
[corpus/wiki/how-we-measure.md](../../corpus/wiki/how-we-measure.md).

Everything lands in `$XDG_CACHE_HOME/imbatranim-bench/` (default `~/.cache/imbatranim-bench/`), never here.

| Script | What it does |
|---|---|
| `generate.mjs [plain\|sgr\|cjk\|scrollback\|page]` | Writes the synthetic inputs from fixed seeds and prints their sha256 |
| `record.mjs <name> [--keys TEXT] -- <command…>` | Runs a command under a PTY and saves its output with timing as `recordings/<name>.cast` (asciicast v2) |
| `replay.mjs <file.cast>` | Writes a recording's output without its pauses |
| `run.mjs <workload.mjs> [--warmups 2] [--runs 10]` | Runs a workload: warmups, runs, median and p95, the machine and cap; saves `results/<name>-<time>.json` |
| `workloads/terminal-cat.mjs` | `cat` of the 50 MB input through a desktop Terminal window (needs `BENCH_STATE`, a signed-in Playwright storage state) |
| `rendering.mjs` | Where a Linux window's frame spends its time: five workloads, one CPU and two (below) |
| `memory.mjs <image>` | The OS's own memory in three states of the production image, against a limit for each: 21 minutes (below) |

The tests: `node --test scripts/bench/generate.test.mjs scripts/bench/rendering.test.mjs scripts/bench/memory.test.mjs`.

A workload module for `run.mjs` exports `name` and `run()` (resolving with the milliseconds one run took, measured by the
workload itself), and optionally `setup()` and `teardown()`.

## Where a Linux window's frame spends its time

`rendering.mjs` measures typing in foot, a wheel scroll in foot and in Firefox, a 720p clip in Firefox, and typing beside
that clip. For each it takes the CPU of the app, the Wayland host by stage, the backend and the tab, and the time from a
key to its frame. The method and the tables are on
[research-rendering-measured.md](../../corpus/wiki/research-rendering-measured.md).

You need Linux, Docker, the Node of `.nvmrc`, `npm install --ignore-scripts` in the repo, Playwright's Chromium
(`npx playwright install chromium` in `apps/core`), and 10 GB of disk.

1. **Make the dev container once** with `npm run dev`, and stop it again. The image brings foot. Firefox comes from the
   OS: open `http://localhost:5173`, and install it in Settings → Linux apps.
2. **Build and make the inputs.** This compiles the host in its builder image, builds the desktop and the backend, and
   writes the clip. The first time takes about ten minutes. Compare the sums it prints with the wiki page's.

   ```bash
   node scripts/bench/rendering.mjs --prepare
   ```

3. **Try it.** One warm-up and one run for each workload and cap, about seven minutes, at any load. It shows that
   everything works. The numbers mean nothing, and `--fill` never reads them.

   ```bash
   node scripts/bench/rendering.mjs --try
   ```

4. **Run it on a quiet machine.** It starts the container, prints how long it will take, and stops the container at the
   end. Each run waits for a load under 2.

   ```bash
   node scripts/bench/rendering.mjs
   ```

5. **Fill the page's tables.** It takes the newest set of results and prints the machine and the sums they came from.

   ```bash
   node scripts/bench/rendering.mjs --fill
   ```

**You can stop it** with Ctrl+C and start it again: every run is saved as it ends, and it goes on with the first one
missing. After a crash or a `kill -9`, `--restore` gives the container its limits back and stops it.

**A set of results belongs to one build.** Its folder, `results/rendering/<id>/`, is named after the sums of the host, the
desktop, the backend and the inputs, and after the memory cap. A changed build starts a new set, so before and after never mix.

**The memory cap.** Docker mounts a container's limit files read-only, so the matrix stops before its first run and says
that it can't set 1 GiB. `--no-memory-cap` measures without it. The CPU cap works either way.

**`--prepare --raw`** also writes `clip.rgba`, the clip as raw frames, 2.1 GB.

## How much memory the OS itself takes

`memory.mjs` starts one container of a production image, drives it into three states and adds up what the backend, the
Wayland host and the session buses hold in each. What it counts, the limits and the readings are on
[research-memory-measured.md](../../corpus/wiki/research-memory-measured.md).

```bash
node scripts/bench/memory.mjs <image>
```

Run it before a deploy that changes the backend's dependencies, the Node version or the Wayland host. `npm run check`
doesn't run it.

- **It needs** Docker, the Node of `.nvmrc`, the repo's `node_modules`, Playwright's Chromium and a network: the third
  state builds a Marketplace suite.
- **It exits** 0 when every state is within its limit, 1 when one is over, and 2 when it couldn't measure.
- **`--try`** waits 10 seconds in each state, about a minute and a half in all. It shows that everything works, and its
  numbers mean nothing.
- **`--limits 50,58,97`** sets other limits, in the order of the states.
- **The container** is named `bench-memory`, on `127.0.0.1:8215`, with 2 GiB and no swap. `BENCH_CONTAINER` and
  `BENCH_PORT` change the name and the port. It goes with its volumes at the end, after a failure and after Ctrl+C, but
  not after a `kill -9`.
- **The sign-in** is made up for the run. `BENCH_USERNAME` and `BENCH_PASSWORD` set another.
- **The readings** are saved as `results/memory-<time>.json`.
