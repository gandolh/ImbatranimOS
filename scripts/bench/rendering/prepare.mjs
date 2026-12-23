import { execFileSync, spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { createReadStream, existsSync, mkdirSync, statSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { generate, INPUTS } from "../generate.mjs";
import { benchDir } from "../lib.mjs";

export const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../..");

const RUST_IMAGE = "rust:1.97-alpine3.24";
const FFMPEG_IMAGE = "ubuntu:22.04";
const FFMPEG = "apt-get -qq update >/dev/null && apt-get -qq install -y ffmpeg >/dev/null 2>&1";

const CLIP_ARGS =
  "-f lavfi -i testsrc2=size=1280x720:rate=30 -t 20 -c:v libvpx-vp9 -crf 15 -b:v 0 -deadline good " +
  "-cpu-used 2 -row-mt 1 -threads 4 -pix_fmt yuv420p -an -fflags +bitexact";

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

export const files = {
  scrollback: INPUTS.scrollback.file,
  page: INPUTS.page.file,
  clip: "clip.webm",
  clipPage: "clip.html",
};

export const hostBinary = path.join(benchDir(), "build/out/imbatranim-wayland-host");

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

async function sumOf(file) {
  const hash = createHash("sha256");
  for await (const chunk of createReadStream(file)) hash.update(chunk);
  return hash.digest("hex");
}

export async function makeInputs(log, { raw = false } = {}) {
  const dir = benchDir();
  mkdirSync(dir, { recursive: true });
  for (const spec of [INPUTS.scrollback, INPUTS.page]) writeFileSync(path.join(dir, spec.file), generate(spec));
  writeFileSync(path.join(dir, files.clipPage), CLIP_PAGE);
  if (!existsSync(path.join(dir, files.clip))) {
    log("making the clip (a minute or two)");
    inDocker(
      FFMPEG_IMAGE,
      [[dir, "/bench"]],
      `${FFMPEG} && ffmpeg -v error -y ${CLIP_ARGS} /bench/${files.clip}`,
      "ffmpeg",
    );
  }
  const made = Object.values(files);
  if (raw) {
    log("unpacking the clip to raw RGBA (2.1 GB)");
    const unpack = `ffmpeg -v error -y -i /bench/${files.clip} -sws_flags accurate_rnd+bitexact -f rawvideo -pix_fmt rgba /bench/clip.rgba`;
    inDocker(FFMPEG_IMAGE, [[dir, "/bench"]], `${FFMPEG} && ${unpack}`, "ffmpeg");
    made.push("clip.rgba");
  }
  const sums = {};
  for (const name of made) sums[name] = await sumOf(path.join(dir, name));
  return sums;
}

export function buildHost(log) {
  log("building the Wayland host with its profile feature (minutes, the first time)");
  const build = path.join(benchDir(), "build");
  for (const dir of ["target", "registry", "out"]) mkdirSync(path.join(build, dir), { recursive: true });
  const cargo =
    "apk add -q --no-cache musl-dev libxkbcommon-dev pkgconf cmake make libvpx-dev && cd /src && " +
    'CARGO_TARGET_DIR=/target RUSTFLAGS="-C target-feature=-crt-static" ' +
    "cargo build --release --locked --features profile && cp /target/release/imbatranim-wayland-host /out/";
  const mounts = [
    [path.join(root, "apps/wayland-host"), "/src:ro"],
    [path.join(build, "target"), "/target"],
    [path.join(build, "registry"), "/usr/local/cargo/registry"],
    [path.join(build, "out"), "/out"],
  ];
  inDocker(RUST_IMAGE, mounts, cargo, "cargo");
}

export function buildDesktop(log) {
  log("building the desktop and the backend");
  const args = ["turbo", "build", "--filter=@imbatranim/core", "--filter=backend"];
  execFileSync("npx", args, {
    cwd: root,
    stdio: ["ignore", "ignore", "inherit"],
    env: { ...process.env, VITE_BASE: "/", VITE_API_URL: "/api" },
  });
}

export function whatIsMissing() {
  const needed = [
    hostBinary,
    path.join(root, "apps/core/dist/index.html"),
    path.join(root, "apps/backend/dist/main.js"),
    ...Object.values(files).map((name) => path.join(benchDir(), name)),
  ];
  return needed.filter((file) => !existsSync(file) || statSync(file).size === 0);
}

export async function sumsInUse() {
  const sums = { host: await sumOf(hostBinary) };
  for (const name of Object.values(files)) sums[name] = await sumOf(path.join(benchDir(), name));
  return sums;
}
