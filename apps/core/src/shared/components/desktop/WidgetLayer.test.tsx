// @vitest-environment jsdom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { AppConfig } from "../../../contract";
import { useWidgetStore } from "../../store/widgetStore";
import { WidgetLayer } from "./WidgetLayer";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const apps = vi.hoisted(() => [] as AppConfig[]);

vi.mock("../../registry/enabledApps", () => ({
  useEnabledApps: () => apps,
  getEnabledApps: () => apps,
  NON_DISABLEABLE: new Set<string>(),
}));

vi.mock("../../../system/WindowlessSystemProvider", () => ({
  WindowlessSystemProvider: ({ children }: { children: React.ReactNode }) => children,
}));

let container: HTMLDivElement;
let root: Root;

beforeEach(() => {
  apps.length = 0;
  apps.push({
    id: "clock",
    name: "Clock",
    widgets: [
      { id: "clock", name: "Clock", component: () => <span>12:00</span>, defaultSize: { width: 180, height: 76 } },
    ],
  } as unknown as AppConfig);
  useWidgetStore.setState({ placed: [{ key: "clock:clock", x: 24, y: 24 }] });
  container = document.createElement("div");
  document.body.append(container);
  root = createRoot(container);
  act(() => root.render(<WidgetLayer bounds={{ width: 390, height: 788 }} />));
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
});

function removeButton(): HTMLButtonElement {
  const button = container.querySelector<HTMLButtonElement>("button[aria-label='Remove the Clock widget']");
  if (!button) throw new Error("no Remove button");
  return button;
}

describe("a widget's Remove on a touch-only screen", () => {
  // jsdom evaluates no media query, so this checks the `touch:` variant is on the button; the walk by touch at
  // 390x844 and 768x1024 measures it and removes a widget with a tap.
  it("shows at rest and is 44 px", () => {
    expect(removeButton().className).toContain("touch:opacity-100");
    expect(removeButton().className).toContain("touch:size-[44px]");
  });

  it("removes the widget", () => {
    act(() => removeButton().click());
    expect(useWidgetStore.getState().placed).toEqual([]);
  });
});
