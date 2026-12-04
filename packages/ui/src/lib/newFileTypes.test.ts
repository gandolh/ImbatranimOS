// @vitest-environment jsdom
import { describe, expect, it, vi } from "vitest";
import type { PromptOptions } from "../components/PromptDialog";
import {
  askNewItem,
  blankFile,
  nameProblem,
  newFileRows,
  newMenuItem,
  opensWithAnApp,
  uniqueName,
  type NewFileRow,
  type TemplateEntry,
} from "./newFileTypes";

const everything = () => true;
const nothing = () => false;
const labels = (rows: NewFileRow[]) => rows.map((r) => r.label);

async function inflateRaw(bytes: Uint8Array<ArrayBuffer>): Promise<Uint8Array> {
  const body = new Response(bytes).body;
  if (!body) throw new Error("no body");
  return new Uint8Array(await new Response(body.pipeThrough(new DecompressionStream("deflate-raw"))).arrayBuffer());
}

function read(file: File): Promise<Uint8Array<ArrayBuffer>> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(new Uint8Array(reader.result as ArrayBuffer));
    reader.onerror = () => reject(new Error(String(reader.error)));
    reader.readAsArrayBuffer(file);
  });
}

async function unzip(file: File): Promise<Map<string, string>> {
  const buf = await read(file);
  const view = new DataView(buf.buffer);
  let end = buf.length - 22;
  while (end >= 0 && view.getUint32(end, true) !== 0x06054b50) end--;
  expect(end).toBeGreaterThanOrEqual(0);
  const count = view.getUint16(end + 10, true);
  let at = view.getUint32(end + 16, true);
  const out = new Map<string, string>();
  const text = new TextDecoder();
  for (let i = 0; i < count; i++) {
    expect(view.getUint32(at, true)).toBe(0x02014b50);
    const method = view.getUint16(at + 10, true);
    const packedSize = view.getUint32(at + 20, true);
    const size = view.getUint32(at + 24, true);
    const nameLength = view.getUint16(at + 28, true);
    const extra = view.getUint16(at + 30, true);
    const comment = view.getUint16(at + 32, true);
    const local = view.getUint32(at + 42, true);
    const name = text.decode(buf.subarray(at + 46, at + 46 + nameLength));
    const dataAt = local + 30 + view.getUint16(local + 26, true) + view.getUint16(local + 28, true);
    const packed = buf.slice(dataAt, dataAt + packedSize);
    const raw = method === 0 ? packed : await inflateRaw(packed);
    expect(raw.length).toBe(size);
    if (!name.endsWith("/")) out.set(name, text.decode(raw));
    at += 46 + nameLength + extra + comment;
  }
  return out;
}

function wellFormed(xml: string): boolean {
  const doc = new DOMParser().parseFromString(xml, "application/xml");
  return doc.getElementsByTagName("parsererror").length === 0;
}

describe("newFileRows", () => {
  it("offers Folder…, every type an app opens, then Empty file…", () => {
    expect(labels(newFileRows(everything, []))).toEqual([
      "Folder…",
      "Text document",
      "Markdown document",
      "Document",
      "Spreadsheet",
      "Presentation",
      "CAD drawing",
      "Empty file…",
    ]);
  });

  it("shows a type only while an installed app opens its extension", () => {
    expect(labels(newFileRows(nothing, []))).toEqual(["Folder…", "Empty file…"]);
    const office = (name: string) => /\.(docx|xlsx)$/.test(name);
    expect(labels(newFileRows(office, []))).toEqual(["Folder…", "Document", "Spreadsheet", "Empty file…"]);
  });

  it("asks the associations, and takes only a declared app or the owner's choice", () => {
    const opens = opensWithAnApp((name) =>
      name.endsWith(".txt")
        ? { appId: "notepad", reason: "declared" }
        : name.endsWith(".md")
          ? { appId: "code-editor", reason: "text-fallback" }
          : name.endsWith(".dxf")
            ? { appId: "my-cad", reason: "override" }
            : { appId: "", reason: "none" },
    );
    expect(labels(newFileRows(opens, []))).toEqual(["Folder…", "Text document", "CAD drawing", "Empty file…"]);
  });

  it("lists each file directly in ~/Templates by its name without the extension, in name order", () => {
    const templates: TemplateEntry[] = [
      { name: "Weekly report.md", path: "Templates/Weekly report.md", type: "file" },
      { name: "Letters", path: "Templates/Letters", type: "directory" },
      { name: ".hidden.txt", path: "Templates/.hidden.txt", type: "file" },
      { name: "Invoice.docx", path: "Templates/Invoice.docx", type: "file" },
      { name: "README", path: "Templates/README", type: "file" },
    ];
    const rows = newFileRows(nothing, templates);
    expect(labels(rows)).toEqual(["Folder…", "Invoice", "README", "Weekly report", "Empty file…"]);
    expect(rows[1]).toEqual({
      kind: "template",
      label: "Invoice",
      name: "Invoice.docx",
      source: "Templates/Invoice.docx",
    });
  });
});

describe("newMenuItem", () => {
  it("is one New row whose submenu groups the rows with separators, and hands back the row chosen", () => {
    const onPick = vi.fn();
    const rows = newFileRows(
      (n) => n.endsWith(".txt"),
      [{ name: "Invoice.docx", path: "Templates/Invoice.docx", type: "file" }],
    );
    const item = newMenuItem(rows, onPick);
    if (item.type === "separator" || item.type === "custom" || !item.submenu) throw new Error("not a submenu row");
    expect(item.label).toBe("New");
    expect(item.submenu.map((r) => ("label" in r ? r.label : "—"))).toEqual([
      "Folder…",
      "—",
      "Text document",
      "—",
      "Invoice",
      "—",
      "Empty file…",
    ]);
    const invoice = item.submenu[4];
    if (!("onSelect" in invoice)) throw new Error("not an item");
    invoice.onSelect();
    expect(onPick).toHaveBeenCalledWith(rows[2]);
  });
});

describe("unique names", () => {
  it("numbers a taken name before its extension, ignoring case", () => {
    expect(uniqueName("New folder", [])).toBe("New folder");
    expect(uniqueName("New folder", ["new folder", "New folder 2"])).toBe("New folder 3");
    expect(uniqueName("New text document.txt", ["New text document.txt"])).toBe("New text document 2.txt");
    expect(uniqueName(".bashrc", [".bashrc"])).toBe(".bashrc 2");
  });

  it("refuses an empty, a path-like or a taken name", () => {
    expect(nameProblem("", [], false)).toBe("That name is not a valid filename.");
    expect(nameProblem("a/b", [], true)).toBe("That name is not a valid folder name.");
    expect(nameProblem("..", [], true)).not.toBeNull();
    expect(nameProblem("notes.txt", ["notes.txt"], false)).toBe('"notes.txt" already exists here.');
    expect(nameProblem("Notes.txt", ["notes.txt"], false)).toBeNull();
  });
});

describe("askNewItem", () => {
  const host = (answer: (opts: PromptOptions) => string | null, names: string[] = []) => {
    const asked: PromptOptions[] = [];
    const fail = vi.fn();
    return {
      asked,
      fail,
      prompt: (opts: PromptOptions) => {
        asked.push(opts);
        return Promise.resolve(answer(opts));
      },
      names: () => names,
    };
  };
  const row = (label: string) => {
    const found = newFileRows(everything, [
      { name: "Invoice.docx", path: "Templates/Invoice.docx", type: "file" },
    ]).find((r) => r.label === label);
    if (!found) throw new Error(label);
    return found;
  };

  it("fills in a free default name and selects it up to the extension", async () => {
    const h = host((o) => o.initialValue ?? null, ["New text document.txt"]);
    expect(await askNewItem(row("Text document"), h)).toEqual({
      kind: "file",
      name: "New text document 2.txt",
      blank: null,
    });
    expect(h.asked[0]).toMatchObject({
      title: "New text document",
      initialValue: "New text document 2.txt",
      select: { start: 0, end: 19 },
    });
  });

  it("selects a whole folder name, and plans the folder", async () => {
    const h = host((o) => o.initialValue ?? null);
    expect(await askNewItem(row("Folder…"), h)).toEqual({ kind: "folder", name: "New folder" });
    expect(h.asked[0]).toMatchObject({ title: "New folder", select: { start: 0, end: 10 } });
  });

  it("plans a blank of the type, a template's copy, and an empty file named in full", async () => {
    expect(
      await askNewItem(
        row("Presentation"),
        host(() => "Talk.pptx"),
      ),
    ).toEqual({
      kind: "file",
      name: "Talk.pptx",
      blank: "pptx",
    });
    expect(
      await askNewItem(
        row("Invoice"),
        host(() => "March.docx"),
      ),
    ).toEqual({
      kind: "copy",
      name: "March.docx",
      source: "Templates/Invoice.docx",
    });
    const h = host(() => " notes.md ");
    expect(await askNewItem(row("Empty file…"), h)).toEqual({ kind: "file", name: "notes.md", blank: null });
    expect(h.asked[0].initialValue).toBeUndefined();
  });

  it("says why it stops on a taken name, and does nothing on Cancel", async () => {
    const taken = host(() => "a.txt", ["a.txt"]);
    expect(await askNewItem(row("Text document"), taken)).toBeNull();
    expect(taken.fail).toHaveBeenCalledWith('"a.txt" already exists here.');
    const cancelled = host(() => null);
    expect(await askNewItem(row("Folder…"), cancelled)).toBeNull();
    expect(cancelled.fail).not.toHaveBeenCalled();
  });
});

describe("the blanks", () => {
  it.each([
    ["docx", ["[Content_Types].xml", "_rels/.rels", "word/document.xml"]],
    ["xlsx", ["[Content_Types].xml", "_rels/.rels", "xl/workbook.xml", "xl/worksheets/sheet1.xml"]],
    [
      "pptx",
      [
        "[Content_Types].xml",
        "_rels/.rels",
        "ppt/presentation.xml",
        "ppt/slides/slide1.xml",
        "ppt/slideLayouts/slideLayout1.xml",
        "ppt/slideMasters/slideMaster1.xml",
        "ppt/theme/theme1.xml",
      ],
    ],
  ] as const)("the .%s unzips into well-formed parts", async (kind, parts) => {
    const file = await blankFile(kind, `New.${kind}`);
    expect(file.name).toBe(`New.${kind}`);
    const entries = await unzip(file);
    for (const part of parts) expect(entries.has(part), part).toBe(true);
    for (const [name, xml] of entries) expect(wellFormed(xml), name).toBe(true);
  });

  it("the .pptx is 16:9 with one slide", async () => {
    const presentation = (await unzip(await blankFile("pptx", "a.pptx"))).get("ppt/presentation.xml") ?? "";
    expect(presentation).toContain('<p:sldSz cx="12192000" cy="6858000"/>');
    expect(presentation.match(/<p:sldId /g)).toHaveLength(1);
  });

  it("the .dxf holds a header and an empty ENTITIES section", async () => {
    const lines = new TextDecoder().decode(await read(await blankFile("dxf", "a.dxf"))).split("\r\n");
    expect(lines.slice(0, 4)).toEqual(["0", "SECTION", "2", "HEADER"]);
    const entities = lines.indexOf("ENTITIES");
    expect(lines.slice(entities - 3, entities + 3)).toEqual(["0", "SECTION", "2", "ENTITIES", "0", "ENDSEC"]);
    expect(lines.slice(-3)).toEqual(["0", "EOF", ""]);
  });

  it("no kind gives an empty file, since the content route refuses empty content", async () => {
    const file = await blankFile(null, "notes.md");
    expect([file.name, file.size]).toEqual(["notes.md", 0]);
  });
});
