import { describe, expect, it, vi } from "vitest";
import { newFileRows, opensWithAnApp, type ContextMenuItem, type NewFileRow } from "@imbatranim/ui";
import { buildMenuItems, type BuildMenuItemsCtx } from "./buildMenuItems";
import type { Associations } from "./openWith";
import type { FsEntry } from "../types";

const assoc: Associations = {
  resolveOpener: () => ({ appId: "", reason: "none" }),
  candidatesFor: () => [],
  allCandidates: () => [],
  keyFor: (name) => name,
  openerName: () => null,
  setDefault: () => undefined,
};

const entry = (type: FsEntry["type"], path: string): FsEntry => ({
  name: path.split("/").at(-1) ?? path,
  path,
  type,
  size: 0,
  modifiedAt: "2026-11-22T00:00:00Z",
});

function menu(over: Partial<BuildMenuItemsCtx>) {
  const noop = () => undefined;
  const ctx = {
    entry: null,
    root: "home",
    assoc,
    hasClipboard: false,
    onOpen: noop,
    onOpenWith: noop,
    onDownload: noop,
    onRename: noop,
    onCopy: noop,
    onCut: noop,
    onDelete: noop,
    newRows: [],
    onNew: noop,
    onProperties: noop,
    onUpload: noop,
    onPaste: noop,
    onRefresh: noop,
    onExtract: noop,
    onCompress: noop,
    onCompare: null,
    onEditInPaint: noop,
    onOpenInTerminal: noop,
    ...over,
  } as BuildMenuItemsCtx;
  return buildMenuItems(ctx);
}

const item = (items: ContextMenuItem[], label: string) =>
  items.find((i) => "label" in i && i.label === label) as { onSelect: () => void } | undefined;

describe("Open in Terminal", () => {
  it("opens a Terminal in a right-clicked folder", () => {
    const onOpenInTerminal = vi.fn();
    const folder = entry("directory", "projects/x");
    item(menu({ entry: folder, onOpenInTerminal }), "Open in Terminal")?.onSelect();
    expect(onOpenInTerminal).toHaveBeenCalledWith(folder);
  });

  it("opens one in the folder on show from the background menu", () => {
    const onOpenInTerminal = vi.fn();
    item(menu({ onOpenInTerminal }), "Open in Terminal")?.onSelect();
    expect(onOpenInTerminal).toHaveBeenCalledWith(null);
  });

  it("isn't on a file's menu, or inside an archive", () => {
    expect(item(menu({ entry: entry("file", "notes.txt") }), "Open in Terminal")).toBeUndefined();
    expect(item(menu({ inArchive: true }), "Open in Terminal")).toBeUndefined();
    expect(item(menu({ inArchive: true, entry: entry("directory", "a") }), "Open in Terminal")).toBeUndefined();
  });
});

describe("the New item in the background menu", () => {
  const suite: Associations = {
    ...assoc,
    resolveOpener: (name) =>
      name.endsWith(".docx")
        ? { appId: "office-docs", reason: "declared" }
        : name.endsWith(".xlsx")
          ? { appId: "office-sheets", reason: "declared" }
          : name.endsWith(".md")
            ? { appId: "code-editor", reason: "text-fallback" }
            : { appId: "", reason: "none" },
  };
  const rowsFor = (a: Associations) => newFileRows(opensWithAnApp(a.resolveOpener), []);
  const submenuOf = (items: ContextMenuItem[]) => {
    const first = items[0];
    if (first.type === "separator" || first.type === "custom" || !first.submenu) throw new Error("no New row");
    return first.submenu;
  };

  it("is the first row, one New with a submenu, in place of the four New rows", () => {
    const items = menu({ newRows: rowsFor(suite) });
    const labels = items.map((i) => ("label" in i ? i.label : "—"));
    expect(labels).toEqual(["New", "Upload…", "Paste", "Open in Terminal", "—", "Refresh"]);
    expect(submenuOf(items).map((i) => ("label" in i ? i.label : "—"))).toEqual([
      "Folder…",
      "—",
      "Document",
      "Spreadsheet",
      "—",
      "Empty file…",
    ]);
  });

  it("leaves a type out while no app opens it, and never offers the text editor's fallback", () => {
    const labels = submenuOf(menu({ newRows: rowsFor(assoc) })).map((i) => ("label" in i ? i.label : "—"));
    expect(labels).toEqual(["Folder…", "—", "Empty file…"]);
  });

  it("hands the chosen row to onNew", () => {
    const onNew = vi.fn<(row: NewFileRow) => void>();
    const rows = rowsFor(suite);
    const spreadsheet = submenuOf(menu({ newRows: rows, onNew })).find(
      (i) => "label" in i && i.label === "Spreadsheet",
    ) as { onSelect: () => void };
    spreadsheet.onSelect();
    expect(onNew).toHaveBeenCalledWith(rows.find((r) => r.label === "Spreadsheet"));
  });

  it("isn't on an entry's menu", () => {
    const labels = menu({ entry: entry("file", "a.txt"), newRows: rowsFor(suite) }).map((i) =>
      "label" in i ? i.label : "—",
    );
    expect(labels).not.toContain("New");
  });
});
