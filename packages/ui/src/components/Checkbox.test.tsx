// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { Checkbox } from "./Checkbox";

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

const TOUCH = "[@media(hover:none)_and_(pointer:coarse)]:";

describe("Checkbox (kit)", () => {
  it("keeps its 16 px box with a mouse, and on a touch-only screen draws a 20 px box inside a 44 px hit area", () => {
    act(() => root.render(<Checkbox label="Remember" />));
    const cls = (container.querySelector('[role="checkbox"]')?.getAttribute("class") ?? "").split(/\s+/);
    expect(cls).toEqual(expect.arrayContaining(["h-4", "w-4"]));
    expect(cls).toEqual(expect.arrayContaining([`${TOUCH}size-[20px]`, `${TOUCH}before:size-target`]));
    expect(cls).toContain(`${TOUCH}before:absolute`);
  });
});
