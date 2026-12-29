// @vitest-environment jsdom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const DEEP = `projects/${"a-folder-with-a-long-name/".repeat(7)}quarterly-revenue-forecast.md`;

vi.mock("../commands/CommandSourcesRegistry", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../commands/CommandSourcesRegistry")>()),
  searchAllSources: vi.fn(() =>
    Promise.resolve([
      { id: "file:deep", label: "quarterly-revenue-forecast.md", subtitle: DEEP, group: "Files" },
      { id: "app:calc", label: "Calculator", group: "Apps" },
    ]),
  ),
  activateItem: vi.fn(),
}));

import { APP_REGISTRY } from "../../manifest";
import { appsSource } from "../commands/appsSource";
import { activateItem, searchAllSources, type CommandItem } from "../commands/CommandSourcesRegistry";
import { CommandPalette } from "./CommandPalette";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let container: HTMLDivElement;
let root: Root;

beforeEach(() => {
  vi.mocked(activateItem).mockClear();
  vi.useFakeTimers();
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
  vi.useRealTimers();
});

async function openPalette(onClose: () => void = () => undefined): Promise<HTMLElement> {
  act(() => root.render(<CommandPalette open onClose={onClose} />));
  await act(async () => {
    await vi.advanceTimersByTimeAsync(100);
  });
  const dialog = document.querySelector<HTMLElement>('[aria-label="Command palette"]');
  if (!dialog) throw new Error("the palette did not open");
  return dialog;
}

function option(dialog: HTMLElement, label: string): HTMLElement {
  const found = [...dialog.querySelectorAll<HTMLElement>('[role="option"]')].find((o) =>
    o.textContent.startsWith(label),
  );
  if (!found) throw new Error(`no "${label}" result`);
  return found;
}

/** Types, and lets no time pass. */
function typeFast(dialog: HTMLElement, text: string) {
  const field = dialog.querySelector("input");
  if (!field) throw new Error("no field");
  act(() => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")?.set?.call(field, text);
    field.dispatchEvent(new Event("input", { bubbles: true }));
  });
}

async function type(dialog: HTMLElement, text: string) {
  typeFast(dialog, text);
  await act(async () => {
    await vi.advanceTimersByTimeAsync(100);
  });
}

const shown = (dialog: HTMLElement) =>
  [...dialog.querySelectorAll('[role="option"]')].map((o) => o.querySelector("span")?.textContent);

describe("the order of the results", () => {
  const calculator = { id: "app:calculator", label: "Calculator", subtitle: "Sums", group: "Apps" };
  const player = { id: "app:media-player", label: "Media Player", subtitle: "Films and music", group: "Apps" };
  const command = { id: "cmd:repeat", label: "Media Player: repeat", group: "Media Player" };
  const file = { id: "file:home:file:a.txt", label: "a.txt", subtitle: "a.txt", group: "Files" };
  const recent = { id: "recent:home:notepad:a.txt", label: "a.txt", subtitle: "a.txt", group: "Recent files" };
  const found = (items: CommandItem[]) =>
    vi.mocked(searchAllSources).mockResolvedValueOnce([]).mockResolvedValueOnce(items);

  it("has the app that was named on top, and Enter opens it", async () => {
    found([calculator, command, player]);
    const dialog = await openPalette();
    await type(dialog, "Media Player");
    expect(shown(dialog)).toEqual(["Media Player", "Calculator", "Media Player: repeat"]);
    act(() => void dialog.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true })));
    expect(activateItem).toHaveBeenCalledExactlyOnceWith(player);
  });

  it("puts apps before the other groups and leaves nothing out", async () => {
    const many = ["a", "b", "c", "d", "e", "f"].map((x) => ({ id: `app:${x}`, label: `Note ${x}`, group: "Apps" }));
    found([command, calculator, file, recent, ...many]);
    const dialog = await openPalette();
    await type(dialog, "note");
    expect(shown(dialog)).toEqual([
      ...many.map(({ label }) => label),
      "Calculator",
      "Media Player: repeat",
      "a.txt",
      "a.txt",
    ]);
  });

  it("stays as it was found while nothing is typed", async () => {
    vi.mocked(searchAllSources).mockResolvedValueOnce([file, calculator, player]);
    expect(shown(await openPalette())).toEqual(["a.txt", "Calculator", "Media Player"]);
  });

  it("has each installed app on top once its whole name is typed", async () => {
    const dialog = await openPalette();
    const first: (string | null | undefined)[] = [];
    for (const { name } of APP_REGISTRY) {
      const apps = await appsSource.search(name, { http: {} as never });
      vi.mocked(searchAllSources).mockResolvedValueOnce([command, ...apps]);
      await type(dialog, name);
      first.push(shown(dialog)[0]);
    }
    expect(first.length).toBeGreaterThan(10);
    expect(first).toEqual(APP_REGISTRY.map(({ name }) => name));
  });
});

describe("Enter right after the last letter", () => {
  const note = { id: "file:home:file:calls.txt", label: "calls.txt", group: "Files" };
  const calculator = { id: "app:calculator", label: "Calculator", group: "Apps" };
  const calendar = { id: "app:calendar", label: "Calendar", group: "Apps" };

  let searches: { text: string; answer: (items: CommandItem[]) => Promise<void> }[];
  const onClose = vi.fn();
  const texts = () => searches.map(({ text }) => text);
  const wait = (ms: number) => act(async () => void (await vi.advanceTimersByTimeAsync(ms)));
  const press = (dialog: HTMLElement, key: string) =>
    act(() => {
      const field = dialog.querySelector("input");
      field?.dispatchEvent(new KeyboardEvent("keydown", { key, bubbles: true, cancelable: true }));
    });

  /** The palette with the list of an empty field, and every search from here on answered by hand. */
  async function openWithList(...items: CommandItem[]): Promise<HTMLElement> {
    searches = [];
    onClose.mockClear();
    vi.mocked(searchAllSources).mockImplementation(
      (text) =>
        new Promise((resolve) => {
          searches.push({ text, answer: (found) => act(async () => resolve(found)) });
        }),
    );
    const dialog = await openPalette(onClose);
    await searches[0].answer(items);
    expect(shown(dialog)).toEqual(items.map(({ label }) => label));
    return dialog;
  }

  afterEach(() => void vi.mocked(searchAllSources).mockReset());

  it("searches at once and opens the first result of what was typed, not of the older list", async () => {
    const dialog = await openWithList(note, calendar);
    typeFast(dialog, "calcu");
    press(dialog, "Enter");
    expect(texts()).toEqual(["", "calcu"]);
    expect(activateItem).not.toHaveBeenCalled();
    expect(shown(dialog)).toEqual(["calls.txt", "Calendar"]);

    await searches[1].answer([note, calculator]);
    expect(activateItem).toHaveBeenCalledExactlyOnceWith(calculator);
    expect(onClose).toHaveBeenCalledOnce();

    await wait(100);
    expect(texts()).toEqual(["", "calcu"]);
  });

  it("opens once however often Enter is pressed", async () => {
    const dialog = await openWithList(note);
    typeFast(dialog, "calcu");
    press(dialog, "Enter");
    press(dialog, "Enter");
    expect(texts()).toEqual(["", "calcu"]);
    await searches[1].answer([calculator]);
    expect(activateItem).toHaveBeenCalledExactlyOnceWith(calculator);
    expect(onClose).toHaveBeenCalledOnce();
  });

  it("waits for the search that is on its way when Enter comes later than that", async () => {
    const dialog = await openWithList(note);
    typeFast(dialog, "calcu");
    await wait(80);
    expect(texts()).toEqual(["", "calcu"]);
    press(dialog, "Enter");
    expect(activateItem).not.toHaveBeenCalled();
    await searches[1].answer([calculator]);
    expect(texts()).toEqual(["", "calcu"]);
    expect(activateItem).toHaveBeenCalledExactlyOnceWith(calculator);
  });

  it("is taken back by Escape", async () => {
    const dialog = await openWithList(note);
    typeFast(dialog, "calcu");
    press(dialog, "Enter");
    press(dialog, "Escape");
    expect(onClose).toHaveBeenCalledOnce();
    await searches[1].answer([calculator]);
    expect(activateItem).not.toHaveBeenCalled();
    expect(onClose).toHaveBeenCalledOnce();
  });

  it("is taken back by a close from outside", async () => {
    const dialog = await openWithList(note);
    typeFast(dialog, "calcu");
    press(dialog, "Enter");
    act(() => root.render(<CommandPalette open={false} onClose={onClose} />));
    await searches[1].answer([calculator]);
    expect(activateItem).not.toHaveBeenCalled();
  });

  it("is taken back by one more letter", async () => {
    const dialog = await openWithList(note);
    typeFast(dialog, "cal");
    press(dialog, "Enter");
    typeFast(dialog, "cale");
    await searches[1].answer([calculator]);
    await wait(80);
    expect(texts()).toEqual(["", "cal", "cale"]);
    await searches[2].answer([calendar]);
    expect(shown(dialog)).toEqual(["Calendar"]);
    expect(activateItem).not.toHaveBeenCalled();
    expect(onClose).not.toHaveBeenCalled();
  });

  it("gives way to a click on a row of the list that is still there", async () => {
    const dialog = await openWithList(note);
    typeFast(dialog, "calcu");
    press(dialog, "Enter");
    act(() => option(dialog, "calls.txt").click());
    await searches[1].answer([calculator]);
    expect(activateItem).toHaveBeenCalledExactlyOnceWith(note);
    expect(onClose).toHaveBeenCalledOnce();
  });

  it("leaves the palette open and says so when nothing is found", async () => {
    const dialog = await openWithList(note);
    typeFast(dialog, "calcu");
    press(dialog, "Enter");
    await searches[1].answer([]);
    expect(dialog.textContent).toContain("No results.");
    expect(activateItem).not.toHaveBeenCalled();
    expect(onClose).not.toHaveBeenCalled();

    // The Enter is spent: what is found next only shows.
    await type(dialog, "cale");
    await searches[2].answer([calendar]);
    expect(shown(dialog)).toEqual(["Calendar"]);
    expect(activateItem).not.toHaveBeenCalled();
  });
});

describe("the palette on touch", () => {
  it("ends a long path with an ellipsis in its row", async () => {
    const dialog = await openPalette();
    const [name, path] = option(dialog, "quarterly-revenue-forecast.md").querySelectorAll("span");
    expect(path.textContent).toBe(DEEP);
    expect(path.className).toContain("truncate");
    expect(path.title).toBe(DEEP);
    expect(name.className).toContain("truncate");
  });

  it("makes every result row 44 px on a touch-only screen", async () => {
    const dialog = await openPalette();
    for (const label of ["quarterly-revenue-forecast.md", "Calculator"]) {
      expect(option(dialog, label).className).toContain("touch:min-h-target");
    }
  });

  it("gives the field its band's full height, 44 px on a touch-only screen", async () => {
    const dialog = await openPalette();
    const field = dialog.querySelector("input");
    if (!field?.parentElement) throw new Error("no field");
    expect(field.parentElement.className).toContain("items-stretch");
    expect(field.parentElement.className).not.toMatch(/\bpy-/);
    expect(field.className).toContain("touch:min-h-target");
  });
});
