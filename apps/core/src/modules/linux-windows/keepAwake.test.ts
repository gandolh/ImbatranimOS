// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { KeepAwake } from "./keepAwake";

/** A browser's Screen Wake Lock: it answers when told to, and takes every lock back when the page is hidden. */
class Browser {
  visible = true;
  /** The locks that the page asked for, in order, with whether it still holds each. */
  locks: { released: boolean; release: () => Promise<void> }[] = [];
  private waiting: (() => void)[] = [];

  request = (kind: string) => {
    expect(kind).toBe("screen");
    return new Promise((resolve, reject) => {
      this.waiting.push(() => {
        if (!this.visible) return reject(new DOMException("hidden", "NotAllowedError"));
        const lock = { released: false, release: () => Promise.resolve(void (lock.released = true)) };
        this.locks.push(lock);
        resolve(lock);
      });
    });
  };

  async answers(): Promise<void> {
    for (const answer of this.waiting.splice(0)) answer();
    await new Promise((r) => setTimeout(r));
  }

  shows(visible: boolean): void {
    this.visible = visible;
    if (!visible) for (const lock of this.locks) lock.released = true;
    document.dispatchEvent(new Event("visibilitychange"));
  }

  held = () => this.locks.filter((l) => !l.released).length;
}

let browser: Browser;
let screen: KeepAwake;

beforeEach(() => {
  browser = new Browser();
  screen = new KeepAwake();
  Object.defineProperty(navigator, "wakeLock", { configurable: true, value: { request: browser.request } });
  vi.spyOn(document, "visibilityState", "get").mockImplementation(() => (browser.visible ? "visible" : "hidden"));
});

afterEach(() => {
  screen.set(false);
  vi.restoreAllMocks();
  Reflect.deleteProperty(navigator, "wakeLock");
});

describe("a screen that a Linux app keeps on", () => {
  it("is held from the app's word to its next, once", async () => {
    await browser.answers();
    expect(browser.locks).toHaveLength(0);
    screen.set(true);
    screen.set(true);
    await browser.answers();
    expect(browser.locks).toHaveLength(1);
    expect(browser.held()).toBe(1);
    screen.set(false);
    expect(browser.held()).toBe(0);
  });

  it("is held again after the page was hidden, for as long as the app asks", async () => {
    screen.set(true);
    await browser.answers();
    browser.shows(false);
    await browser.answers();
    expect(browser.held()).toBe(0);
    browser.shows(true);
    await browser.answers();
    expect(browser.held()).toBe(1);
    browser.shows(false);
    screen.set(false);
    browser.shows(true);
    await browser.answers();
    expect(browser.locks).toHaveLength(2);
  });

  it("is let go when the browser answers after the app stopped", async () => {
    screen.set(true);
    screen.set(false);
    await browser.answers();
    expect(browser.locks).toHaveLength(1);
    expect(browser.held()).toBe(0);
  });

  it("is held once when the app stops and asks again before the browser answers", async () => {
    screen.set(true);
    screen.set(false);
    screen.set(true);
    await browser.answers();
    expect(browser.locks).toHaveLength(2);
    expect(browser.held()).toBe(1);
    screen.set(false);
    expect(browser.held()).toBe(0);
  });

  it("is held after the page was hidden and shown while the browser made up its mind", async () => {
    screen.set(true);
    browser.visible = false;
    await browser.answers();
    expect(browser.held()).toBe(0);
    browser.shows(true);
    await browser.answers();
    expect(browser.held()).toBe(1);
  });

  /** An error that nobody catches fails the run. */
  it("is let turn off in silence by a browser that has no such lock", async () => {
    Reflect.deleteProperty(navigator, "wakeLock");
    screen.set(true);
    browser.shows(false);
    browser.shows(true);
    await browser.answers();
    screen.set(false);
    expect(browser.locks).toHaveLength(0);
  });
});
