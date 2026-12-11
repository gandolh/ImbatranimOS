// @vitest-environment jsdom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { TOUCH_ONLY, useTouchOnly } from "./useTouchOnly";
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

function Probe() {
  return <p>{useTouchOnly() ? "touch" : "pointer"}</p>;
}

describe("useTouchOnly", () => {
  const original = window.matchMedia;
  let host: HTMLDivElement;
  let root: Root;
  let touch: boolean;
  let listeners: Set<() => void>;

  function stubScreen(initial: boolean) {
    touch = initial;
    listeners = new Set();
    window.matchMedia = ((query: string) => ({
      get matches() {
        return touch && query === TOUCH_ONLY;
      },
      addEventListener: (_: string, fn: () => void) => listeners.add(fn),
      removeEventListener: (_: string, fn: () => void) => listeners.delete(fn),
    })) as unknown as typeof window.matchMedia;
  }

  function mount() {
    act(() => root.render(<Probe />));
    return host.textContent;
  }

  beforeEach(() => {
    host = document.createElement("div");
    document.body.append(host);
    root = createRoot(host);
  });

  afterEach(() => {
    act(() => root.unmount());
    host.remove();
    window.matchMedia = original;
  });

  it("is true where the screen is touch-only", () => {
    stubScreen(true);
    expect(mount()).toBe("touch");
  });

  it("is false where a mouse is the primary pointer", () => {
    stubScreen(false);
    expect(mount()).toBe("pointer");
  });

  it("redraws when the query changes", () => {
    stubScreen(false);
    mount();
    touch = true;
    act(() => listeners.forEach((fn) => fn()));
    expect(host.textContent).toBe("touch");
  });

  it("stops listening when it unmounts", () => {
    stubScreen(true);
    mount();
    expect(listeners.size).toBe(1);
    act(() => root.unmount());
    expect(listeners.size).toBe(0);
    root = createRoot(host);
  });

  it("is false where matchMedia is missing", () => {
    (window as { matchMedia?: unknown }).matchMedia = undefined;
    expect(mount()).toBe("pointer");
  });
});
