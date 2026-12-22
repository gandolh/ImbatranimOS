// @vitest-environment jsdom
import { describe, expect, it } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import * as KIT from ".";

// The kit's components were ported by hand from design/icon-pack/tools/pack.mjs, and the Linux icon themes are drawn
// from that file. This keeps the two drawing the same thing.
type Drawing = { id: string; name: string; hue: string; figure: () => string; detail: (hue: string) => string };

const PACK_FILE = new URL("../../../../design/icon-pack/tools/pack.mjs", import.meta.url).pathname;
const { ICONS } = (await import(/* @vite-ignore */ PACK_FILE)) as { ICONS: Drawing[] };

/** Each shape in paint order, as its tag and attributes. Numbers are compared by value: `.8` is `0.8`. */
function shapes(markup: string): string[] {
  const doc = new DOMParser().parseFromString(
    `<svg xmlns="http://www.w3.org/2000/svg">${markup}</svg>`,
    "image/svg+xml",
  );
  return [...doc.documentElement.querySelectorAll("*")].map((el) =>
    [
      el.tagName,
      ...[...el.attributes].map((a) => `${a.name}=${a.value.replace(/-?\d*\.?\d+/g, (n) => String(Number(n)))}`).sort(),
    ].join(" "),
  );
}

describe("the kit's icons and the pack's drawings", () => {
  const components = Object.entries(KIT);

  it("are the same 17 apps", () => {
    const kit = components.map(([name]) => name.replace(/Icon$/, "")).sort();
    expect(ICONS.map((icon) => icon.name.replaceAll(" ", "")).sort()).toEqual(kit);
    expect(kit).toHaveLength(17);
  });

  it.each(ICONS)("draw the same shapes for $name", (icon) => {
    const entry = components.find(([name]) => name === `${icon.name.replaceAll(" ", "")}Icon`);
    if (!entry) throw new Error(`no kit icon for ${icon.name}`);
    const [, Icon] = entry;
    const svg = renderToStaticMarkup(<Icon />);
    const inner = svg.slice(svg.indexOf(">") + 1, svg.lastIndexOf("</svg>"));
    const tile = `<rect width="24" height="24" fill="var(--k-icon-${icon.hue})"/>`;
    expect(shapes(inner)).toEqual(shapes(tile + icon.figure() + icon.detail(icon.hue)));
  });
});
