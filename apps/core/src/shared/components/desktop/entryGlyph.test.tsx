// @vitest-environment jsdom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { FileText, Folder } from "lucide-react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("../../../lib/axios", () => ({
  api: {
    get: () => Promise.resolve({ data: {} }),
    put: () => Promise.resolve({ data: {} }),
    delete: () => Promise.resolve({ data: null }),
  },
}));

import { useAppearanceStore } from "../../store/appearanceStore";
import { isPackIcon } from "../../lib/packIcon";
import { entryGlyph } from "./entryGlyph";
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let root: Root;
let host: HTMLDivElement;

const choose = (icons: "imbatranimos" | "fluent") =>
  act(() => {
    useAppearanceStore.setState({ icons, mode: "light" });
  });

beforeEach(() => {
  host = document.createElement("div");
  document.body.appendChild(host);
  root = createRoot(host);
});

afterEach(() => {
  act(() => root.unmount());
  host.remove();
  choose("imbatranimos");
});

/** As the desktop draws an icon that is no pack icon: 20 px, in the middle of the tile. */
function draw(kind: "folder" | "file", path: string): string {
  const Icon = entryGlyph(kind, path);
  act(() => root.render(<Icon size={20} strokeWidth={1.75} className="text-current" />));
  return host.innerHTML;
}

describe("a file or folder on the desktop", () => {
  it("is the line icon on the white tile with our own set, and asks for nothing", () => {
    const folder = draw("folder", "Desktop/Trip");
    act(() => root.render(<Folder size={20} strokeWidth={1.75} className="text-current" />));
    expect(folder).toBe(host.innerHTML);
    const pdf = draw("file", "Desktop/manual.pdf");
    act(() => root.render(<FileText size={20} strokeWidth={1.75} className="text-current" />));
    expect(pdf).toBe(host.innerHTML);
    expect(isPackIcon(entryGlyph("folder", "Desktop/Trip"))).toBe(false);
  });

  it("is the theme's picture at the tile's size, and the line icon until that is here", () => {
    choose("fluent");
    draw("file", "Desktop/manual.pdf");
    const asked = new URL(host.querySelector("img")!.src).searchParams;
    expect(Object.fromEntries(asked)).toEqual({
      theme: "Fluent-light",
      names: "application-pdf,x-office-document",
      size: "48",
      kind: "file",
    });
    expect(host.querySelectorAll("svg")).toHaveLength(1);

    act(() => void host.querySelector("img")!.dispatchEvent(new Event("load")));
    expect(host.querySelectorAll("svg")).toHaveLength(0);
    const img = host.querySelector("img[data-theme-icon]")!;
    expect([img.getAttribute("width"), img.getAttribute("height")]).toEqual(["40", "40"]);
  });

  it("is drawn at the size a list asks for, and asked for in the closest one up", () => {
    choose("fluent");
    const Icon = entryGlyph("file", "Desktop/ledger.xlsx", 28);
    act(() => root.render(<Icon size={16} />));
    expect(new URL(host.querySelector("img")!.src).searchParams.get("size")).toBe("32");
    act(() => void host.querySelector("img")!.dispatchEvent(new Event("load")));
    expect(host.querySelector("img")!.getAttribute("width")).toBe("28");
    // The desktop's own picture of the same file is another one, at its own size.
    expect(entryGlyph("file", "Desktop/ledger.xlsx")).not.toBe(Icon);
    draw("file", "Desktop/ledger.xlsx");
    expect(new URL(host.querySelector("img")!.src).searchParams.get("size")).toBe("48");
  });

  it("is one icon through every redraw, so its picture stays", () => {
    expect(entryGlyph("file", "Desktop/a.pdf")).toBe(entryGlyph("file", "Desktop/b.pdf"));
    expect(entryGlyph("file", "Desktop/a.pdf")).not.toBe(entryGlyph("file", "Desktop/a.zip"));
  });
});
