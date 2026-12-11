// @vitest-environment jsdom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("./api/authApi", async (importOriginal) => ({
  ...(await importOriginal<typeof import("./api/authApi")>()),
  localSignOut: vi.fn(() => Promise.resolve()),
}));

import { ScreenCover } from "./SessionScreens";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let container: HTMLDivElement;
let root: Root;

beforeEach(() => {
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
});

function button(name: string): HTMLButtonElement {
  const found = [...container.querySelectorAll("button")].find((b) => b.textContent === name);
  if (!found) throw new Error(`no "${name}" button`);
  return found;
}

describe("the screen cover on touch", () => {
  it("makes Uncover the same full-width primary button as Sign in", () => {
    const onDismiss = vi.fn();
    act(() => root.render(<ScreenCover onDismiss={onDismiss} />));
    const uncover = button("Uncover");
    expect(uncover.className).toContain("bg-primary");
    expect(uncover.className).toContain("h-[44px]");
    expect(uncover.className).toContain("phone:h-[48px]");
    expect(uncover.className).toContain("w-full");
    act(() => uncover.click());
    expect(onDismiss).toHaveBeenCalledOnce();
  });

  it("gives Log off instead a 44 px row on a touch-only screen", () => {
    act(() => root.render(<ScreenCover onDismiss={() => undefined} />));
    expect(button("Log off instead").className).toContain("touch:min-h-target");
  });
});
