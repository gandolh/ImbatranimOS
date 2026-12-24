// @vitest-environment jsdom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { TerminalIcon } from "@imbatranim/ui";

vi.mock("../../lib/axios", () => ({
  api: {
    get: () => Promise.resolve({ data: {} }),
    put: () => Promise.resolve({ data: {} }),
    delete: () => Promise.resolve({ data: null }),
  },
}));

import { useAppearanceStore } from "../../shared/store/appearanceStore";
import { isPackIcon } from "../../shared/lib/packIcon";
import { APP_REGISTRY } from "../../manifest";
import { themedIcon } from "./themeIcon";
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const Terminal = themedIcon(TerminalIcon, ["utilities-terminal", "terminal"]);

let root: Root;
let host: HTMLDivElement;

beforeEach(() => {
  useAppearanceStore.setState({ mode: "light", modePreference: "light", icons: "imbatranimos" });
  host = document.createElement("div");
  document.body.appendChild(host);
  root = createRoot(host);
});

afterEach(() => {
  act(() => root.unmount());
  host.remove();
  act(() => {
    useAppearanceStore.setState({ icons: "imbatranimos" });
  });
});

const choose = (icons: "imbatranimos" | "fluent" | "whitesur") =>
  act(() => useAppearanceStore.getState().setIcons(icons));
/** What a person sees: our drawing, or a theme's file by its address. Images that are still loading don't count. */
function seen(): string[] {
  return [...host.querySelectorAll("svg, img")]
    .filter((el) => (el as HTMLElement).style.display !== "none")
    .map((el) => (el.tagName === "IMG" ? (el.getAttribute("src") ?? "").replace(window.location.origin, "") : "ours"));
}
const loading = () => [...host.querySelectorAll("img")].filter((i) => i.style.display === "none");
const answer = (type: "load" | "error") => act(() => loading().forEach((i) => i.dispatchEvent(new Event(type))));

const LIGHT = "/api/linux-apps/theme-icon?theme=Fluent-light&names=utilities-terminal%2Cterminal";
const DARK = "/api/linux-apps/theme-icon?theme=Fluent-dark&names=utilities-terminal%2Cterminal";

describe("a built-in app's icon under an icon theme", () => {
  it("is our drawing, and asks for nothing, with our own set chosen", () => {
    act(() => root.render(<Terminal size={40} />));
    expect(seen()).toEqual(["ours"]);
    expect(host.querySelectorAll("img")).toHaveLength(0);
  });

  it("asks the theme for its names in order, shows ours while that loads, then the image at the same size", () => {
    act(() => root.render(<Terminal size={40} className="block" />));
    choose("fluent");
    expect(seen()).toEqual(["ours"]);
    expect(loading().map((i) => i.getAttribute("src")?.replace(window.location.origin, ""))).toEqual([LIGHT]);

    answer("load");
    expect(seen()).toEqual([LIGHT]);
    const img = host.querySelector("img")!;
    expect([img.getAttribute("width"), img.getAttribute("height"), img.className]).toEqual(["40", "40", "block"]);
    expect(img.hasAttribute("data-theme-icon")).toBe(true);
  });

  it("keeps our drawing when the theme has no such icon", () => {
    act(() => root.render(<Terminal size={40} />));
    choose("whitesur");
    answer("error");
    expect(seen()).toEqual(["ours"]);
    expect(host.querySelectorAll("img")).toHaveLength(0);
  });

  it("draws an image that already answered at once, wherever it is drawn next", () => {
    act(() => root.render(<Terminal size={40} />));
    choose("fluent");
    answer("load");
    act(() =>
      root.render(
        <span>
          <Terminal size={16} />
        </span>,
      ),
    );
    expect(seen()).toEqual([LIGHT]);
  });

  it("asks for the other variant when the mode changes, and keeps the picture until it is here", () => {
    act(() => root.render(<Terminal size={40} />));
    choose("fluent");
    answer("load");

    act(() => useAppearanceStore.getState().setMode("dark"));
    expect(seen()).toEqual([LIGHT]);
    expect(loading().map((i) => i.getAttribute("src")?.replace(window.location.origin, ""))).toEqual([DARK]);

    answer("load");
    expect(seen()).toEqual([DARK]);
  });

  it("goes back to our drawing with our own set, and asks the theme again when it is chosen again", () => {
    act(() => root.render(<Terminal size={40} />));
    choose("fluent");
    answer("error");
    choose("imbatranimos");
    expect(seen()).toEqual(["ours"]);
    expect(host.querySelectorAll("img")).toHaveLength(0);

    choose("fluent");
    expect(loading()).toHaveLength(1);
    answer("load");
    expect(seen()).toEqual([LIGHT]);
  });

  it("stays a pack icon for the desktop and Start, which draw it at the tile's full size", () => {
    expect(isPackIcon(Terminal)).toBe(true);
  });
});

describe("the app registry under an icon theme", () => {
  it("asks section 2's names for 14 apps, and never for Paint, Diff and Code Editor", () => {
    choose("fluent");
    const asked: Record<string, string | null> = {};
    for (const app of APP_REGISTRY) {
      const Icon = app.icon;
      act(() => root.render(<Icon key={app.id} size={24} />));
      const src = host.querySelector("img")?.getAttribute("src");
      asked[app.id] = src ? new URL(src).searchParams.get("names") : null;
      expect(host.querySelectorAll("svg"), app.id).toHaveLength(1);
    }
    expect(asked).toEqual({
      "sticky-notes": "accessories-notes,sticky-notes",
      browser: "web-browser,internet-web-browser",
      notepad: "accessories-text-editor,text-editor",
      settings: "preferences-system",
      terminal: "utilities-terminal,terminal",
      "file-manager": "system-file-manager,file-manager",
      "system-monitor": "utilities-system-monitor",
      "snipping-tool": "accessories-screenshot-tool,accessories-screenshot,applets-screenshooter",
      calculator: "accessories-calculator,calculator",
      clock: "accessories-clock,clock",
      calendar: "office-calendar,calendar",
      "image-viewer": "multimedia-photo-viewer,image-viewer",
      "media-player": "multimedia-video-player,multimedia-audio-player,video-player",
      "code-editor": null,
      diff: null,
      paint: null,
      logs: "utilities-log-viewer,logviewer",
    });
  });
});
