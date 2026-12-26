// @vitest-environment jsdom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { QueryClientProvider } from "@tanstack/react-query";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const entry = (path: string, type: "file" | "directory" = "file") => ({
  name: path,
  path,
  type,
  size: 1,
  modifiedAt: "2026-12-01T10:00:00Z",
});
const ANSWERS: Record<string, unknown> = {
  "/files": [
    entry("Music", "directory"),
    entry("Work", "directory"),
    entry("draft.txt"),
    entry("rules.pdf"),
    entry("sums.xlsx"),
    entry("tax.pdf"),
  ],
  "/files/recent": [
    { id: 1, root: "home", path: "Work/old plan.md", appId: "notepad", lastOpened: "" },
    { id: 2, root: "notes", path: "ideas.md", appId: "notepad", lastOpened: "" },
  ],
};
vi.mock("../../../lib/axios", () => ({
  api: {
    get: (url: string) => Promise.resolve({ data: ANSWERS[url] ?? {} }),
    put: () => Promise.resolve({ data: {} }),
    delete: () => Promise.resolve({ data: null }),
  },
}));

import { queryClient } from "../../../lib/queryClient";
import { useAppearanceStore } from "../../store/appearanceStore";
import { FilePicker } from "./FilePicker";
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
Element.prototype.getAnimations ??= () => [];
globalThis.ResizeObserver ??= class {
  observe() {}
  unobserve() {}
  disconnect() {}
};

let host: HTMLDivElement;
let root: Root;

beforeEach(() => {
  host = document.createElement("div");
  document.body.appendChild(host);
  root = createRoot(host);
});

afterEach(() => {
  act(() => root.unmount());
  host.remove();
  queryClient.clear();
  act(() => {
    useAppearanceStore.setState({ icons: "imbatranimos" });
  });
});

const settle = async () => {
  for (let i = 0; i < 4; i++) await act(async () => new Promise((r) => setTimeout(r, 0)));
  act(() => host.querySelectorAll("img").forEach((img) => img.dispatchEvent(new Event("load"))));
};

async function open(icons: "imbatranimos" | "fluent", mode: "open" | "save" | "directory") {
  act(() => {
    useAppearanceStore.setState({ icons, mode: "light" });
  });
  act(() =>
    root.render(
      <QueryClientProvider client={queryClient}>
        <FilePicker mode={mode} onPick={() => {}} />
      </QueryClientProvider>,
    ),
  );
  await settle();
}

const button = (words: string) => [...host.querySelectorAll("button")].find((b) => b.textContent?.startsWith(words))!;

/** The picture in a row: the names asked of the theme and the size, or the line icon's name and size. */
function picture(name: string): string {
  const drawn = button(name).querySelector("img, svg")!;
  if (drawn.tagName !== "IMG")
    return `${/lucide-([a-z-]+)/.exec(drawn.getAttribute("class")!)![1]} ${drawn.getAttribute("width")}`;
  const asked = new URL((drawn as HTMLImageElement).src).searchParams;
  return `${asked.get("theme")} ${asked.get("names")} ${asked.get("size")} ${asked.get("kind")}`;
}

const ROWS = ["Music", "Work", "rules.pdf", "sums.xlsx"];

describe("the pictures in the file dialogs", () => {
  it.each(["open", "save"] as const)("are the chosen theme's, as in Files, in the %s dialog", async (mode) => {
    await open("fluent", mode);
    expect(ROWS.map(picture)).toEqual([
      "Fluent-light folder-music,folder,inode-directory 16 file",
      "Fluent-light folder,inode-directory 16 file",
      "Fluent-light application-pdf,x-office-document 16 file",
      "Fluent-light application-vnd.openxmlformats-officedocument.spreadsheetml.sheet,x-office-spreadsheet 16 file",
    ]);
  });

  it("are the theme's under Recent too", async () => {
    await open("fluent", "open");
    act(() => button("Recent").click());
    await settle();
    expect(picture("old plan.md")).toBe("Fluent-light text-markdown,text-x-generic 16 file");
  });

  it("are dimmed with the files that can't be chosen, where a folder is chosen", async () => {
    await open("fluent", "directory");
    const dimmed = (name: string) => button(name).querySelector("img")!.classList.contains("opacity-50");
    expect(ROWS.map(dimmed)).toEqual([false, false, true, true]);
  });

  it("are the two line icons with our own set, and nothing is asked for", async () => {
    await open("imbatranimos", "open");
    expect(ROWS.map(picture)).toEqual(["folder 12", "folder 12", "file 12", "file 12"]);
    expect(host.querySelector("img")).toBeNull();
  });
});

describe("choosing several files", () => {
  const realMatchMedia = window.matchMedia;
  let picked: { root: string; path: string }[][];

  beforeEach(() => {
    picked = [];
  });
  afterEach(() => {
    window.matchMedia = realMatchMedia;
  });

  async function show(multiple?: boolean, touchOnly = false) {
    window.matchMedia = ((media: string) => ({
      matches: touchOnly && media.includes("pointer: coarse"),
      media,
      addEventListener: () => {},
      removeEventListener: () => {},
    })) as unknown as typeof window.matchMedia;
    act(() =>
      root.render(
        <QueryClientProvider client={queryClient}>
          <FilePicker multiple={multiple} onPick={(choices) => picked.push(choices)} />
        </QueryClientProvider>,
      ),
    );
    await settle();
  }

  const click = (name: string, keys: MouseEventInit = {}) =>
    act(() => {
      button(name).dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true, ...keys }));
    });
  /** A finger held on a row, as Android's Chrome tells it: the menu's event, then the lift and a click. */
  const hold = (name: string) =>
    act(() => {
      const touch = (type: string) =>
        button(name).dispatchEvent(
          Object.assign(new MouseEvent(type, { bubbles: true, cancelable: true }), { pointerType: "touch" }),
        );
      for (const type of ["pointerdown", "contextmenu", "pointerup", "click"]) touch(type);
    });
  const chosen = () => [...host.querySelectorAll('[aria-pressed="true"]')].map((row) => row.textContent);
  const opens = () => [...host.querySelectorAll("button")].filter((b) => /^Open( |$)/.test(b.textContent ?? ""));
  const home = (...paths: string[]) => paths.map((path) => ({ root: "home", path }));

  it("takes one file, a file more with Ctrl and a range with Shift, and opens them in the list's order", async () => {
    await show(true);
    expect([opens()[0].textContent, opens()[0].disabled]).toEqual(["Open", true]);
    click("tax.pdf");
    click("sums.xlsx");
    expect([chosen(), opens()[0].textContent, opens()[0].disabled]).toEqual([["sums.xlsx"], "Open", false]);
    click("draft.txt", { ctrlKey: true });
    expect([chosen(), opens()[0].textContent]).toEqual([["draft.txt", "sums.xlsx"], "Open 2 files"]);
    click("draft.txt", { ctrlKey: true });
    expect(chosen()).toEqual(["sums.xlsx"]);
    click("rules.pdf");
    click("tax.pdf", { shiftKey: true });
    expect([chosen(), opens()[0].textContent]).toEqual([["rules.pdf", "sums.xlsx", "tax.pdf"], "Open 3 files"]);
    expect(picked).toEqual([]);
    act(() => opens()[0].click());
    expect(picked).toEqual([home("rules.pdf", "sums.xlsx", "tax.pdf")]);
  });

  it("opens the file that is double-clicked", async () => {
    await show(true);
    click("draft.txt");
    act(() => {
      button("rules.pdf").dispatchEvent(new MouseEvent("dblclick", { bubbles: true }));
    });
    expect(picked).toEqual([home("rules.pdf")]);
  });

  it("chooses with a held finger on a touch screen, and then with taps; a tap alone opens", async () => {
    await show(true, true);
    hold("draft.txt");
    expect([chosen(), picked]).toEqual([["draft.txt"], []]);
    click("rules.pdf");
    hold("tax.pdf");
    click("rules.pdf");
    expect([chosen(), opens()[0].textContent]).toEqual([["draft.txt", "tax.pdf"], "Open 2 files"]);
    click("draft.txt");
    click("tax.pdf");
    expect([chosen(), picked]).toEqual([[], []]);
    click("sums.xlsx");
    expect(picked).toEqual([home("sums.xlsx")]);
  });

  it("forgets what was chosen when it goes to another place", async () => {
    await show(true);
    click("draft.txt");
    click("Work");
    await settle();
    expect(chosen()).toEqual([]);
    click("draft.txt");
    click("Home");
    await settle();
    expect([chosen(), opens()[0].disabled]).toEqual([[], true]);
  });

  it("chooses among the recent files too, each in its own place", async () => {
    await show(true);
    click("Recent");
    await settle();
    click("old plan.md");
    click("ideas.md", { ctrlKey: true });
    act(() => opens()[0].click());
    expect(picked).toEqual([
      [
        { root: "home", path: "Work/old plan.md" },
        { root: "notes", path: "ideas.md" },
      ],
    ]);
  });

  it("is only there where it was asked for: else a click opens, and there is no button", async () => {
    await show();
    expect(opens()).toEqual([]);
    click("draft.txt", { ctrlKey: true });
    expect(picked).toEqual([home("draft.txt")]);
  });
});
