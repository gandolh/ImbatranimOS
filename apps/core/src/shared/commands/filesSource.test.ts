// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from "vitest";

const home = vi.hoisted(() => ({ files: new Map<string, string>(), unreadable: new Set<string>() }));

/** The backend's answers over `home`: a folder's listing, a file's text, and a search that finds every file. */
vi.mock("../../lib/axios", () => ({
  api: {
    get: (url: string, { params }: { params: { path: string } }) => {
      const nameOf = (path: string) => path.slice(path.lastIndexOf("/") + 1);
      const entry = (path: string) => ({ name: nameOf(path), path, type: "file", size: 1, modifiedAt: "t0" });
      const paths = [...home.files.keys()];
      if (url === "/files/search") return Promise.resolve({ data: { items: paths.map(entry), truncated: false } });
      if (url === "/files") {
        return Promise.resolve({ data: paths.filter((path) => path === `${params.path}/${nameOf(path)}`).map(entry) });
      }
      if (home.unreadable.has(params.path)) return Promise.reject(new Error("no answer"));
      return Promise.resolve({ data: { content: home.files.get(params.path) } });
    },
  },
}));

import { refreshDesktop, useDesktopFolderStore } from "../components/desktop/desktopFolder";
import { useAddonStore } from "../store/addonStore";
import { filesSource } from "./filesSource";

const launcher = (app: string) => `[Desktop Entry]\nType=Application\nName=X\nX-Imbatranim-App=${app}\n`;
const REMOVED = launcher("linux:gimp");

async function found(files: Record<string, string>, { isRead = true } = {}) {
  for (const [path, text] of Object.entries(files)) home.files.set(path, text);
  if (isRead) await refreshDesktop();
  return (await filesSource.search("x", { http: {} as never })).map(({ subtitle }) => subtitle);
}

beforeEach(() => {
  home.files.clear();
  home.unreadable.clear();
  useDesktopFolderStore.setState({ entries: null, launchers: {} });
  useAddonStore.setState({ disabled: [] });
});

describe("a launcher among the files that search finds", () => {
  it("is left out when its app was removed, and when it names none", async () => {
    const files = { "Desktop/linux-gimp.desktop": REMOVED, "Desktop/bare.desktop": "[Desktop Entry]\nName=X\n" };
    expect(await found({ ...files, "Desktop/notes.txt": "x" })).toEqual(["Desktop/notes.txt"]);
  });

  it("is there while its app is, and leaves and comes back with the app's switch", async () => {
    const files = { "Desktop/calculator.desktop": launcher("calculator") };
    expect(await found(files)).toEqual(["Desktop/calculator.desktop"]);
    useAddonStore.setState({ disabled: ["calculator"] });
    expect(await found(files)).toEqual([]);
    useAddonStore.setState({ disabled: [] });
    expect(await found(files)).toEqual(["Desktop/calculator.desktop"]);
  });

  it("is a file like any other outside the Desktop folder, and in a folder of it", async () => {
    const files = { "Desktop/Old/linux-gimp.desktop": REMOVED, "Downloads/linux-gimp.desktop": REMOVED };
    expect(await found({ ...files, "Desktop/linux-gimp.desktop": REMOVED })).toEqual(Object.keys(files));
  });

  it("stays while the folder wasn't read, and when its text couldn't be", async () => {
    const files = { "Desktop/linux-gimp.desktop": REMOVED };
    expect(await found(files, { isRead: false })).toEqual(Object.keys(files));
    home.unreadable.add("Desktop/linux-gimp.desktop");
    expect(await found(files)).toEqual(Object.keys(files));
  });
});
