// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { keyboardUp, startKeyboardWatch } from "./keyboardUp";
import { taskbarHeight } from "../store/windowStore";

function setViewport(width: number, height: number) {
  Object.defineProperty(window, "innerWidth", { value: width, configurable: true });
  Object.defineProperty(window, "innerHeight", { value: height, configurable: true });
  window.dispatchEvent(new Event("resize"));
}

function stubTouchOnly(on: boolean) {
  window.matchMedia = ((query: string) => ({
    matches: on && query.includes("pointer: coarse"),
    media: query,
    addEventListener: () => {},
    removeEventListener: () => {},
  })) as unknown as typeof window.matchMedia;
}

const settle = () => vi.advanceTimersByTimeAsync(5);

let stop: () => void;
let field: HTMLInputElement;

beforeEach(() => {
  vi.useFakeTimers();
  stubTouchOnly(true);
  setViewport(390, 844);
  field = document.createElement("input");
  field.type = "text";
  document.body.append(field);
  stop = startKeyboardWatch();
});

afterEach(() => {
  stop();
  document.body.replaceChildren();
  vi.useRealTimers();
});

describe("keyboardUp", () => {
  it("turns on when an editable field is focused and the height drops by more than 150 px, off when focus leaves", async () => {
    expect(keyboardUp()).toBe(false);
    field.focus();
    await settle();
    expect(keyboardUp()).toBe(false);

    setViewport(390, 544);
    expect(keyboardUp()).toBe(true);
    expect(taskbarHeight()).toBe(0);

    field.blur();
    await settle();
    expect(keyboardUp()).toBe(false);
    expect(taskbarHeight()).toBe(56);
  });

  it("turns off when the height comes back even though the field keeps focus", async () => {
    field.focus();
    await settle();
    setViewport(390, 544);
    expect(keyboardUp()).toBe(true);

    setViewport(390, 844);
    expect(keyboardUp()).toBe(false);
  });

  it("stays off without a focused field, for a small drop, and on a screen with a mouse", async () => {
    setViewport(390, 544);
    expect(keyboardUp()).toBe(false);

    setViewport(390, 844);
    field.focus();
    await settle();
    setViewport(390, 700);
    expect(keyboardUp()).toBe(false);

    stubTouchOnly(false);
    setViewport(390, 544);
    expect(keyboardUp()).toBe(false);
  });

  it("does not count a focused button, and a turned screen is not a keyboard", async () => {
    const button = document.createElement("button");
    document.body.append(button);
    button.focus();
    await settle();
    setViewport(390, 544);
    expect(keyboardUp()).toBe(false);

    field.focus();
    await settle();
    setViewport(844, 390);
    expect(keyboardUp()).toBe(false);
  });

  it("tells its subscribers once per change", async () => {
    const { subscribeKeyboard } = await import("./keyboardUp");
    const seen = vi.fn();
    const off = subscribeKeyboard(seen);
    field.focus();
    await settle();
    setViewport(390, 544);
    setViewport(390, 540);
    expect(seen).toHaveBeenCalledTimes(1);
    field.blur();
    await settle();
    expect(seen).toHaveBeenCalledTimes(2);
    off();
  });
});
