/* global window, document, MediaSource -- the functions handed to the page run in it */
/**
 * How many frames a film drops in Chrome when it plays fast, for the same film played four ways. The counts are the
 * browser's own (`getVideoPlaybackQuality`). The player's own `openFilm.ts` is built into a bare page, without the desktop.
 *
 *   node scripts/bench/mkv-at-4x.mjs [--sizes 640x360,1920x1080] [--ways mp4,mkv,whole,kept] [--rounds 3]
 *        [--seconds 120] [--rate 4] [--headed] [--flags "--disable-gpu-vsync --disable-frame-rate-limit"]
 *
 * mp4    the MP4 in `<video>`
 * mkv    the MKV, rewrapped by the player's code while it plays
 * whole  the same pictures and sound as MP4 pieces of a second, all appended before the play starts
 * kept   mkv, with nothing removed behind the playhead
 *
 * A picture drawn 60 times a second can't show 100 frames of one, so at 4x every way drops two in five and a smaller
 * difference may hide under that. `--flags="--disable-gpu-vsync --disable-frame-rate-limit"` lifts the limit, and
 * `--headed` draws on the real screen, at its rate. `CHROME` names another Chrome (it needs H.264 and AAC), `FFMPEG` another ffmpeg.
 */
import { execFileSync } from "node:child_process";
import { createReadStream } from "node:fs";
import { appendFile, mkdir, rename, rm, stat, writeFile } from "node:fs/promises";
import { createServer } from "node:http";
import { createRequire } from "node:module";
import { loadavg, tmpdir } from "node:os";
import path from "node:path";
import { setTimeout as sleep } from "node:timers/promises";
import { fileURLToPath, pathToFileURL } from "node:url";
import { parseArgs } from "node:util";
import { benchDir } from "./lib.mjs";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const fromCore = createRequire(path.join(root, "apps/core/package.json"));

const { values: args } = parseArgs({
  options: {
    sizes: { type: "string", default: "640x360,1920x1080" },
    ways: { type: "string", default: "mp4,mkv,whole,kept" },
    rounds: { type: "string", default: "3" },
    seconds: { type: "string", default: "120" },
    rate: { type: "string", default: "4" },
    headed: { type: "boolean", default: false },
    flags: { type: "string", default: "" },
  },
});
const sizes = args.sizes.split(",");
const ways = args.ways.split(",");
const rounds = Number(args.rounds);
const seconds = Number(args.seconds);
const rate = Number(args.rate);

/** Long enough for two minutes at 4x. The bit rate keeps what `whole` appends under the 150 MB Chrome takes. */
const FILM_S = 540;
const VIDEO_BITS = { "640x360": "800k", "1280x720": "1500k", "1920x1080": "1800k" };
const QUIET_LOAD = 2;

const films = path.join(benchDir(), "films");
const built = path.join(tmpdir(), `imbatranim-mkv-at-4x-${process.pid}`);

/** H.264 and AAC at 25 frames a second, a key frame each second, the same streams in every file. */
async function makeFilm(size) {
  const file = (name) => path.join(films, `${size}-${name}`);
  const make = async (name, ...input) => {
    if (await stat(file(name)).catch(() => null)) return;
    const part = file(`part-${name}`);
    execFileSync(process.env.FFMPEG ?? "ffmpeg", ["-v", "error", "-y", ...input, part], { stdio: "inherit" });
    await rename(part, file(name));
  };
  const test = ["-f", "lavfi", "-i", `testsrc2=size=${size}:rate=25`, "-f", "lavfi", "-i", "sine=frequency=440"];
  const picture = ["-c:v", "libx264", "-preset", "veryfast", "-pix_fmt", "yuv420p", "-g", "25"];
  const bits = ["-b:v", VIDEO_BITS[size] ?? "1800k", "-maxrate", "2M", "-bufsize", "4M"];
  const sound = ["-c:a", "aac", "-b:a", "128k", "-ac", "2"];
  await make("film.mp4", ...test, "-t", String(FILM_S), ...picture, ...bits, ...sound, "-movflags", "+faststart");
  const whole = ["-i", file("film.mp4"), "-c", "copy"];
  await make("film.mkv", ...whole);
  const pieces = "empty_moov+default_base_moof";
  await make("video.mp4", ...whole, "-an", "-movflags", `frag_keyframe+${pieces}`);
  await make("audio.mp4", ...whole, "-vn", "-frag_duration", "1000000", "-movflags", pieces);
}

async function buildPage() {
  const openFilm = path.join(root, "apps/add-ons/media-player/src/film/openFilm.ts");
  await mkdir(built, { recursive: true });
  await writeFile(path.join(built, "index.html"), '<!doctype html><script type="module" src="./page.js"></script>');
  await writeFile(
    path.join(built, "page.js"),
    `import { openFilm } from ${JSON.stringify(openFilm)};\nwindow.openFilm = openFilm;\n`,
  );
  const { build } = await import(pathToFileURL(fromCore.resolve("vite")).href);
  await build({ root: built, configFile: false, logLevel: "warn", build: { outDir: "out" } });
}

function serve() {
  const types = { ".html": "text/html", ".js": "text/javascript", ".mp4": "video/mp4", ".mkv": "video/x-matroska" };
  const server = createServer(async (req, res) => {
    const { pathname } = new URL(req.url, "http://localhost");
    const name = pathname === "/" ? "index.html" : pathname.slice(1);
    const file = name.startsWith("films/")
      ? path.join(films, path.basename(name))
      : path.join(built, "out", path.normalize(`/${name}`));
    const info = await stat(file).catch(() => null);
    if (!info?.isFile()) return res.writeHead(404).end();
    const range = /^bytes=(\d+)-(\d*)$/.exec(req.headers.range ?? "");
    const start = range ? Number(range[1]) : 0;
    const end = range?.[2] ? Math.min(Number(range[2]), info.size - 1) : info.size - 1;
    res.writeHead(range ? 206 : 200, {
      "Content-Type": types[path.extname(file)] ?? "application/octet-stream",
      "Content-Length": end - start + 1,
      "Accept-Ranges": "bytes",
      ...(range && { "Content-Range": `bytes ${start}-${end}/${info.size}` }),
    });
    createReadStream(file, { start, end })
      .on("error", () => res.destroy())
      .pipe(res);
  });
  return new Promise((resolve) => server.listen(0, "127.0.0.1", () => resolve(server)));
}

/** In the page: gets the film ready in one of the four ways, plays it and reads the browser's counter. */
async function play({ way, size, ms, speed }) {
  const video = document.body.appendChild(document.createElement("video"));
  video.style.width = "960px";
  const file = (name) => `/films/${size}-${name}`;
  const event = (target, name) => new Promise((resolve) => target.addEventListener(name, resolve, { once: true }));
  let failed = null;
  video.addEventListener("error", () => (failed = video.error?.message || "error"));
  if (way === "kept") {
    // Chrome still drops the oldest film itself when a buffer is full.
    window.SourceBuffer.prototype.remove = function () {
      queueMicrotask(() => this.dispatchEvent(new Event("updateend")));
    };
  }
  if (way === "mp4") {
    video.src = file("film.mp4");
  } else if (way === "whole") {
    const media = new MediaSource();
    video.src = URL.createObjectURL(media);
    await event(media, "sourceopen");
    const append = async (name, codecs) => {
      const data = new Uint8Array(await (await fetch(file(name))).arrayBuffer());
      const view = new DataView(data.buffer);
      const buffer = media.addSourceBuffer(`${name.split(".")[0]}/mp4; codecs="${codecs}"`);
      return async () => {
        let from = 0;
        let pieces = 0;
        for (let at = 0; at < data.length; at += view.getUint32(at)) {
          const type = String.fromCharCode(...data.subarray(at + 4, at + 8));
          // The head ends with its `moov`, and each piece with its `mdat`.
          if (type !== "moov" && type !== "mdat") continue;
          buffer.appendBuffer(data.subarray(from, at + view.getUint32(at)));
          from = at + view.getUint32(at);
          pieces += 1;
          await event(buffer, "updateend");
        }
        return pieces;
      };
    };
    const level = { "640x360": "1e", "1280x720": "1f", "1920x1080": "28" }[size] ?? "28";
    const lanes = [await append("video.mp4", `avc1.6400${level}`), await append("audio.mp4", "mp4a.40.2")];
    for (const lane of lanes) await lane();
    media.endOfStream();
  } else {
    const start = await window.openFilm(video, file("film.mkv"), {
      signal: new AbortController().signal,
      from: () => 0,
      onFailed: (cause) => (failed = cause),
      onSilent: () => (failed = "silent"),
    });
    if (start !== "playing") return { failed: start };
  }
  if (video.readyState < 3) await event(video, "canplay");
  const heldAtStart = video.buffered.length ? video.buffered.end(0) : 0;
  let waits = 0;
  video.addEventListener("waiting", () => (waits += 1));
  video.playbackRate = speed;
  const before = video.getVideoPlaybackQuality();
  await video.play();
  await new Promise((resolve) => setTimeout(resolve, ms));
  const after = video.getVideoPlaybackQuality();
  video.pause();
  return {
    failed,
    total: after.totalVideoFrames - before.totalVideoFrames,
    dropped: after.droppedVideoFrames - before.droppedVideoFrames,
    played: Math.round(video.currentTime),
    heldAtStart: Math.round(heldAtStart),
    waits,
  };
}

async function quiet() {
  while (loadavg()[0] >= QUIET_LOAD) await sleep(5000);
  return loadavg()[0].toFixed(2);
}

await mkdir(films, { recursive: true });
for (const size of sizes) await makeFilm(size);
await buildPage();
const server = await serve();
const { chromium } = fromCore("@playwright/test");
const results = path.join(benchDir(), "results", "mkv-at-4x.jsonl");
await mkdir(path.dirname(results), { recursive: true });
try {
  for (let round = 1; round <= rounds; round++) {
    for (const size of sizes) {
      for (const way of ways) {
        // Playwright's Chromium has neither H.264 nor AAC.
        const browser = await chromium.launch({
          executablePath: process.env.CHROME ?? "/usr/bin/google-chrome",
          headless: !args.headed,
          args: ["--autoplay-policy=no-user-gesture-required", ...args.flags.split(" ").filter(Boolean)],
        });
        try {
          const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
          page.on("pageerror", (err) => console.error(err.message));
          await page.goto(`http://127.0.0.1:${server.address().port}/`);
          await page.waitForFunction(() => window.openFilm);
          const load = await quiet();
          const reading = await page.evaluate(play, { way, size, ms: seconds * 1000, speed: rate });
          const line = {
            round,
            size,
            way,
            rate,
            seconds,
            headed: args.headed,
            flags: args.flags,
            load,
            loadAfter: loadavg()[0].toFixed(2),
            ...reading,
          };
          console.log(JSON.stringify(line));
          await appendFile(results, `${JSON.stringify({ at: new Date().toISOString(), ...line })}\n`);
        } finally {
          await browser.close();
        }
      }
    }
  }
} finally {
  server.close();
  await rm(built, { recursive: true, force: true });
}
