// @vitest-environment jsdom
import { afterEach, beforeEach, expect, it } from "vitest";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { useWindowStore, type WindowInstance } from "../../store/windowStore";
import { WorkspacePips } from "./WorkspacePips";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let container: HTMLDivElement;
let root: Root;
beforeEach(() => {
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
  act(() => root.render(<WorkspacePips />));
});
afterEach(() => {
  act(() => root.unmount());
  container.remove();
});

/** jsdom applies no media query, so this reads which screens each form is drawn on from its variants. */
it("shows the four pips on a mouse screen and the one button on a phone or a touch-only screen", () => {
  const pips = container.querySelector<HTMLElement>('[role="group"][aria-label="Workspaces"]')!;
  const button = container.querySelector<HTMLElement>('[aria-label="Workspace 1 of 4"]')!;
  expect([...pips.classList]).toEqual(expect.arrayContaining(["flex", "phone:hidden", "touch:hidden"]));
  expect([...button.classList]).toEqual(expect.arrayContaining(["hidden", "phone:flex", "touch:flex"]));
});

it("marks the workspace where a window asks for attention, until it is on the screen", async () => {
  const pip = (id: number) => container.querySelector<HTMLElement>(`[title="Workspace ${id} (Ctrl+${id})"]`)!;
  const one = container.querySelector<HTMLElement>('[aria-haspopup="menu"]')!;
  const win = (id: string, workspaceId: 1 | 2, attention: boolean, zIndex: number): WindowInstance => ({
    id,
    appId: "linux:gimp",
    title: id,
    workspaceId,
    isVisible: true,
    isMaximized: false,
    position: { x: 0, y: 0 },
    size: { width: 400, height: 300 },
    zIndex,
    attention,
  });
  act(() => useWindowStore.setState({ windows: [win("a", 1, true, 1), win("b", 1, false, 2), win("c", 2, true, 3)] }));
  expect(pip(1).getAttribute("aria-label")).toBe("Workspace 1, 2 windows");
  expect(pip(2).getAttribute("aria-label")).toBe("Workspace 2, 1 window, wants attention");
  expect(pip(2).className).toContain("motion-safe:animate-[task-attention");
  expect(one.getAttribute("aria-label")).toBe("Workspace 1 of 4, another wants attention");
  expect(one.className).toContain("motion-safe:animate-[task-attention");
  await act(async () => one.click());
  const rows = [...document.body.querySelectorAll('[role^="menuitem"]')].map((r) => r.textContent);
  expect(rows).toEqual([
    "Workspace 1, 2 windows",
    "Workspace 2, 1 window, wants attention",
    "Workspace 3, empty",
    "Workspace 4, empty",
  ]);

  act(() => pip(2).click());
  expect(pip(2).getAttribute("aria-label")).toBe("Workspace 2, 1 window");
  // The window behind on the first one was never looked at, and now nothing else shows it.
  expect(pip(1).getAttribute("aria-label")).toBe("Workspace 1, 2 windows, wants attention");
});
