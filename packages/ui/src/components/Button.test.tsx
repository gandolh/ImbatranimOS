// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { Button } from "./Button";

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

const classes = (el: Element | null | undefined) => (el?.getAttribute("class") ?? "").split(/\s+/);
const TOUCH = "[@media(hover:none)_and_(pointer:coarse)]:";

describe("Button (kit)", () => {
  it("an app's icon button keeps its own size and takes a 44 px floor both ways on a touch-only screen", () => {
    act(() =>
      root.render(
        <Button size="sm" variant="ghost" className="h-5 w-5 p-0" aria-label="Back">
          <svg />
        </Button>,
      ),
    );
    const button = classes(container.querySelector("button"));
    expect(button).toEqual(expect.arrayContaining(["h-5", "w-5", "p-0"]));
    expect(button).toEqual(
      expect.arrayContaining([`${TOUCH}min-h-target`, `${TOUCH}min-w-target`, `${TOUCH}justify-center`]),
    );
  });

  it.each(["sm", "md"] as const)(
    "a %s text button takes only the height floor, and only on a touch-only screen",
    (size) => {
      act(() => root.render(<Button size={size}>Save</Button>));
      const button = classes(container.querySelector("button"));
      expect(button).toContain(`${TOUCH}min-h-target`);
      expect(button.filter((c) => /min-[hw]-target|justify-center/.test(c))).toEqual([`${TOUCH}min-h-target`]);
    },
  );

  it("an icon key that sets its own min width, as an equal-width key row does, keeps it", () => {
    act(() =>
      root.render(
        <Button className="min-w-0 flex-1 px-0" aria-label="Left">
          <svg />
        </Button>,
      ),
    );
    const button = classes(container.querySelector("button"));
    expect(button).toEqual(expect.arrayContaining(["min-w-0", `${TOUCH}min-h-target`]));
    expect(button).not.toContain(`${TOUCH}min-w-target`);
  });
});
