// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { act, type ReactElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import * as PACK from ".";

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

function draw(element: ReactElement): SVGSVGElement {
  act(() => root.render(element));
  const svg = container.querySelector("svg");
  if (!svg) throw new Error("no svg drawn");
  return svg;
}

describe("the app icon pack", () => {
  it("has an icon for each of the 17 built-in apps", () => {
    expect(Object.keys(PACK)).toHaveLength(17);
  });

  for (const [name, Icon] of Object.entries(PACK)) {
    describe(`${name}`, () => {
      it("is drawn at the size core asks for, with core's class, and takes no stroke width from core", () => {
        const svg = draw(<Icon size={13} strokeWidth={1.75} className="text-primary" />);
        expect(svg.getAttribute("width")).toBe("13");
        expect(svg.getAttribute("height")).toBe("13");
        expect(svg.getAttribute("class")).toBe("text-primary");
        expect(svg.hasAttribute("stroke-width")).toBe(false);
        expect(svg.querySelector('[stroke-width="1.75"]')).toBeNull();
      });

      it("paints only with the pack's theme tokens, so the theme and the mode recolour it and the accent does not", () => {
        const svg = draw(<Icon size={24} />);
        const paints = [...svg.querySelectorAll("*")].flatMap((el) =>
          ["fill", "stroke"].map((a) => el.getAttribute(a)).filter((v): v is string => v !== null),
        );
        expect(paints.length).toBeGreaterThan(1);
        for (const paint of paints) expect(paint).toMatch(/^(var\(--k-icon-[a-z]+(-[a-z]+)?\)|none)$/);
      });

      it("draws its full tile first, in the colour it names, with the theme's corner on the svg", () => {
        const svg = draw(<Icon size={24} />);
        const tile = svg.firstElementChild;
        expect(tile?.tagName).toBe("rect");
        expect(tile?.getAttribute("width")).toBe("24");
        expect(tile?.getAttribute("height")).toBe("24");
        expect(tile?.hasAttribute("rx")).toBe(false);
        expect(tile?.getAttribute("fill")).toBe(Icon.tile);
        expect(svg.style.borderRadius).toBe("var(--k-icon-corner, 25%)");
      });

      it("draws nothing else in its tile's colour, so every mark sits on the figure", () => {
        const others = [...draw(<Icon size={24} />).querySelectorAll("*")].slice(1);
        for (const el of others) {
          expect(el.getAttribute("fill")).not.toBe(Icon.tile);
          expect(el.getAttribute("stroke")).not.toBe(Icon.tile);
        }
      });

      it("is 1.5 KB or less", () => {
        const bytes = new TextEncoder().encode(draw(<Icon size={24} />).outerHTML).length;
        expect(bytes).toBeLessThanOrEqual(1536);
      });

      it("is hidden from screen readers, since the app's name beside it labels it", () => {
        expect(draw(<Icon size={16} />).getAttribute("aria-hidden")).toBe("true");
      });
    });
  }
});
