import { execFileSync, spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import {
  copyFileSync,
  cpSync,
  createReadStream,
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  rmSync,
  statSync,
  writeFileSync,
} from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { generate, INPUTS } from "../generate.mjs";
import { benchDir } from "../lib.mjs";

export const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../..");

const RUST_IMAGE = "rust:1.97-alpine3.24";
const FFMPEG_IMAGE = "ubuntu:22.04";
const FFMPEG = "apt-get -qq update >/dev/null && apt-get -qq install -y ffmpeg >/dev/null 2>&1";
const HOST = "imbatranim-wayland-host";

/**
 * Two clips. In `clip` most of the picture stands still and the moving part changes its size, as in a cartoon or a
 * recorded screen. In `film` a grain moves every pixel, as in a film from a camera.
 */
export const CLIPS = {
  clip:
    "-f lavfi -i testsrc2=size=1280x720:rate=30 -t 20 -c:v libvpx-vp9 -crf 15 -b:v 0 -deadline good " +
    "-cpu-used 2 -row-mt 1 -threads 4 -pix_fmt yuv420p -an -fflags +bitexact",
  film:
    "-f lavfi -i testsrc2=size=1280x720:rate=30,noise=alls=10:allf=t -t 20 -c:v libvpx-vp9 -b:v 2500k " +
    "-deadline realtime -cpu-used 6 -row-mt 1 -threads 4 -pix_fmt yuv420p -an -fflags +bitexact",
};

const CLIP_PAGE = `<!doctype html>
<meta charset="utf-8">
<title>clip loading</title>
<style>html, body { margin: 0; background: #000 } video { display: block; width: 1280px; height: 720px }</style>
<video muted preload="auto" src="clip.webm"></video>
<script>
const video = document.querySelector("video");
video.addEventListener("canplaythrough", () => { if (video.paused) document.title = "clip ready"; });
video.addEventListener("playing", () => { document.title = "clip playing"; });
video.addEventListener("pause", () => { document.title = "clip ready"; });
addEventListener("mousedown", () => {
  if (!video.paused) return video.pause();
  video.currentTime = 0;
  video.play();
});
</script>
`;

/** The inputs as the desktop under test has them. */
export const files = {
  scrollback: INPUTS.scrollback.file,
  page: INPUTS.page.file,
  clip: "clip.webm",
  clipPage: "clip.html",
};

/** The same inputs where they are kept, with the chosen clip in the clip's place. */
export function inputs(clip) {
  const kept = { ...files, clip: `${clip}.webm` };
  return Object.entries(files).map(([what, name]) => ({ name, from: path.join(benchDir(), kept[what]) }));
}

function inDocker(image, mounts, command, log) {
  const volumes = mounts.flatMap(([from, to]) => ["-v", `${from}:${to}`]);
  const owner = `${process.getuid()}:${process.getgid()}`;
  const own = mounts
    .filter(([, to]) => !to.endsWith(":ro"))
    .map(([, to]) => to)
    .join(" ");
  const script = `${command}\nrc=$?\nchown -R ${owner} ${own}\nexit $rc`;
  const run = spawnSync("docker", ["run", "--rm", ...volumes, image, "sh", "-c", script], { encoding: "utf8" });
  if (run.status !== 0) throw new Error(`${log} failed:\n${`${run.stdout}${run.stderr}`.slice(-3000)}`);
}

/** ffmpeg in a throwaway Ubuntu, or this computer's own. `FFMPEG` names another one. */
function ffmpeg(args, native) {
  const dir = benchDir();
  if (native)
    execFileSync(process.env.FFMPEG ?? "ffmpeg", ["-v", "error", "-y", ...args.split(" ")], {
      cwd: dir,
      stdio: "inherit",
    });
  else inDocker(FFMPEG_IMAGE, [[dir, "/bench"]], `${FFMPEG} && cd /bench && ffmpeg -v error -y ${args}`, "ffmpeg");
}

async function sumOf(file) {
  const hash = createHash("sha256");
  for await (const chunk of createReadStream(file)) hash.update(chunk);
  return hash.digest("hex");
}

export async function makeInputs(log, { raw = false, native = false } = {}) {
  const dir = benchDir();
  mkdirSync(dir, { recursive: true });
  for (const spec of [INPUTS.scrollback, INPUTS.page]) writeFileSync(path.join(dir, spec.file), generate(spec));
  writeFileSync(path.join(dir, files.clipPage), CLIP_PAGE);
  for (const [clip, args] of Object.entries(CLIPS)) {
    if (existsSync(path.join(dir, `${clip}.webm`))) continue;
    log(`making ${clip}.webm (a minute or two)`);
    ffmpeg(`${args} ${clip}.webm`, native);
  }
  const made = [...Object.values(files), "film.webm"];
  if (raw) {
    log("unpacking the clip to raw RGBA (2.1 GB)");
    ffmpeg(`-i ${files.clip} -sws_flags accurate_rnd+bitexact -f rawvideo -pix_fmt rgba clip.rgba`, native);
    made.push("clip.rgba");
  }
  const sums = {};
  for (const name of made) sums[name] = await sumOf(path.join(dir, name));
  return sums;
}

function hostFromDocker() {
  const build = path.join(benchDir(), "build");
  for (const dir of ["target", "registry", "out"]) mkdirSync(path.join(build, dir), { recursive: true });
  const cargo =
    "apk add -q --no-cache musl-dev libxkbcommon-dev pkgconf cmake make libvpx-dev && cd /src && " +
    'CARGO_TARGET_DIR=/target RUSTFLAGS="-C target-feature=-crt-static" ' +
    `cargo build --release --locked --features profile && cp /target/release/${HOST} /out/`;
  const mounts = [
    [path.join(root, "apps/wayland-host"), "/src:ro"],
    [path.join(build, "target"), "/target"],
    [path.join(build, "registry"), "/usr/local/cargo/registry"],
    [path.join(build, "out"), "/out"],
  ];
  inDocker(RUST_IMAGE, mounts, cargo, "cargo");
  return path.join(build, "out", HOST);
}

/**
 * Each checkout has a target folder of its own: when two of them share one, cargo takes the first one's program for the
 * second one's.
 */
function hostFromCargo() {
  const checkout = createHash("sha256").update(root).digest("hex").slice(0, 8);
  const target = path.join(benchDir(), "build", `native-${checkout}`);
  execFileSync("cargo", ["build", "--release", "--locked", "--features", "profile", "--target-dir", target], {
    cwd: path.join(root, "apps/wayland-host"),
    stdio: ["ignore", "ignore", "inherit"],
  });
  return path.join(target, "release", HOST);
}

function buildDesktop() {
  const args = ["turbo", "build", "--filter=@imbatranim/core", "--filter=backend"];
  execFileSync("npx", args, {
    cwd: root,
    stdio: ["ignore", "ignore", "inherit"],
    env: { ...process.env, VITE_BASE: "/", VITE_API_URL: "/api" },
  });
}

export function buildFolder(name) {
  const folder = path.join(benchDir(), "builds", name);
  if (existsSync(path.join(folder, "about.json"))) return folder;
  throw new Error(`there is no build called ${name}. Make it from its checkout, with --prepare ${name}`);
}

export const aboutBuild = (name) => JSON.parse(readFileSync(path.join(buildFolder(name), "about.json"), "utf8"));

/** Keeps what this checkout builds under a name: the host, the desktop and the backend. */
export async function keepBuild(log, name, { native = false } = {}) {
  if (!/^[\w.-]+$/.test(name)) throw new Error(`a build's name is letters, digits, dots and dashes, not "${name}"`);
  log("building the Wayland host with its profile feature (minutes, the first time)");
  const host = native ? hostFromCargo() : hostFromDocker();
  log("building the desktop and the backend");
  buildDesktop();
  const folder = path.join(benchDir(), "builds", name);
  rmSync(folder, { recursive: true, force: true });
  mkdirSync(folder, { recursive: true });
  copyFileSync(host, path.join(folder, HOST));
  cpSync(path.join(root, "apps/core/dist"), path.join(folder, "public"), { recursive: true });
  cpSync(path.join(root, "apps/backend/dist"), path.join(folder, "backend"), { recursive: true });
  const about = { name, commit: commit(), at: new Date().toISOString(), sums: await sumsOf(folder) };
  writeFileSync(path.join(folder, "about.json"), JSON.stringify(about, null, 1));
  return about;
}

/** The commit, and whether what gets built differs from it. */
function commit() {
  const git = (...args) => spawnSync("git", args, { cwd: root, encoding: "utf8" });
  const head = git("rev-parse", "--short=8", "HEAD");
  if (head.status !== 0) return "unknown";
  const changed = git("status", "--porcelain", "--", "apps", "packages").stdout.trim() !== "";
  return `${head.stdout.trim()}${changed ? " with changes" : ""}`;
}

/** The host's sum, and one over the page and the backend's scripts. */
async function sumsOf(folder) {
  const scripts = readdirSync(path.join(folder, "backend"), { recursive: true }).filter((f) => f.endsWith(".js"));
  const hash = createHash("sha256").update(readFileSync(path.join(folder, "public/index.html")));
  for (const file of scripts.sort()) hash.update(readFileSync(path.join(folder, "backend", file)));
  return { host: await sumOf(path.join(folder, HOST)), desktop: hash.digest("hex") };
}

export function missingInputs(clip) {
  const needed = inputs(clip).map(({ from }) => from);
  return needed.filter((file) => !existsSync(file) || statSync(file).size === 0);
}

export async function inputSums(clip) {
  const sums = {};
  for (const { from } of inputs(clip)) sums[path.basename(from)] = await sumOf(from);
  return sums;
}
