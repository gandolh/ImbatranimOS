// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { canFullScreen, enterFullScreen, isFullScreen, leaveFullScreen } from "./fullScreen";

// jsdom has no Fullscreen API and no navigator.keyboard: each test stands both up, the way a browser would.
let fullscreenElement: Element | null = null;
const requestFullscreen = vi.fn(() => {
  fullscreenElement = document.documentElement;
  document.dispatchEvent(new Event("fullscreenchange"));
  return Promise.resolve();
});
const exitFullscreen = vi.fn(() => {
  fullscreenElement = null;
  document.dispatchEvent(new Event("fullscreenchange"));
  return Promise.resolve();
});
const lock = vi.fn(() => Promise.resolve());
const unlock = vi.fn();

function stand(opts: { enabled: boolean; keyboard: boolean }) {
  Object.defineProperty(document, "fullscreenEnabled", { configurable: true, get: () => opts.enabled });
  Object.defineProperty(document, "fullscreenElement", { configurable: true, get: () => fullscreenElement });
  Object.defineProperty(document, "exitFullscreen", { configurable: true, value: exitFullscreen });
  Object.defineProperty(document.documentElement, "requestFullscreen", {
    configurable: true,
    value: requestFullscreen,
  });
  Object.defineProperty(navigator, "keyboard", {
    configurable: true,
    value: opts.keyboard ? { lock, unlock } : undefined,
  });
}

beforeEach(() => {
  fullscreenElement = null;
  vi.clearAllMocks();
});

afterEach(() => {
  for (const name of ["fullscreenEnabled", "fullscreenElement", "exitFullscreen"]) {
    Reflect.deleteProperty(document, name);
  }
  Reflect.deleteProperty(document.documentElement, "requestFullscreen");
  Reflect.deleteProperty(navigator, "keyboard");
});

describe("full screen with the keyboard held", () => {
  it("is offered only where the page may go full screen", () => {
    stand({ enabled: false, keyboard: true });
    expect(canFullScreen()).toBe(false);
    stand({ enabled: true, keyboard: true });
    expect(canFullScreen()).toBe(true);
  });

  it("goes full screen, then takes the keyboard lock where the browser has one", async () => {
    stand({ enabled: true, keyboard: true });
    await enterFullScreen();
    expect(requestFullscreen).toHaveBeenCalledTimes(1);
    expect(lock).toHaveBeenCalledTimes(1);
    expect(lock.mock.invocationCallOrder[0]).toBeGreaterThan(requestFullscreen.mock.invocationCallOrder[0]!);
    expect(isFullScreen()).toBe(true);
  });

  it("still goes full screen without the lock (Firefox, Safari) or when the lock is refused", async () => {
    stand({ enabled: true, keyboard: false });
    await enterFullScreen();
    expect(isFullScreen()).toBe(true);

    await leaveFullScreen();
    stand({ enabled: true, keyboard: true });
    lock.mockRejectedValueOnce(new Error("NotAllowedError"));
    await expect(enterFullScreen()).resolves.toBeUndefined();
    expect(isFullScreen()).toBe(true);
  });

  it("gives the keyboard back when full screen ends, by the menu or by the browser (Esc held)", async () => {
    stand({ enabled: true, keyboard: true });
    await enterFullScreen();
    await leaveFullScreen();
    expect(unlock).toHaveBeenCalled();
    expect(isFullScreen()).toBe(false);

    unlock.mockClear();
    await enterFullScreen();
    fullscreenElement = null;
    document.dispatchEvent(new Event("fullscreenchange"));
    expect(unlock).toHaveBeenCalledTimes(1);
  });
});
