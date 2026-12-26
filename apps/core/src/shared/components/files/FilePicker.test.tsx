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
  "/files": [entry("Music", "directory"), entry("Work", "directory"), entry("rules.pdf"), entry("sums.xlsx")],
  "/files/recent": [{ id: 1, root: "home", path: "Work/old plan.md", appId: "notepad", lastOpened: "" }],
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
