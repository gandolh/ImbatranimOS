// @vitest-environment jsdom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import type { FileChoice, PickSaveOptions } from "@imbatranim/ui";

type Entry = {
  name: string;
  path: string;
  type: "file" | "directory";
  size: number;
  modifiedAt: string;
};
const file = (path: string): Entry => ({
  name: path.split("/").pop()!,
  path,
  type: "file",
  size: 1,
  modifiedAt: "2026-11-03T10:00:00Z",
});
const folder = (path: string): Entry => ({ ...file(path), type: "directory" });

const FS: Record<string, Entry[]> = {
  "home::": [folder("Drawings"), file("notes.txt")],
  "home::Drawings": [file("Drawings/plan.dwg"), folder("Drawings/Old")],
  "home::Drawings/Old": [file("Drawings/Old/first.dwg")],
  "notes::": [file("todo.md")],
};

const { get, post } = vi.hoisted(() => ({
  post: vi.fn(async () => ({ data: undefined })),
  get: vi.fn(async (_url: string, config: { params: { root: string; path: string } }) => {
    const listing = FS[`${config.params.root}::${config.params.path}`];
    if (!listing) throw Object.assign(new Error("Request failed with status code 400"), { status: 400 });
    return { data: listing };
  }),
}));
vi.mock("../lib/axios", () => ({ api: { get, post } }));
vi.mock("../lib/recentFiles", () => ({
  useRecentFilesQuery: () => ({ data: [] }),
  recordRecentFile: vi.fn(),
  removeRecentFile: vi.fn(),
}));

import { createSystemHandle } from "./createSystemHandle";
import { FilePortalHost } from "./filePortal";
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
Element.prototype.getAnimations ??= () => [];

let container: HTMLDivElement;
let root: Root;

beforeAll(async () => {
  await import("../shared/components/files/FilePicker");
});

beforeEach(() => {
  get.mockClear();
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
  act(() => root.render(<FilePortalHost />));
});

afterEach(async () => {
  for (let i = 0; i < 10 && document.querySelector('[role="dialog"]'); i++) {
    act(() => {
      document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
    });
    await settle();
  }
  act(() => root.unmount());
  document.body.innerHTML = "";
});

const settle = () =>
  act(async () => {
    for (let i = 0; i < 5; i++) await new Promise((r) => setTimeout(r, 0));
  });

async function openSave(opts: PickSaveOptions = {}, appId = "cad"): Promise<{ pending: Promise<FileChoice | null> }> {
  const system = createSystemHandle(appId, null);
  let pending!: Promise<FileChoice | null>;
  act(() => {
    pending = system.fs.pickSave({ title: "Save as", ...opts });
  });
  await settle();
  return { pending };
}

function shown(): { at: string; names: string[] } {
  const crumb = [...document.querySelectorAll("span")].find((s) => s.textContent?.startsWith("/"));
  const names = [...document.querySelectorAll<HTMLButtonElement>('button[type="button"]')]
    .map((b) => b.textContent?.trim() ?? "")
    .filter((t) => t && !["Home", "Notes", "Save", "Select this folder", "×"].includes(t));
  return { at: crumb?.textContent ?? "?", names };
}

const askedFor = () => get.mock.calls.map(([, c]) => `${c.params.root}::${c.params.path}`);

describe("startIn on the file dialogs", () => {
  it("opens in the folder it names", async () => {
    await openSave({ startIn: { root: "home", path: "Drawings" } });
    expect(shown()).toEqual({ at: "/Drawings", names: ["Old", "plan.dwg"] });
    expect(askedFor()).toEqual(["home::Drawings"]);
  });

  it("opens in the folder holding the file it names", async () => {
    await openSave({ startIn: { root: "home", path: "Drawings/plan.dwg" } });
    expect(shown().at).toBe("/Drawings");
  });

  it("opens in another root it offers", async () => {
    await openSave({ startIn: { root: "notes", path: "" } });
    expect(shown()).toEqual({ at: "/", names: ["todo.md"] });
  });

  it.each([
    ["a root the dialog does not offer", { root: "etc", path: "" }],
    ["a folder that no longer exists", { root: "home", path: "Gone" }],
    ["a file that no longer exists", { root: "home", path: "Drawings/gone.dwg" }],
    ["a path the jail refuses", { root: "home", path: "secret" }],
    ["a path that climbs out of its root", { root: "home", path: "Drawings/../../etc" }],
  ])("opens at the home root for %s, without an error", async (_, startIn) => {
    await openSave({ startIn });
    expect(shown()).toEqual({ at: "/", names: ["Drawings", "notes.txt"] });
    expect(document.body.textContent).not.toContain("Could not read that folder");
    expect(askedFor().some((p) => p.includes(".."))).toBe(false);
  });

  it("opens at the home root without it, as before", async () => {
    await openSave();
    expect(shown().at).toBe("/");
    expect(askedFor()).toEqual(["home::"]);
  });

  it("saves into the folder it opened in, and the user can still walk away from it", async () => {
    const { pending } = await openSave({
      startIn: { root: "home", path: "Drawings/plan.dwg" },
      suggestedName: "plan.dxf",
    });
    const up = document.querySelector<HTMLButtonElement>('button[aria-label="Up one folder"]')!;
    expect(up.disabled).toBe(false);
    act(() => [...document.querySelectorAll("button")].find((b) => b.textContent === "Save")!.click());
    await expect(pending).resolves.toEqual({ root: "home", path: "Drawings/plan.dxf" });
    expect(post).toHaveBeenCalledWith(
      "/files/grants",
      expect.objectContaining({
        appId: "cad",
        root: "home",
        path: "Drawings/plan.dxf",
        expect: "file",
      }),
    );
    const calls = post.mock.calls as unknown as [string, Record<string, unknown>][];
    expect(calls.find(([url]) => url === "/files/grants")![1]).not.toHaveProperty("withFolder");
    expect(calls.find(([url]) => url === "/files/grants")![1]).not.toHaveProperty("withAssets");
  });

  it("a pick comes with its folder and assets folder for an app that declares them", async () => {
    const { pending } = await openSave(
      { startIn: { root: "home", path: "Drawings/plan.dwg" }, suggestedName: "plan.md" },
      "notepad",
    );
    act(() => [...document.querySelectorAll("button")].find((b) => b.textContent === "Save")!.click());
    await expect(pending).resolves.toEqual({ root: "home", path: "Drawings/plan.md" });
    expect(post).toHaveBeenCalledWith(
      "/files/grants",
      expect.objectContaining({
        appId: "notepad",
        path: "Drawings/plan.md",
        withFolder: true,
        withAssets: true,
      }),
    );
  });

  it("pickOpen takes it too", async () => {
    const system = createSystemHandle("cad", null);
    act(() => {
      void system.fs.pickOpen({ startIn: { root: "home", path: "Drawings/Old" } });
    });
    await settle();
    expect(shown().at).toBe("/Drawings/Old");
  });
});

describe("startIn on the folder chooser", () => {
  async function openFolder(
    opts: Parameters<ReturnType<typeof createSystemHandle>["fs"]["pickDirectory"]>[0] = {},
  ): Promise<{ pending: Promise<FileChoice | null> }> {
    const system = createSystemHandle("file-manager", null);
    let pending!: Promise<FileChoice | null>;
    act(() => {
      pending = system.fs.pickDirectory({ title: "Extract to", ...opts });
    });
    await settle();
    return { pending };
  }

  it("opens in the folder it names, and picks it", async () => {
    const { pending } = await openFolder({ startIn: { root: "home", path: "Drawings" } });
    expect(shown()).toEqual({ at: "/Drawings", names: ["Old", "plan.dwg"] });
    expect(askedFor()).toEqual(["home::Drawings"]);
    act(() => [...document.querySelectorAll("button")].find((b) => b.textContent === "Select this folder")!.click());
    await expect(pending).resolves.toEqual({ root: "home", path: "Drawings" });
  });

  it("opens in the folder holding the file it names", async () => {
    await openFolder({ startIn: { root: "home", path: "Drawings/Old/first.dwg" } });
    expect(shown().at).toBe("/Drawings/Old");
  });

  it.each([
    ["a root the chooser does not offer", { root: "etc", path: "" }],
    ["a folder it cannot list", { root: "home", path: "secret" }],
    ["a path that climbs out of its root", { root: "home", path: "../.." }],
  ])("opens where it always did for %s", async (_, startIn) => {
    await openFolder({ startIn });
    expect(shown()).toEqual({ at: "/", names: ["Drawings", "notes.txt"] });
    expect(askedFor().some((p) => p.includes(".."))).toBe(false);
  });

  it("opens where it always did without one", async () => {
    await openFolder();
    expect(shown().at).toBe("/");
    expect(askedFor()).toEqual(["home::"]);
  });
});

describe("the dialog on a small screen", () => {
  const realMatchMedia = window.matchMedia;
  afterEach(() => {
    window.matchMedia = realMatchMedia;
  });
  function screenIs(width: number, touchOnly: boolean) {
    window.matchMedia = ((query: string) => {
      const max = /max-width:\s*(\d+)px/.exec(query);
      const matches = max ? width <= Number(max[1]) : touchOnly && query.includes("pointer: coarse");
      return {
        matches,
        media: query,
        addEventListener: () => {},
        removeEventListener: () => {},
      } as unknown as MediaQueryList;
    }) as typeof window.matchMedia;
  }
  const picker = () => document.querySelector<HTMLElement>("[data-file-picker]")!;

  it("fills the screen under 600 px, places above the list and the name field at the foot", async () => {
    screenIs(390, true);
    await openSave({ suggestedName: "a.txt" });
    expect(picker().dataset.layout).toBe("phone");
    const places = [...picker().querySelectorAll("button")].find((b) => b.textContent === "Home")!;
    const row = [...picker().querySelectorAll("button")].find((b) => b.textContent === "Drawings")!;
    const field = picker().querySelector("input")!;
    expect(places.compareDocumentPosition(row) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(row.compareDocumentPosition(field) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it("keeps the window box from 600 px up", async () => {
    screenIs(1280, false);
    await openSave();
    expect(picker().dataset.layout).toBe("window");
    expect(picker().dataset.touch).toBe("false");
  });

  it("makes the controls 44 px on a touch-only screen", async () => {
    screenIs(768, true);
    await openSave({ suggestedName: "a.txt" });
    expect(picker().dataset.layout).toBe("window");
    expect(picker().dataset.touch).toBe("true");
    const sized = [...picker().querySelectorAll<HTMLElement>("button, input")].filter((el) => !el.closest("label"));
    expect(sized.length).toBeGreaterThan(5);
    for (const el of sized)
      expect(el.className, el.textContent || el.getAttribute("aria-label") || "").toContain("h-target");
  });
});
