// @vitest-environment jsdom
import { act, type ReactNode } from "react";
import { createRoot, type Root } from "react-dom/client";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { SystemProvider, forgetThemeIcons, type SystemHandle } from "@imbatranim/ui";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { FolderTree } from "./FolderTree";
import { TrashDialog } from "./TrashDialog";
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
Element.prototype.getAnimations ??= () => [];
globalThis.ResizeObserver ??= class {
  observe() {}
  unobserve() {}
  disconnect() {}
};

const folder = (path: string) => ({
  name: path.split("/").at(-1)!,
  path,
  type: "directory",
  size: 0,
  modifiedAt: "2026-12-01T10:00:00Z",
});
const FOLDERS: Record<string, unknown[]> = {
  "": [folder("Documents"), folder("Music"), folder("Work")],
  Documents: [folder("Documents/Garden")],
  "Documents/Garden": [folder("Documents/Garden/Beds")],
};
const trashed = (originalPath: string, isDirectory = false) => ({
  id: originalPath,
  name: originalPath.split("/").at(-1)!,
  originalPath,
  isDirectory,
  deletedAt: "2026-12-20T09:12:00Z",
  sizeBytes: 1,
});
const TRASH = [trashed("Bin/Old drawings", true), trashed("Bin/old plan.md"), trashed("Bin/scan.pdf")];

/** A desktop whose icon set is `theme`; null is its own set. */
const desktop = (theme: string | null) =>
  ({
    http: {
      get: async (url: string, config?: { params?: { path?: string } }) => ({
        data: url === "/files/trash" ? TRASH : (FOLDERS[config?.params?.path ?? ""] ?? []),
      }),
    },
    appearance: {
      get: () => ({ theme: "light", accent: "#000" }),
      fileIconUrl: (names: readonly string[], size: number) =>
        theme === null ? null : `/icon/${theme}/${size}/${names.join()}`,
    },
    on: () => () => undefined,
  }) as unknown as SystemHandle;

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

async function render(theme: string | null, node: ReactNode) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  await act(async () =>
    root.render(
      <SystemProvider system={desktop(theme)}>
        <QueryClientProvider client={client}>{node}</QueryClientProvider>
      </SystemProvider>,
    ),
  );
  // One folder's listing after the other, then the pictures they ask for.
  for (let i = 0; i < 6; i++) await act(async () => new Promise((r) => setTimeout(r, 0)));
  act(() => document.querySelectorAll("img").forEach((img) => img.dispatchEvent(new Event("load"))));
}

/** The picture beside `name`: the theme's file, or the line icon's name and size. */
function beside(name: string): string {
  const text = [...document.querySelectorAll("span, div")].find((el) => !el.children.length && el.textContent === name);
  const row = text!.closest("button, .border-b")!;
  const drawn = row.querySelector("img, svg")!;
  if (drawn.tagName === "IMG") return drawn.getAttribute("src")!;
  return `${/lucide-([a-z-]+)/.exec(drawn.getAttribute("class")!)![1]} ${drawn.getAttribute("width")}`;
}

describe("the folder tree", () => {
  const tree = <FolderTree root="home" rootLabel="Home" currentPath="Documents/Garden" onNavigate={() => {}} />;

  it("draws each folder's own picture from the theme, an open one's too, and the drive as a line icon", async () => {
    await render("Fluent-light", tree);
    expect(beside("Documents")).toBe("/icon/Fluent-light/16/folder-documents,folder,inode-directory");
    expect(beside("Garden")).toBe("/icon/Fluent-light/16/folder,inode-directory");
    expect(beside("Beds")).toBe("/icon/Fluent-light/16/folder,inode-directory");
    expect(beside("Music")).toBe("/icon/Fluent-light/16/folder-music,folder,inode-directory");
    expect(beside("Home")).toBe("hard-drive 14");
  });

  it("puts no ground of its own under the picture on the selected row", async () => {
    await render("Fluent-light", tree);
    const picture = [...host.querySelectorAll("button")].find((b) => b.textContent === "Garden")!.querySelector("img")!;
    expect(picture.closest(".bg-primary-container")).not.toBeNull();
    expect(picture.className).not.toMatch(/\bbg-|\bring-/);
  });

  it("keeps the line folders with our own set, an open one open", async () => {
    await render(null, tree);
    expect(["Documents", "Garden", "Beds", "Music"].map(beside)).toEqual([
      "folder-open 14",
      "folder-open 14",
      "folder 14",
      "folder 14",
    ]);
    expect(host.querySelector("img")).toBeNull();
  });
});

describe("the Trash", () => {
  const nothing = () => {};
  const trash = (
    <TrashDialog open onOpenChange={nothing} root="home" currentPath="" onRestored={nothing} onError={nothing} />
  );
  const names = TRASH.map((e) => e.name);

  it("draws what was deleted from the theme, by the name it had", async () => {
    await render("Fluent-light", trash);
    expect(names.map(beside)).toEqual([
      "/icon/Fluent-light/16/folder,inode-directory",
      "/icon/Fluent-light/16/text-markdown,text-x-generic",
      "/icon/Fluent-light/16/application-pdf,x-office-document",
    ]);
  });

  it("keeps its two line icons with our own set", async () => {
    await render(null, trash);
    expect(names.map(beside)).toEqual(["folder 12", "file-text 12", "file-text 12"]);
    expect(document.querySelector("img")).toBeNull();
  });
});
