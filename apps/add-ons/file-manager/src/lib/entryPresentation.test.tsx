import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import type { FsEntry } from "../types";
import { getFileIcon } from "./entryPresentation";

const folder: FsEntry = { name: "Docs", path: "Docs", type: "directory", size: 0, modifiedAt: "" };

describe("getFileIcon for a folder", () => {
  it("is drawn in the accent's strong shade on an unselected row, not its soft fill", () => {
    const html = renderToStaticMarkup(getFileIcon(folder));
    expect(html).toMatch(/[\s"]text-primary[\s"]/);
    expect(html).not.toContain("text-primary-container");
  });

  it("takes the row's own foreground on a selected row, never the row's background colour", () => {
    const html = renderToStaticMarkup(getFileIcon(folder, 16, true));
    expect(html).not.toMatch(/(^|[\s"])text-primary-container/);
    expect(html).toContain("text-on-primary-container");
  });
});
