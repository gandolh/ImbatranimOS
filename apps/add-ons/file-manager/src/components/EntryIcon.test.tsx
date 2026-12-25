// @vitest-environment jsdom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { SystemProvider, forgetThemeIcons, type SystemHandle } from "@imbatranim/ui";
import type { FsEntry } from "../types";
import { EntryIcon } from "./EntryIcon";
import { SearchResults } from "./SearchResults";
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const NAMES: Record<string, string> = {
  pdf: "application-pdf,x-office-document",
  txt: "text-plain,text-x-generic",
  zip: "application-zip,package-x-generic",
  bin: "application-octet-stream,text-x-generic",
};

/** A desktop whose set is `theme`; `null` is its own, and `undefined` a desktop from before there was a choice. */
function desktop(first: string | null | undefined) {
  let theme = first;
  const listeners = new Set<() => void>();
  const system = {
    appearance: {
      get: () => ({ theme: "light", accent: "#000" }),
      ...(first === undefined
        ? {}
        : {
            fileIconUrl: (names: readonly string[], size: number) =>
              theme === null ? null : `/icon/${theme}/${size}/${names.join()}`,
          }),
    },
    on: (event: string, cb: () => void) => {
      if (event === "appearance-changed") listeners.add(cb);
      return () => listeners.delete(cb);
    },
  } as unknown as SystemHandle;
  const choose = (next: string | null) =>
    act(() => {
      theme = next;
      for (const cb of listeners) cb();
    });
  return { system, choose };
}

const file = (name: string): FsEntry => ({ name, path: `Many/${name}`, type: "file", size: 0, modifiedAt: "" });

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
  forgetThemeIcons({ keepPictures: false });
});

const render = (system: SystemHandle, entries: FsEntry[], size = 16) =>
  act(() =>
    root.render(
      <SystemProvider system={system}>
        {entries.map((entry) => (
          <EntryIcon key={entry.path} entry={entry} size={size} />
        ))}
      </SystemProvider>,
    ),
  );
const asking = () => [...host.querySelectorAll("img")].filter((img) => img.style.display === "none");
const pictures = () => [...host.querySelectorAll("img")].filter((img) => img.style.display !== "none");
const lines = () => host.querySelectorAll("svg").length;
const answer = (type: "load" | "error", which: (src: string) => boolean = () => true) =>
  act(() =>
    asking()
      .filter((img) => which(img.getAttribute("src") ?? ""))
      .forEach((img) => img.dispatchEvent(new Event(type))),
  );

describe("the icon of a file", () => {
  it("is the line icon, and asks for nothing, with our own set and on an older desktop", () => {
    for (const set of [null, undefined]) {
      render(desktop(set).system, [file("manual.pdf")]);
      expect(host.innerHTML).toMatch(/^<svg[^>]*text-error[^>]*>.*<\/svg>$/);
    }
  });

  it("asks for each icon of 2,000 files once, and draws every one when it is here", () => {
    const extensions = Object.keys(NAMES);
    const entries = Array.from({ length: 2000 }, (_, i) => file(`file-${i}.${extensions[i % extensions.length]}`));
    render(desktop("Fluent-light").system, entries);
    expect(lines()).toBe(2000);
    expect(
      asking()
        .map((img) => img.getAttribute("src"))
        .sort(),
    ).toEqual(
      Object.values(NAMES)
        .map((names) => `/icon/Fluent-light/16/${names}`)
        .sort(),
    );

    answer("load");
    expect(pictures()).toHaveLength(2000);
    expect(asking()).toHaveLength(0);
    expect(lines()).toBe(0);
  }, 20_000);

  it("shows the line icon for a name the theme lacks, and asks for it no more", () => {
    const { system } = desktop("Fluent-light");
    render(system, [file("a.pdf"), file("b.pdf")]);
    answer("error");
    expect([lines(), host.querySelectorAll("img").length]).toEqual([2, 0]);
    render(system, [file("a.pdf"), file("b.pdf"), file("c.pdf")]);
    expect([lines(), host.querySelectorAll("img").length]).toEqual([3, 0]);
  });

  it("hands the question on when the row that asked is scrolled away", () => {
    const { system } = desktop("Fluent-light");
    render(system, [file("a.pdf"), file("b.pdf")]);
    render(system, [file("b.pdf")]);
    expect(asking()).toHaveLength(1);
    answer("load");
    expect(pictures()).toHaveLength(1);
  });

  it("follows the mode and the set while it is open", () => {
    const { system, choose } = desktop("Fluent-light");
    render(system, [file("manual.pdf")]);
    answer("load");
    choose("Fluent-dark");
    expect(pictures()[0]?.getAttribute("src")).toContain("Fluent-light");
    answer("load");
    expect(pictures()[0]?.getAttribute("src")).toContain("Fluent-dark");
    choose(null);
    expect([lines(), host.querySelectorAll("img").length]).toEqual([1, 0]);
  });

  it("keeps the list's ground under a picture on a selected row, and only there", () => {
    const { system } = desktop("Fluent-light");
    const row = (selected: boolean) =>
      act(() =>
        root.render(
          <SystemProvider system={system}>
            <EntryIcon entry={file("manual.pdf")} size={16} onSelectedRow={selected} />
          </SystemProvider>,
        ),
      );
    row(true);
    answer("load");
    expect(pictures()[0]?.classList.contains("bg-surface-container-lowest")).toBe(true);
    row(false);
    expect(pictures()[0]?.className).not.toContain("bg-");
  });

  it("stays out of the browser's own selection, which a Shift+click makes", () => {
    render(desktop("Fluent-light").system, [file("manual.pdf")], 16);
    answer("load");
    expect(pictures()[0]?.classList.contains("select-none")).toBe(true);
  });

  it("is a square of the size the place draws", () => {
    render(desktop("Fluent-light").system, [file("manual.pdf")], 32);
    answer("load");
    const [img] = pictures();
    expect([img?.getAttribute("width"), img?.getAttribute("height")]).toEqual(["32", "32"]);
    expect(img?.getAttribute("src")).toContain("/32/");
  });

  it("is the theme's in the search results too, asked in the size a result draws", () => {
    act(() =>
      root.render(
        <SystemProvider system={desktop("Fluent-light").system}>
          <SearchResults
            hits={[{ name: "manual.pdf", path: "Papers/manual.pdf", type: "file" }]}
            truncated={false}
            searching={false}
            stale={false}
            awaitingRun={false}
            error={false}
            query="manual"
            contentMode={false}
            rootLabel="Home"
            path=""
            selectedPath={null}
            onSelect={() => {}}
            onOpen={() => {}}
            tapOpens={false}
            onDismiss={() => {}}
            containerRef={{ current: null }}
          />
        </SystemProvider>,
      ),
    );
    expect(asking().map((img) => img.getAttribute("src"))).toEqual([
      "/icon/Fluent-light/14/application-pdf,x-office-document",
    ]);
  });
});
