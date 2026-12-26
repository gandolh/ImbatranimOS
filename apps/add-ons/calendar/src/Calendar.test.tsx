// @vitest-environment jsdom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import dayjs from "dayjs";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { SystemProvider, type SystemHandle } from "@imbatranim/ui";
import { Calendar } from "./Calendar";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
Element.prototype.getAnimations ??= () => [];
globalThis.ResizeObserver ??= class {
  observe() {}
  unobserve() {}
  disconnect() {}
};

let container: HTMLDivElement;
let root: Root;
let state: string | null;

const system = {
  windowId: "w1",
  http: { get: async () => ({ data: [], status: 200, headers: {} }) },
  window: {
    isFocused: () => true,
    savedState: () => state,
    saveState: (value: string | null) => void (state = value),
  },
  notify: () => "",
} as unknown as SystemHandle;

async function mount() {
  root = createRoot(container);
  await act(async () => {
    root.render(
      <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
        <SystemProvider system={system}>
          <Calendar windowId="w1" />
        </SystemProvider>
      </QueryClientProvider>,
    );
  });
}
const shown = () => container.textContent ?? "";
const press = (label: string) => {
  const button = [...container.querySelectorAll<HTMLElement>("button, [role=radio], [role=tab]")].find(
    (b) => b.textContent?.trim().toLowerCase() === label,
  );
  if (!button) throw new Error(`no button "${label}"`);
  act(() => button.click());
};

beforeEach(() => {
  container = document.createElement("div");
  document.body.appendChild(container);
  state = null;
});
afterEach(() => {
  act(() => root.unmount());
  container.remove();
});

describe("a Calendar window after a reload", () => {
  it("is at its date in its view", async () => {
    state = '{"view":"month","date":"2025-02-14"}';
    await mount();
    expect(shown()).toContain("February 2025");
    press("week");
    expect(shown()).toContain("Feb 9 to 15, 2025");
    act(() => root.unmount());
    await mount();
    expect(shown()).toContain("Feb 9 to 15, 2025");
  });

  it.each(["{", '{"view":"year","date":"2025-02-31"}', '{"view":4,"date":"tomorrow"}'])(
    "is a new window's, from the state %s",
    async (bad) => {
      state = bad;
      await mount();
      expect(shown()).toContain(dayjs().format("MMMM YYYY"));
    },
  );
});
