/* global window, document, MutationObserver, requestAnimationFrame -- the functions handed to the page run in it */
import { createRequire } from "node:module";
import path from "node:path";
import { setTimeout as sleep } from "node:timers/promises";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../..");
const { chromium } = createRequire(path.join(root, "apps/core/package.json"))("@playwright/test");

const { BENCH_URL = "http://localhost:8080", BENCH_STATE, BENCH_CLIP, BENCH_LET_GO } = process.env;

/** Where the shared edge goes, as shares of the desktop's width. */
const STOPS = [862, 782, 702, 562, 492].map((x) => x / 1280);
const MOVE_MS = 1000 / 60;
const MOVES = 24;
const SETTLE_MS = 800;
const CLIP_FPS = 30;
const CLIP_AT_REST_MS = 5000;

export const name = `linux-window-drag${BENCH_LET_GO ? "-let-go" : ""}${BENCH_CLIP ? "-beside-clip" : ""}`;

let browser;
let page;
let files;
let app;
let clip;
let atRest;
let stop = 0;
const readings = [];

/** In the page: when the pointer moved, what the app was told, and when its pictures came and were on the screen. */
function watch() {
  const bench = (window.__bench = { session: null, windows: {}, moved: 0, sent: [], frames: [], painted: [] });
  const now = () => performance.timeOrigin + performance.now();
  // The event's own stamp: the browser hands moves out once a picture, up to 16 ms after the pointer moved.
  window.addEventListener("pointermove", (e) => (bench.moved = performance.timeOrigin + e.timeStamp), true);
  const Original = window.WebSocket;
  window.WebSocket = class extends Original {
    constructor(...args) {
      super(...args);
      const url = new URL(String(args[0]), window.location.href);
      if (!url.pathname.endsWith("/wayland")) return;
      bench.session = url.searchParams.get("session");
      this.addEventListener("message", ({ data }) => {
        if (typeof data !== "string") {
          const view = new DataView(data);
          if (view.getUint8(0) !== 2) return;
          bench.frames.push({ at: now(), id: view.getUint32(1, true), width: view.getUint32(5, true) });
          return;
        }
        const m = JSON.parse(data);
        if (m.type === "toplevel_created" || m.type === "toplevel_updated") bench.windows[m.toplevel] = m;
      });
    }
    send(data) {
      super.send(data);
      if (typeof data !== "string" || !data.includes('"configure"')) return;
      const m = JSON.parse(data);
      bench.sent.push({ at: now(), id: m.toplevel, width: m.width });
    }
  };
  new MutationObserver((changes) => {
    for (const canvas of new Set(changes.map((c) => c.target))) {
      const id = Number(canvas.parentElement?.dataset.linuxToplevelId);
      if (!(id > 0)) continue;
      const { width } = canvas;
      requestAnimationFrame(() => setTimeout(() => bench.painted.push({ at: now(), id, width })));
    }
  }).observe(document, { subtree: true, attributes: true, attributeFilter: ["width"] });
}

const linuxWindow = (id) => page.locator(`[data-linux-toplevel-id="${id}"]`);
const frameOf = (id) => page.locator("[data-window-id]").filter({ has: linuxWindow(id) });

async function newLinuxWindow(open) {
  const known = await page.evaluate(() => Object.keys(window.__bench.windows));
  await open();
  const found = await page.waitForFunction(
    (before) => Object.keys(window.__bench.windows).find((id) => !before.includes(id)),
    known,
    { timeout: 60_000 },
  );
  const id = Number(await found.jsonValue());
  await linuxWindow(id).waitFor();
  await sleep(2000);
  return id;
}

/** Starts an installed Linux app as Start does, and answers with its window. */
function launch(app, file) {
  return newLinuxWindow(async () => {
    const wrong = await page.evaluate(
      async ([wanted, path]) => {
        const launchers = await (await fetch("/api/linux-apps/launchers")).json();
        const found = launchers.find((l) => l.id === wanted);
        if (!found) return "install it in Settings, Linux apps";
        const answer = await fetch(`/api/linux-apps/launchers/${encodeURIComponent(found.id)}/launch`, {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ session: window.__bench.session, path }),
        });
        return answer.ok ? null : `${answer.status} ${await answer.text()}`;
      },
      [app, file],
    );
    if (wrong) throw new Error(`${app} didn't start: ${wrong}`);
  });
}

const snap = (side) => page.keyboard.press(`Control+Alt+Shift+Arrow${side}`);

/** Moves the clip's window to the bottom by its title bar, so that the top of the shared edge stays free. */
async function putLow(frame) {
  const box = await frame.boundingBox();
  const { height } = page.viewportSize();
  await page.mouse.move(box.x + box.width / 2, box.y + 12);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width / 2, height, { steps: 10 });
  await page.mouse.move(box.x + box.width / 2, box.y + 12 + (height - 48 - box.y - box.height), { steps: 10 });
  await page.mouse.up();
}

const reset = () => page.evaluate(() => Object.assign(window.__bench, { sent: [], frames: [], painted: [] }));
const seen = () => page.evaluate(() => window.__bench);

export async function setup() {
  if (!BENCH_STATE) throw new Error("BENCH_STATE: a Playwright storage state of a signed-in session");
  browser = await chromium.launch();
  const viewport = BENCH_CLIP ? { width: 1920, height: 1080 } : { width: 1280, height: 800 };
  const context = await browser.newContext({ viewport, storageState: BENCH_STATE });
  await context.addInitScript(watch);
  page = await context.newPage();
  await page.goto(BENCH_URL);
  await page.getByTestId("taskbar").waitFor();
  await page.waitForFunction(() => window.__bench.session !== null);
  await sleep(2000);
  if ((await page.locator("[data-window-id]").count()) > 0) throw new Error("close every window of the desktop first");
  await page.getByRole("button", { name: /^start$/i }).click();
  await sleep(800);
  await page.keyboard.type("Files");
  await sleep(800);
  await page.keyboard.press("Enter");
  files = page.locator("[data-window-id]").first();
  await files.waitFor();
  await sleep(1000);
  await snap("Left");
  app = await launch("org.xfce.mousepad");
  await snap("Right");
  await sleep(1000);
  if (!BENCH_CLIP) return;
  clip = await launch("mpv", BENCH_CLIP);
  await putLow(frameOf(clip));
  await sleep(2000);
  await reset();
  await sleep(CLIP_AT_REST_MS);
  atRest = ((await seen()).frames.filter((f) => f.id === clip).length * 1000) / CLIP_AT_REST_MS;
}

/** One drag to the next stop. The time from the pointer's last move to the app's picture in its last size, on the screen. */
export async function run() {
  const box = await files.boundingBox();
  const from = { x: box.x + box.width - 2, y: box.y + 60 };
  const to = STOPS[stop++ % STOPS.length] * page.viewportSize().width;
  await page.mouse.move(from.x, from.y);
  await page.mouse.down();
  await reset();
  const begun = await page.evaluate(() => performance.timeOrigin + performance.now());
  const start = performance.now();
  for (let i = 1; i <= MOVES; i++) {
    await page.mouse.move(from.x + ((to - from.x) * i) / MOVES, from.y);
    if (i < MOVES) await sleep(Math.max(0, start + i * MOVE_MS - performance.now()));
  }
  if (BENCH_LET_GO) await page.mouse.up();
  await sleep(SETTLE_MS);
  if (!BENCH_LET_GO) await page.mouse.up();

  const { moved, sent, frames, painted, windows } = await seen();
  const own = (list) => list.filter((e) => e.id === app);
  const last = own(painted).at(-1);
  if (!last) throw new Error("the app drew no new size");
  const inside = await linuxWindow(app).evaluate((el) => el.clientWidth);
  if (windows[app].geometry.width !== inside) {
    throw new Error(`the picture ended ${windows[app].geometry.width} px wide in a window of ${inside}`);
  }
  const reading = {
    to: Math.round(to),
    moved,
    sent: own(sent).at(-1).at - moved,
    here: own(frames).find((f) => f.width === last.width).at - moved,
    painted: last.at - moved,
    clip: {
      ms: last.at - begun,
      pictures: frames.filter((f) => f.id === clip && f.at > begun && f.at <= last.at).length,
    },
  };
  readings.push(reading);
  const ms = (v) => v.toFixed(1);
  process.stderr.write(
    `edge at ${reading.to}: size sent ${ms(reading.sent)}, picture here ${ms(reading.here)}, painted ${ms(reading.painted)}\n`,
  );
  return reading.painted;
}

export async function teardown() {
  const median = (pick) => {
    const sorted = readings.map(pick).sort((a, b) => a - b);
    return sorted[Math.floor((sorted.length - 1) / 2)].toFixed(1);
  };
  process.stderr.write(
    `medians, the warmups too: size sent ${median((r) => r.sent)}, picture here ${median((r) => r.here)}, painted ${median((r) => r.painted)}\n`,
  );
  if (BENCH_CLIP) {
    const sum = (pick) => readings.reduce((total, r) => total + pick(r.clip), 0);
    const dragged = (sum((c) => c.pictures) * 1000) / sum((c) => c.ms);
    const lost = (rate) => `${rate.toFixed(1)} pictures a second, ${((1 - rate / CLIP_FPS) * 100).toFixed(1)}% lost`;
    process.stderr.write(`the clip at rest: ${lost(atRest)}\nthe clip beside the drag: ${lost(dragged)}\n`);
  }
  // A window left open would come back in the next run's desktop.
  for (let tries = 0; tries < 6 && (await page.locator("[data-window-id]").count()) > 0; tries++) {
    await page.keyboard.press("Control+w");
    await sleep(1000);
  }
  await browser.close();
}
