// @vitest-environment jsdom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const DEEP = `projects/${"a-folder-with-a-long-name/".repeat(7)}quarterly-revenue-forecast.md`;

vi.mock("../commands/coreSources", () => ({}));
vi.mock("../commands/CommandSourcesRegistry", () => ({
  searchAllSources: vi.fn(() =>
    Promise.resolve([
      { id: "file:deep", label: "quarterly-revenue-forecast.md", subtitle: DEEP, group: "Files" },
      { id: "app:calc", label: "Calculator", group: "Apps" },
    ]),
  ),
  activateItem: vi.fn(),
}));

import { CommandPalette } from "./CommandPalette";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let container: HTMLDivElement;
let root: Root;

beforeEach(() => {
  vi.useFakeTimers();
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
  vi.useRealTimers();
});

async function openPalette(): Promise<HTMLElement> {
  act(() => root.render(<CommandPalette open onClose={() => undefined} />));
  await act(async () => {
    await vi.advanceTimersByTimeAsync(100);
  });
  const dialog = document.querySelector<HTMLElement>('[aria-label="Command palette"]');
  if (!dialog) throw new Error("the palette did not open");
  return dialog;
}

function option(dialog: HTMLElement, label: string): HTMLElement {
  const found = [...dialog.querySelectorAll<HTMLElement>('[role="option"]')].find((o) =>
    o.textContent.startsWith(label),
  );
  if (!found) throw new Error(`no "${label}" result`);
  return found;
}

describe("the palette on touch", () => {
  it("ends a long path with an ellipsis in its row", async () => {
    const dialog = await openPalette();
    const [name, path] = option(dialog, "quarterly-revenue-forecast.md").querySelectorAll("span");
    expect(path.textContent).toBe(DEEP);
    expect(path.className).toContain("truncate");
    expect(path.title).toBe(DEEP);
    expect(name.className).toContain("truncate");
  });

  it("makes every result row 44 px on a touch-only screen", async () => {
    const dialog = await openPalette();
    for (const label of ["quarterly-revenue-forecast.md", "Calculator"]) {
      expect(option(dialog, label).className).toContain("touch:min-h-target");
    }
  });

  it("gives the field its band's full height, 44 px on a touch-only screen", async () => {
    const dialog = await openPalette();
    const field = dialog.querySelector("input");
    if (!field?.parentElement) throw new Error("no field");
    expect(field.parentElement.className).toContain("items-stretch");
    expect(field.parentElement.className).not.toMatch(/\bpy-/);
    expect(field.className).toContain("touch:min-h-target");
  });
});
