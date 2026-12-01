import { describe, expect, it } from "vitest";
import { openAppLabel, resolveOpenApp, type Associations } from "./openWith";

const NAMES: Record<string, string> = {
  "office-pdf": "PDF",
  "office-docs": "Docs",
  "office-sheets": "Sheets",
  "office-slides": "Slides",
  "code-editor": "Code Editor",
  notepad: "Notepad",
  "markdown-editor": "Markdown Editor",
  "image-viewer": "Image Viewer",
  "media-player": "Media Player",
};
const TABLE: Record<string, string> = {
  pdf: "office-pdf",
  docx: "office-docs",
  xlsx: "office-sheets",
  csv: "office-sheets",
  pptx: "office-slides",
  ts: "code-editor",
  txt: "notepad",
  log: "notepad",
  md: "markdown-editor",
  png: "image-viewer",
  mp3: "media-player",
  mp4: "media-player",
  conf: "code-editor",
  makefile: "code-editor",
  ".env": "code-editor",
};
const assoc: Associations = {
  resolveOpener: (fileName) => {
    const ext = fileName.includes(".")
      ? fileName.slice(fileName.lastIndexOf(".") + 1).toLowerCase()
      : fileName.toLowerCase();
    const key = fileName.startsWith(".") ? fileName.toLowerCase() : ext;
    const appId = TABLE[key] ?? "";
    return { appId, reason: appId === "" ? "none" : "declared" };
  },
  candidatesFor: () => [],
  allCandidates: () => [],
  keyFor: (fileName) => fileName,
  openerName: (appId) => NAMES[appId] ?? null,
  setDefault: () => undefined,
};

describe("resolveOpenApp", () => {
  it("sends .pdf to Office's PDF", () => {
    expect(resolveOpenApp(assoc, "home", "report.pdf")).toBe("office-pdf");
  });

  it("routes the office formats to their editors", () => {
    expect(resolveOpenApp(assoc, "home", "a.docx")).toBe("office-docs");
    expect(resolveOpenApp(assoc, "home", "a.xlsx")).toBe("office-sheets");
    expect(resolveOpenApp(assoc, "home", "a.csv")).toBe("office-sheets");
    expect(resolveOpenApp(assoc, "home", "a.pptx")).toBe("office-slides");
  });

  it("sends code to the Code Editor from any root", () => {
    expect(resolveOpenApp(assoc, "home", "main.ts")).toBe("code-editor");
    expect(resolveOpenApp(assoc, "notes", "main.ts")).toBe("code-editor");
  });

  it("opens .txt and .log in Notepad from ANY root", () => {
    expect(resolveOpenApp(assoc, "notes", "notes.txt")).toBe("notepad");
    expect(resolveOpenApp(assoc, "home", "notes.txt")).toBe("notepad");
    expect(resolveOpenApp(assoc, "home", "server.log")).toBe("notepad");
  });

  it("is case-insensitive about the extension", () => {
    expect(resolveOpenApp(assoc, "home", "REPORT.PDF")).toBe("office-pdf");
    expect(resolveOpenApp(assoc, "home", "Book.XLSX")).toBe("office-sheets");
  });

  it("FLIPPED by Open with: a text-ish unmapped file no longer dead-ends", () => {
    expect(resolveOpenApp(assoc, "home", "Makefile")).toBe("code-editor");
    expect(resolveOpenApp(assoc, "home", "nginx.conf")).toBe("code-editor");
    expect(resolveOpenApp(assoc, "home", ".env")).toBe("code-editor");
  });

  it("still returns null for an unknown BINARY, which is the honest answer", () => {
    expect(resolveOpenApp(assoc, "home", "archive.dmg")).toBeNull();
    expect(resolveOpenApp(assoc, "home", "firmware.bin")).toBeNull();
  });
});

describe("openAppLabel", () => {
  it("names the app that will actually open", () => {
    expect(openAppLabel(assoc, "office-pdf")).toBe("Open in PDF");
  });

  it("has a label for every app the map can resolve to", () => {
    const samples: [string, string][] = [
      ["home", "a.pdf"],
      ["home", "a.docx"],
      ["home", "a.xlsx"],
      ["home", "a.csv"],
      ["home", "a.pptx"],
      ["notes", "a.txt"],
      ["notes", "a.log"],
      ["home", "a.md"],
      ["home", "a.ts"],
      ["home", "a.png"],
      ["home", "a.mp3"],
      ["home", "a.mp4"],
    ];
    for (const [root, name] of samples) {
      const appId = resolveOpenApp(assoc, root, name);
      expect(appId, name).not.toBeNull();
      const label = openAppLabel(assoc, appId);
      expect(label, `${name} -> ${appId}`).toMatch(/^Open in .+/);
      expect(label).not.toMatch(/undefined/);
    }
  });
});
