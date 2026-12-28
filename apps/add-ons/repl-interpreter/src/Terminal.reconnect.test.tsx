// @vitest-environment jsdom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { SystemProvider, type SystemHandle } from "@imbatranim/ui";
import { Terminal } from "./Terminal";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

/** The server's end of the connection, held by hand. */
class FakeSocket {
  static readonly OPEN = 1;
  static all: FakeSocket[] = [];
  readyState = 0;
  onopen: (() => void) | null = null;
  onclose: ((ev: { code: number; reason: string; wasClean: boolean }) => void) | null = null;
  readonly url: string;
  constructor(url: string) {
    this.url = url;
    FakeSocket.all.push(this);
  }
  send() {}
  close() {}
  open() {
    this.readyState = 1;
    this.onopen?.();
  }
  end(code: number, reason: string) {
    this.readyState = 3;
    this.onclose?.({ code, reason, wasClean: true });
  }
}

const last = () => {
  const socket = FakeSocket.all.at(-1);
  if (!socket) throw new Error("no socket");
  return socket;
};

let kept: string | null;
let container: HTMLDivElement;
let root: Root;

const system = {
  windowId: "w1",
  notify: () => undefined,
  intents: { consume: () => undefined, openApp: () => "w2" },
  window: {
    isFocused: () => true,
    onCloseRequest: () => () => undefined,
    savedState: () => kept,
    saveState: (state: string | null) => {
      kept = state;
    },
    setTitle: () => undefined,
  },
  shortcuts: { document: () => () => undefined },
  appearance: { get: () => ({ theme: "light", accent: "blue" }), subscribe: () => () => undefined },
  on: () => () => undefined,
} as unknown as SystemHandle;

beforeEach(async () => {
  kept = null;
  FakeSocket.all = [];
  vi.stubGlobal("WebSocket", FakeSocket);
  vi.stubGlobal(
    "ResizeObserver",
    class {
      observe() {}
      disconnect() {}
    },
  );
  vi.stubGlobal("matchMedia", () => ({
    matches: false,
    addEventListener: () => undefined,
    removeEventListener: () => undefined,
    addListener: () => undefined,
    removeListener: () => undefined,
  }));
  vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(null);
  container = document.body.appendChild(document.createElement("div"));
  root = createRoot(container);
  await act(async () => {
    root.render(
      <SystemProvider system={system}>
        <Terminal windowId="w1" />
      </SystemProvider>,
    );
  });
  act(() => last().open());
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

const reconnect = () => [...container.querySelectorAll("button")].find((b) => b.textContent === "Reconnect");

describe("the Reconnect button", () => {
  it("isn't there while the shell answers", () => {
    expect(reconnect()).toBeUndefined();
  });

  it("stands beside the sentence after an ended sign-in, and asks for the same shell", () => {
    const token = kept;
    act(() => last().end(4401, "session-revoked"));
    expect(container.textContent).toContain("Session ended. Press Reconnect to come back to this shell.");
    act(() => reconnect()?.click());
    expect(FakeSocket.all).toHaveLength(2);
    expect(new URL(last().url).searchParams.get("resume")).toBe(token);
  });

  it.each([
    [1000, "pty-exit", "Shell exited."],
    [1000, "closed", "Connection closed."],
    [1011, "spawn-failed", "The shell could not be started."],
  ])("is there after every other close that isn't tried again: %i %s", (code, reason, sentence) => {
    act(() => last().end(code, reason));
    expect(container.textContent).toContain(sentence);
    expect(reconnect()).toBeDefined();
  });
});
