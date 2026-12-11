// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { SystemProvider, type SystemHandle } from "@imbatranim/ui";
import { Logs } from "./Logs";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
Element.prototype.getAnimations ??= () => [];
globalThis.ResizeObserver ??= class {
  observe() {}
  unobserve() {}
  disconnect() {}
} as unknown as typeof ResizeObserver;

let container: HTMLDivElement;
let root: Root;
let visible = true;
const listeners = new Set<() => void>();
const get = vi.fn(() => Promise.resolve({ data: { entries: [], nextCursor: null } }));

const system = {
  windowId: "logs",
  http: { get },
  window: { isVisible: () => visible, setTitle: () => undefined },
  on: (event: string, cb: () => void) => {
    if (event !== "visibility") return () => undefined;
    listeners.add(cb);
    return () => listeners.delete(cb);
  },
  notify: vi.fn(),
} as unknown as SystemHandle;

const advance = (ms: number) => act(async () => void (await vi.advanceTimersByTimeAsync(ms)));
async function setVisible(next: boolean) {
  visible = next;
  await act(async () => listeners.forEach((l) => l()));
}

async function mount() {
  root = createRoot(container);
  await act(async () => {
    root.render(
      <SystemProvider system={system}>
        <Logs />
      </SystemProvider>,
    );
  });
  await advance(300);
}

beforeEach(async () => {
  vi.useFakeTimers();
  get.mockClear();
  visible = true;
  listeners.clear();
  container = document.createElement("div");
  document.body.appendChild(container);
  await mount();
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
  vi.useRealTimers();
});

function followToggle(): HTMLElement {
  const found = [...container.querySelectorAll("button")].find((b) => b.textContent?.includes("Follow"));
  if (!found) throw new Error("no Follow toggle");
  return found;
}

describe("Logs' follow mode", () => {
  it("reads nothing while the window is hidden, and once at once when it shows", async () => {
    await act(async () => followToggle().click());
    const shown = get.mock.calls.length;
    await advance(3100);
    expect(get.mock.calls.length).toBeGreaterThan(shown);

    await setVisible(false);
    const hidden = get.mock.calls.length;
    await advance(10_000);
    expect(get.mock.calls.length).toBe(hidden);

    await setVisible(true);
    await advance(10);
    expect(get.mock.calls.length).toBe(hidden + 1);
  });
});

describe("Logs at a phone's width", () => {
  it("never wraps an entry's time, and lets the cell grow to it", async () => {
    // The list draws only the rows that fit its box, and jsdom gives every box a height of 0.
    vi.spyOn(HTMLElement.prototype, "offsetHeight", "get").mockReturnValue(400);
    vi.spyOn(HTMLElement.prototype, "offsetWidth", "get").mockReturnValue(390);
    get.mockResolvedValue({
      data: {
        entries: [{ t: "2026-12-11T20:42:31.000Z", level: "info", event: "session.start", source: "server" }],
        nextCursor: null,
      },
    } as never);
    act(() => root.unmount());
    await mount();
    const cell = container.querySelector("button[aria-expanded] .tabular-nums")!;
    expect(cell.classList).toContain("whitespace-nowrap");
    expect(cell.classList).toContain("min-w-[92px]");
    expect(cell.classList).not.toContain("w-[92px]");
    vi.restoreAllMocks();
    get.mockImplementation(() => Promise.resolve({ data: { entries: [], nextCursor: null } }));
  });

  it("draws the filter's focus ring on the rounded box, not on the input inside it", () => {
    const input = container.querySelector<HTMLInputElement>('input[aria-label="Filter the log"]')!;
    expect(input.className).not.toContain("ring");
    expect(input.parentElement!.classList).toContain("rounded-control");
    expect(input.parentElement!.classList).toContain("focus-within:ring-2");
    expect(input.parentElement!.classList).toContain("focus-within:ring-primary");
  });
});
