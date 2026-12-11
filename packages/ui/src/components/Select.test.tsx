// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { Select } from "./Select";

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

describe("Select (kit)", () => {
  it("its trigger is at least 44 px tall on a touch-only screen only", () => {
    act(() => root.render(<Select aria-label="Pick" value="a" options={[{ value: "a", label: "A" }]} />));
    const cls = (container.querySelector("button")?.getAttribute("class") ?? "").split(/\s+/);
    expect(cls).toContain(`${TOUCH}min-h-target`);
    expect(cls.filter((c) => /min-h-target/.test(c))).toHaveLength(1);
  });
});
