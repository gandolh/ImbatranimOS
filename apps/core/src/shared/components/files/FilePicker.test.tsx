// @vitest-environment jsdom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { QueryClientProvider } from "@tanstack/react-query";
import { AxiosError, type AxiosResponse } from "axios";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const entry = (path: string, type: "file" | "directory" = "file") => ({
  name: path.split("/").pop()!,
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
/** What the server answers for a folder, where a test says so. */
let folder: ((path: string, root?: string) => Promise<unknown>) | null = null;
vi.mock("../../../lib/axios", () => ({
  api: {
    get: async (url: string, config?: { params?: { path?: string; root?: string } }) => ({
      data:
        url === "/files" && folder
          ? await folder(config?.params?.path ?? "", config?.params?.root)
          : (ANSWERS[url] ?? {}),
    }),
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

describe("saving under a typed name", () => {
  const refusal = (status: number) =>
    new AxiosError("refused", undefined, undefined, undefined, { status } as AxiosResponse);
  const IN_WORK = { root: "home", path: "Work" };
  let disk: Record<string, unknown>;
  let picked: { root: string; path: string }[][];

  beforeEach(() => {
    picked = [];
    disk = {
      "": [entry("Garden 2027", "directory"), entry("Work", "directory"), entry("draft.txt")],
      "Garden 2027": [entry("Garden 2027/photos", "directory"), entry("Garden 2027/plan.txt")],
      "Garden 2027/photos": [],
      Work: [entry("Work/tax.txt")],
    };
    folder = async (path, root) => {
      const answer = disk[root === "home" ? path : `${root}:${path}`] ?? refusal(404);
      if (answer instanceof Error) throw answer;
      return answer;
    };
  });
  afterEach(() => {
    folder = null;
  });

  const field = () => host.querySelector<HTMLInputElement>('input[aria-label="File name"]')!;
  const type = (name: string) =>
    act(() => {
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(field(), name);
      field().dispatchEvent(new Event("input", { bubbles: true }));
    });
  const question = () => document.querySelector('[role="alertdialog"][data-open]');
  const words = () => question()?.textContent ?? "no question";
  const press = async (label: string) => {
    const place = question() ?? host;
    act(() => [...place.querySelectorAll("button")].find((b) => b.textContent === label)!.click());
    await settle();
  };

  async function show(startIn?: { root: string; path: string }) {
    act(() =>
      root.render(
        <QueryClientProvider client={queryClient}>
          <FilePicker mode="save" startIn={startIn} onPick={(choices) => picked.push(choices)} />
        </QueryClientProvider>,
      ),
    );
    await settle();
  }

  async function save(name: string) {
    type(name);
    await press("Save");
  }

  it("asks before it replaces a file in another folder, by the path as typed", async () => {
    await show();
    await save("Garden 2027/plan.txt");
    expect(words()).toContain("A file already exists at Garden 2027/plan.txt. Replace it?");
    await press("Cancel");
    expect([question(), picked, field().value]).toEqual([null, [], "Garden 2027/plan.txt"]);
    await press("Save");
    await press("Replace");
    expect(picked).toEqual([[{ root: "home", path: "Garden 2027/plan.txt" }]]);
  });

  it.each(["draft.txt", "./draft.txt"])("asks in today's words for a file in the folder shown: %s", async (name) => {
    await show();
    await save(name);
    expect(words()).toContain("Replace file?");
    expect(words()).toContain("A file named draft.txt already exists in this folder. Replace it?");
    await press("Replace");
    expect(picked).toEqual([[{ root: "home", path: "draft.txt" }]]);
  });

  it("asks for a file in another folder of Notes too", async () => {
    disk["notes:"] = [entry("old", "directory")];
    disk["notes:old"] = [entry("old/ideas.md")];
    await show({ root: "notes", path: "" });
    await save("old/ideas.md");
    expect(words()).toContain("A file already exists at old/ideas.md. Replace it?");
    await press("Replace");
    expect(picked).toEqual([[{ root: "notes", path: "old/ideas.md" }]]);
  });

  it("asks for a file that came after the folder was read", async () => {
    await show();
    disk[""] = [entry("new.txt")];
    await save("new.txt");
    expect([words(), picked]).toEqual([expect.stringContaining("A file named new.txt already exists"), []]);
  });

  it.each([
    ["draft.txt", "Work/draft.txt"],
    ["../Garden 2027/new.txt", "Work/../Garden 2027/new.txt"],
    ["Nowhere/tax.txt", "Work/Nowhere/tax.txt"],
    [" Nowhere//./deep/ tax.txt ", "Work/Nowhere/deep/ tax.txt"],
  ])("saves without a question where there is no such file: %s", async (name, path) => {
    disk["Work/../Garden 2027"] = disk["Garden 2027"];
    await show(IN_WORK);
    await save(name);
    expect([question(), picked]).toEqual([null, [[{ root: "home", path }]]]);
  });

  it("asks for a file that `..` leads to", async () => {
    disk["Work/.."] = disk[""];
    await show(IN_WORK);
    await save("../draft.txt");
    expect([words(), picked]).toEqual([expect.stringContaining("A file already exists at ../draft.txt."), []]);
  });

  it.each([
    ["the server fails", refusal(500)],
    ["the path leaves the home", refusal(400)],
    ["nothing answers", new AxiosError("Network Error")],
    ["the answer is no list of files", "<!doctype html>"],
  ])("saves nothing when the folder can't be read, and says so: %s", async (_why, answer) => {
    await show();
    disk["Garden 2027"] = answer;
    await save("Garden 2027/plan.txt");
    expect([question(), picked]).toEqual([null, []]);
    expect(host.textContent).toContain("Could not read that folder.");
    type("new.txt");
    expect(host.textContent).not.toContain("Could not read that folder.");
    expect(button("draft.txt")).toBeDefined();
    await press("Save");
    expect(picked).toEqual([[{ root: "home", path: "new.txt" }]]);
  });

  it.each([
    ["Garden 2027", "/Garden 2027", "plan.txt"],
    ["Garden 2027/", "/Garden 2027", "plan.txt"],
    ["Garden 2027/photos", "/Garden 2027/photos", "Nothing here"],
    ["Work/../Garden 2027", "/Garden 2027", "plan.txt"],
    ["./", "/", "draft.txt"],
  ])("opens a folder that is typed, and empties the name: %s", async (name, place, row) => {
    disk["Work/.."] = disk[""];
    await show();
    await save(name);
    expect([question(), picked, field().value]).toEqual([null, [], ""]);
    expect([...host.querySelectorAll("span")].map((s) => s.textContent)).toContain(place);
    expect(host.textContent).toContain(row);
  });

  it.each([
    ["", "..", "/", "draft.txt"],
    ["", "../", "/", "draft.txt"],
    ["", "Garden 2027/..", "/", "draft.txt"],
    ["Garden 2027/photos", "..", "/Garden 2027", "plan.txt"],
    ["Garden 2027/photos", "../", "/Garden 2027", "plan.txt"],
    ["Work", "Garden 2027/..", "/Work", "tax.txt"],
    ["Work", "../..", "/", "draft.txt"],
    ["Garden 2027/photos", "../..", "/", "draft.txt"],
  ])("opens the folder above for `..` at the end, typed in /%s: %s", async (from, name, place, row) => {
    await show({ root: "home", path: from });
    await save(name);
    expect([question(), picked, field().value]).toEqual([null, [], ""]);
    expect([...host.querySelectorAll("span")].map((s) => s.textContent)).toContain(place);
    expect(host.textContent).toContain(row);
    expect(host.querySelector('[role="alert"]')).toBeNull();
  });

  it.each(["Nowhere/x/..", "Nowhere/x/y/..", "draft.txt/x/.."])(
    "says that what `..` leads to isn't there, by the path as typed: %s",
    async (name) => {
      await show();
      await save(name);
      expect([question(), picked, field().value]).toEqual([null, [], name]);
      expect(host.querySelector('[role="alert"]')?.textContent).toBe(`There is no folder "${name}" here.`);
    },
  );

  it.each([
    ["New folder/", 'There is no folder "New folder" here.'],
    ["Garden 2027/New folder/", 'There is no folder "Garden 2027/New folder" here.'],
    ["New folder/.", 'There is no folder "New folder" here.'],
    ["readme.txt/", 'There is no folder "readme.txt" here.'],
  ])("says that a folder that is typed isn't there, and saves nothing: %s", async (name, sentence) => {
    disk[""] = [...(disk[""] as unknown[]), entry("readme.txt")];
    await show();
    await save(name);
    expect([question(), picked, field().value]).toEqual([null, [], name]);
    expect(host.querySelector('[role="alert"]')?.textContent).toBe(sentence);
    expect(document.getElementById(field().getAttribute("aria-describedby")!)?.textContent).toBe(sentence);
    expect(button("draft.txt")).toBeDefined();
    type("new.txt");
    expect(host.textContent).not.toContain("There is no folder");
    await press("Save");
    expect(picked).toEqual([[{ root: "home", path: "new.txt" }]]);
  });

  it("takes that sentence back when another folder is opened, and when the typed one is there now", async () => {
    await show();
    await save("New folder/");
    act(() => button("Work").click());
    await settle();
    expect(host.textContent).not.toContain("There is no folder");
    await press("Save");
    expect(host.textContent).toContain('There is no folder "New folder" here.');
    disk.Work = [entry("Work/New folder", "directory")];
    disk["Work/New folder"] = [];
    await press("Save");
    expect(host.textContent).not.toContain("There is no folder");
    expect([...host.querySelectorAll("span")].map((s) => s.textContent)).toContain("/Work/New folder");
    expect([picked, field().value]).toEqual([[], ""]);
  });

  describe("while the look at the folder takes its time", () => {
    let answers: (() => void)[];

    beforeEach(async () => {
      await show();
      answers = [];
      const read = folder!;
      folder = (path, root) =>
        new Promise((resolve, reject) => answers.push(() => void read(path, root).then(resolve, reject)));
    });
    const answer = async () => {
      answers.splice(0).forEach((a) => a());
      await settle();
    };

    it("picks once for two presses of Save", async () => {
      await save("Nowhere/new.txt");
      await press("Save");
      await answer();
      expect(picked).toEqual([[{ root: "home", path: "Nowhere/new.txt" }]]);
    });

    it.each([
      ["another name", () => type("other.txt")],
      ["a file that is clicked", () => act(() => button("draft.txt").click())],
      ["another place", () => act(() => button("Notes").click())],
      ["the dialog's end", () => act(() => root.render(null))],
    ])("is taken back by %s", async (_what, change) => {
      await save("Nowhere/new.txt");
      change();
      await answer();
      expect([picked, question()]).toEqual([[], null]);
    });

    it("tells nobody that it failed once it is taken back", async () => {
      disk["Garden 2027"] = refusal(500);
      await save("Garden 2027/plan.txt");
      type("other.txt");
      await answer();
      expect(host.textContent).not.toContain("Could not read that folder.");
    });
  });
});
