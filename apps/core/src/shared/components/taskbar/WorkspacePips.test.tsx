// @vitest-environment jsdom
import { afterEach, beforeEach, expect, it } from "vitest";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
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
