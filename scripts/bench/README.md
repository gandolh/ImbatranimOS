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
| `workloads/linux-window-drag.mjs` | How soon a Linux app's picture fills its window after a dragged edge stops, and what a clip beside it loses (below) |
| `rendering.mjs` | Where a Linux window's frame spends its time, and what a change does to it: five workloads on half a CPU, one and two (below) |
| `memory.mjs <image>` | The OS's own memory in three states of the production image, against a limit for each: 21 minutes (below) |

The tests: `node --test scripts/bench/generate.test.mjs scripts/bench/rendering.test.mjs scripts/bench/memory.test.mjs`.

A workload module for `run.mjs` exports `name` and `run()` (resolving with the milliseconds one run took, measured by the
workload itself), and optionally `setup()` and `teardown()`.

## Where a Linux window's frame spends its time

`rendering.mjs` measures typing in foot, a wheel scroll in foot and in a browser, a 720p clip in that browser, and typing
beside the clip. For each it takes the CPU of the app, the Wayland host by stage, the backend and the tab, and the time
from a key to the frame that shows it. Half a CPU, one and two stand for three computers. The method is on
[research-rendering-method.md](../../corpus/wiki/research-rendering-method.md), the numbers on
[research-rendering-measured.md](../../corpus/wiki/research-rendering-measured.md).

It works in two ways. `--native` runs the desktop on your Linux computer as it is. Without it, the desktop runs in the dev
container. Use one of the two for all numbers you want to compare.

### On your own computer

You need Linux with two CPUs or more, root (or a cgroup of your own, below), the Node of `.nvmrc`, `npm install` in the
repo, Playwright's Chromium (`npx playwright install chromium` in `apps/core`), Rust, and these packages, here by their
Ubuntu names: `foot fonts-dejavu-core dbus ffmpeg libxkbcommon-dev libvpx-dev`. Take Firefox if you have it. Without it
the script takes Chrome or Chromium and writes that into the results. `--browser chrome` chooses it.

1. **Build and make the inputs**, five minutes the first time. It keeps the host, the desktop and the backend of this
   checkout as the build `here`. Compare the sums it prints with the method page's: another
   ffmpeg makes another file of the same clip.

   ```bash
   sudo -E env PATH="$PATH" node scripts/bench/rendering.mjs --native --prepare
   ```

2. **Try it**, about 10 minutes, at any load. It shows that everything works. The numbers mean nothing.

   ```bash
   sudo -E env PATH="$PATH" node scripts/bench/rendering.mjs --native --try
   ```

3. **Measure**, 40 minutes on a quiet computer. `--workloads` and `--caps` take a part of it.

   ```bash
   sudo -E env PATH="$PATH" node scripts/bench/rendering.mjs --native
   ```

The backend, the host, the session bus and the apps run as the user who called `sudo`, or the owner of the checkout, or
`BENCH_USER`. They run in a cgroup of their own, `imbatranim-bench-a`, with the CPU cap and 1 GiB. Cgroups of version 1 and
2 both work. The tab is outside the cap, on the same CPUs.

**Without root** the script needs a cgroup that was given to you, which systemd does on version 2. When something is
missing it says what:

```bash
systemd-run --user --scope -p Delegate=yes node scripts/bench/rendering.mjs --native
```

### Comparing two builds

This is how a change is judged. Both desktops are open at once, each in a cgroup of its own, and one stands still while
the other is measured: before, after, before, after. Ten pairs for each workload and cap, five from each of two starts, and
the second start goes the other way round. The clip takes 9 to 13 minutes a cap, typing about 5.

```bash
node scripts/bench/rendering.mjs --native --prepare before    # in the checkout as it was
node scripts/bench/rendering.mjs --native --prepare after     # with the change in it
node scripts/bench/rendering.mjs --native --compare before after --workloads browser-clip,foot-typing --caps 0.5,1,2
```

(`sudo` in front, as above.) It prints a table for each workload and cap: the two builds, the difference, and how far the
difference moves when the pairs are drawn again with some left out and some counted twice. When that range reaches over 0,
the ten pairs don't show a difference. Two builds from two checkouts work as well, and so do changes to the backend or
the tab, because a build holds all three.

**Choose the clip.** In the usual one most of the picture stands still, as in a cartoon. `--clip film` plays one in which every
pixel moves, as in a film from a camera. They cost the host in different places, so a change to video needs both.

**First compare a build with itself** (`--compare before before`). What that table shows is the noise of your computer. A
few rows miss 0 by chance: three of 20 did on 2026-12-31, one of them by 4%, the others
on numbers near 0.

### In the dev container

You need Docker, the Node of `.nvmrc`, `npm install --ignore-scripts` in the repo, Playwright's Chromium, and 10 GB of disk.

1. **Make the dev container once** with `npm run dev`, and stop it again. The image brings foot. Firefox comes from the
   OS: open `http://localhost:5173`, and install it in Settings → Linux apps.
2. **Build and make the inputs** with `node scripts/bench/rendering.mjs --prepare`. It compiles the host in its builder
   image. The first time takes about ten minutes.
3. **Try it, then measure**, as above without `--native`. It starts the container and stops it at the end.

Docker mounts a container's limit files read-only, so the script stops before its first run and says that it can't set
1 GiB. `--no-memory-cap` measures without it. The CPU cap works either way.

### In both ways

- **Fill the page's tables** with `--fill`. It takes the newest set of results of the whole matrix.
- **You can stop it** with Ctrl+C and start it again. It ends what it started, removes its cgroup and its folder in `/tmp`,
  and every run was saved as it ended. After a `kill -9`, `--restore` clears up, with `--native` or without.
- **A run waits for a load under 2**, and is dropped when other programs used over a quarter of a CPU during it. The
  scroll and the clip alone can bring the load near 2 on two CPUs, so some of the time goes into waiting.
- **A set of results belongs to one build, one browser and one processor.** Its folder in `results/rendering/` or
  `results/rendering-compare/` is named after all of them. A changed build starts a new set.
- **`--prepare --raw`** also writes `clip.rgba`, the clip as raw frames, 2.1 GB.

## How soon a Linux app follows a dragged edge

`workloads/linux-window-drag.mjs` puts Files and Mousepad side by side, drags the edge between them to five widths in
turn, and times each drag from the pointer's last move to the app's picture in its last size, on the screen. It stops
with an error when the picture's width isn't the window's. With `BENCH_CLIP` a clip plays in mpv beside them, and the
last lines say how many of its 30 pictures a second came, at rest and beside the drag. The bar: a median of at most
100 ms, and at most 5% of the clip lost beside the drag.

1. **Start the image**, not the dev server: `docker compose -f infrastructure/docker-compose.yml up imbatranimos`. Open
   `http://localhost:8080`, install Mousepad and mpv in Settings → Linux apps, and close every window.
2. **Keep a sign-in** for the script, which needs Playwright's Chromium. Sign in in the window that opens, then close it:

   ```bash
   mkdir -p ~/.cache/imbatranim-bench && cd apps/core && npx playwright install chromium
   npx playwright open --save-storage="$HOME/.cache/imbatranim-bench/state.json" http://localhost:8080
   ```

3. **Make the clip** and drop it on Files' Home: 720p, 30 pictures a second, two minutes.

   ```bash
   ffmpeg -f lavfi -i testsrc2=size=1280x720:rate=30 -t 20 -c:v libvpx-vp9 -crf 15 -b:v 0 -cpu-used 2 -row-mt 1 -pix_fmt yuv420p part.webm
   ffmpeg -stream_loop 5 -i part.webm -c copy clip.webm
   ```

4. **Run it** from the repo root with a load under 2 (`cut -d' ' -f1 /proc/loadavg`) and no other tab on the desktop,
   first alone and then beside the clip:

   ```bash
   export BENCH_STATE="$HOME/.cache/imbatranim-bench/state.json"
   node scripts/bench/run.mjs scripts/bench/workloads/linux-window-drag.mjs --runs 15
   BENCH_CLIP=clip.webm node scripts/bench/run.mjs scripts/bench/workloads/linux-window-drag.mjs --runs 15
   ```

`BENCH_LET_GO=1` lets the edge go with the last move, instead of holding it still. `BENCH_URL` names another desktop.
Delete `state.json` afterwards: it is a signed-in session.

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
- **`--limits 50,58,78`** sets other limits, in the order of the states.
- **The container** is named `bench-memory`, on `127.0.0.1:8215`, with 2 GiB and no swap. `BENCH_CONTAINER` and
  `BENCH_PORT` change the name and the port. It goes with its volumes at the end, after a failure and after Ctrl+C, but
  not after a `kill -9`.
- **The sign-in** is made up for the run. `BENCH_USERNAME` and `BENCH_PASSWORD` set another.
- **The readings** are saved as `results/memory-<time>.json`.
