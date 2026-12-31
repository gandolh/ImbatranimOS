/* global window -- the functions handed to page.evaluate and addInitScript run in the browser */
import { randomBytes } from "node:crypto";
import { createRequire } from "node:module";
import path from "node:path";
import { setTimeout as sleep } from "node:timers/promises";
import { root } from "./prepare.mjs";

const { chromium } = createRequire(path.join(root, "apps/core/package.json"))("@playwright/test");

const ENCODINGS = { 1: "deflate", 2: "webp", 3: "jpeg", 4: "vp8", 5: "copy" };

function hookSocket() {
  const bench = (window.__bench = { session: null, windows: {}, frames: [], keys: [] });
  const Original = window.WebSocket;
  const onFrame = (at, buffer) => {
    const view = new DataView(buffer);
    if (view.getUint8(0) !== 2) return;
    const encodings = [];
    let keyframe = false;
    let video = null;
    let right = 0;
    let offset = 15;
    for (let i = view.getUint16(13, true); i > 0; i--) {
      const encoding = view.getUint8(offset + 16);
      encodings.push(encoding);
      const rect = [0, 4, 8, 12].map((at) => view.getUint32(offset + at, true));
      right = Math.max(right, rect[0] + rect[2]);
      if (encoding === 4) {
        video = rect;
        keyframe ||= (view.getUint8(offset + 21) & 1) === 0;
      }
      offset += 21 + view.getUint32(offset + 17, true);
    }
    const [toplevel, width] = [view.getUint32(1, true), view.getUint32(5, true)];
    bench.frames.push({ at, toplevel, width, bytes: buffer.byteLength, encodings, keyframe, video, right });
  };
  const onText = (message) => {
    if (message.type === "toplevel_created" || message.type === "toplevel_updated") {
      bench.windows[message.toplevel] = { app: message.app_id, title: message.title };
    } else if (message.type === "toplevel_destroyed") {
      delete bench.windows[message.toplevel];
    }
  };
  window.WebSocket = class extends Original {
    constructor(...args) {
      super(...args);
      const url = new URL(String(args[0]), window.location.href);
      if (!url.pathname.endsWith("/wayland")) return;
      bench.session = url.searchParams.get("session");
      this.addEventListener("message", (event) => {
        const at = performance.now();
        if (typeof event.data === "string") onText(JSON.parse(event.data));
        else onFrame(at, event.data);
      });
    }
  };
  window.addEventListener("keydown", () => bench.keys.push(performance.now()), true);
}

export async function paced(count, gapMs, act) {
  const start = performance.now();
  for (let i = 0; i < count; i++) {
    await act(i);
    await sleep(Math.max(0, start + (i + 1) * gapMs - performance.now()));
  }
}

export class Tab {
  #browser;
  #page;
  #cdp;

  async open(url) {
    this.#browser = await chromium.launch();
    this.#cdp = await this.#browser.newBrowserCDPSession();
    const context = await this.#browser.newContext({ viewport: { width: 1920, height: 1080 }, baseURL: url });
    await context.addInitScript(hookSocket);
    const password = randomBytes(18).toString("base64url");
    const ask = (step, data) => context.request.post(`/api/identity/local/${step}`, { data });
    for (let tries = 0; ; tries++) {
      const answer = await ask("setup", { username: "bench", password }).catch(() => null);
      if (answer?.ok()) break;
      if (tries === 60)
        throw new Error(`the backend didn't take the first account (${answer?.status() ?? "no answer"})`);
      await sleep(500);
    }
    const signIn = await ask("sign-in", { password });
    if (!signIn.ok()) throw new Error(`the sign-in failed: ${signIn.status()}`);
    this.#page = await context.newPage();
    await this.#page.goto("/");
    await this.#page.getByTestId("taskbar").waitFor();
    await this.#page.waitForFunction(() => window.__bench.session !== null);
    return this.#page.evaluate(() => window.__bench.session);
  }

  /** The toplevel of the window once its title matches, of any app or of the one named. */
  async window(title, app = "", timeout = 60_000) {
    const found = await this.#page.waitForFunction(
      ([name, pattern]) => {
        const all = Object.entries(window.__bench.windows);
        return all.find(([, w]) => w.app.includes(name) && new RegExp(pattern).test(w.title))?.[0];
      },
      [app, title.source],
      { timeout },
    );
    return Number(await found.jsonValue());
  }

  /** A press inside a Linux window also gives it the keyboard. `x` counts from the left edge, or below 0 from the right. */
  async click(toplevel, x, y) {
    const box = await this.#page.locator(`[data-linux-toplevel-id="${toplevel}"]`).boundingBox();
    await this.#page.mouse.click(box.x + (x < 0 ? box.width : 0) + x, box.y + y);
  }

  /** Drags a window by the empty right end of its title bar, where a browser has no tabs. */
  async place(toplevel, x, y) {
    const frame = this.#page.locator("[data-window-id]").filter({
      has: this.#page.locator(`[data-linux-toplevel-id="${toplevel}"]`),
    });
    const box = await frame.boundingBox();
    const grab = { x: box.width - 200, y: 18 };
    await this.#page.mouse.move(box.x + grab.x, box.y + grab.y);
    await this.#page.mouse.down();
    await this.#page.mouse.move(box.x + grab.x + 20, box.y + grab.y + 20, { steps: 4 });
    await sleep(300);
    await this.#page.mouse.move(x + grab.x, y + grab.y, { steps: 8 });
    await this.#page.mouse.up();
    const now = await frame.boundingBox();
    if (Math.abs(now.x - x) + Math.abs(now.y - y) > 60) {
      throw new Error(`a window went to ${now.x}, ${now.y} instead of ${x}, ${y}`);
    }
  }

  press(key) {
    return this.#page.keyboard.press(key);
  }

  wheel(deltaY) {
    return this.#page.mouse.wheel(0, deltaY);
  }

  reset() {
    return this.#page.evaluate(() => {
      window.__bench.frames = [];
      window.__bench.keys = [];
    });
  }

  seen() {
    return this.#page.evaluate(() => {
      const { frames, keys, windows } = window.__bench;
      return { frames, keys, windows, now: performance.now() };
    });
  }

  /** CPU time so far, in milliseconds: the page's own process, and all of the browser's. */
  async cpu() {
    const { processInfo } = await this.#cdp.send("SystemInfo.getProcessInfo");
    const total = (list) => Math.round(list.reduce((sum, p) => sum + p.cpuTime * 1000, 0));
    return { page: total(processInfo.filter((p) => p.type === "renderer")), all: total(processInfo) };
  }

  async screenshot(file) {
    return this.#page.screenshot({ path: file });
  }

  close() {
    return this.#browser?.close();
  }
}

export { ENCODINGS };
