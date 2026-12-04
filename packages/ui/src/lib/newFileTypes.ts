import type { ReactNode } from "react";
import type { ContextMenuItem } from "../components/ContextMenu";
import type { PromptOptions } from "../components/PromptDialog";
import type { OpenerResolution } from "../system";

export type BlankKind = "docx" | "xlsx" | "pptx" | "dxf";

export type NewFileRow =
  | { kind: "folder"; label: string; name: string }
  | { kind: "type"; label: string; name: string; blank: BlankKind | null }
  | { kind: "template"; label: string; name: string; source: string }
  | { kind: "empty"; label: string; name: string };

export type TemplateEntry = { name: string; path: string; type: "file" | "directory" };

export type NewItemPlan =
  | { kind: "folder"; name: string }
  | { kind: "file"; name: string; blank: BlankKind | null }
  | { kind: "copy"; name: string; source: string };

export type NewItemHost = {
  prompt: (opts: PromptOptions) => Promise<string | null>;
  names: () => readonly string[] | Promise<readonly string[]>;
  fail: (message: string) => void;
};

/** XDG's templates directory, on the home root. */
export const TEMPLATES_DIR = "Templates";

const FOLDER: NewFileRow = { kind: "folder", label: "Folder…", name: "New folder" };
const EMPTY: NewFileRow = { kind: "empty", label: "Empty file…", name: "" };

const TYPES: readonly { label: string; name: string; blank: BlankKind | null }[] = [
  { label: "Text document", name: "New text document.txt", blank: null },
  { label: "Markdown document", name: "New Markdown document.md", blank: null },
  { label: "Document", name: "New document.docx", blank: "docx" },
  { label: "Spreadsheet", name: "New spreadsheet.xlsx", blank: "xlsx" },
  { label: "Presentation", name: "New presentation.pptx", blank: "pptx" },
  { label: "CAD drawing", name: "New CAD drawing.dxf", blank: "dxf" },
];

const MIME: Record<BlankKind, string> = {
  docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  xlsx: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  pptx: "application/vnd.openxmlformats-officedocument.presentationml.presentation",
  dxf: "image/vnd.dxf",
};

const byName = (a: TemplateEntry, b: TemplateEntry) =>
  a.name.localeCompare(b.name, undefined, { numeric: true, sensitivity: "base" });

function extensionAt(name: string): number {
  const dot = name.lastIndexOf(".");
  return dot > 0 ? dot : name.length;
}

/** The opener test the New menu uses: an installed app claims the type, or the owner chose one for it. */
export function opensWithAnApp(resolveOpener: (fileName: string) => OpenerResolution): (fileName: string) => boolean {
  return (fileName) => {
    const { reason } = resolveOpener(fileName);
    return reason === "declared" || reason === "override";
  };
}

/**
 * The New submenu's rows, in order: Folder…, a row for each type an installed app opens, a row for each file directly
 * in `~/Templates`, and Empty file….
 */
export function newFileRows(opens: (fileName: string) => boolean, templates: readonly TemplateEntry[]): NewFileRow[] {
  const types: NewFileRow[] = TYPES.filter((t) => opens(t.name)).map((t) => ({ kind: "type", ...t }));
  const own: NewFileRow[] = templates
    .filter((t) => t.type === "file" && !t.name.startsWith("."))
    .toSorted(byName)
    .map((t) => ({ kind: "template", label: t.name.slice(0, extensionAt(t.name)), name: t.name, source: t.path }));
  return [FOLDER, ...types, ...own, EMPTY];
}

/** The New item for a context menu, its rows grouped by kind with separators between the groups. */
export function newMenuItem(
  rows: readonly NewFileRow[],
  onPick: (row: NewFileRow) => void,
  icons?: { menu: ReactNode; row: (row: NewFileRow) => ReactNode },
): ContextMenuItem {
  const submenu: ContextMenuItem[] = [];
  rows.forEach((row, i) => {
    if (i > 0 && rows[i - 1].kind !== row.kind) submenu.push({ type: "separator" });
    submenu.push({ label: row.label, icon: icons?.row(row), onSelect: () => onPick(row) });
  });
  return { label: "New", icon: icons?.menu, onSelect: () => undefined, submenu };
}

/** `name`, or `name 2`, `name 3`… before the extension, whichever no entry in `taken` has, ignoring case. */
export function uniqueName(name: string, taken: Iterable<string>): string {
  const used = new Set([...taken].map((n) => n.toLowerCase()));
  if (!used.has(name.toLowerCase())) return name;
  const at = extensionAt(name);
  const stem = name.slice(0, at);
  const ext = name.slice(at);
  let n = 2;
  while (used.has(`${stem} ${n}${ext}`.toLowerCase())) n++;
  return `${stem} ${n}${ext}`;
}

/** The part of a name a rename selects: all of a folder's, a file's up to its extension. */
export function nameStem(name: string, folder: boolean): { start: number; end: number } {
  return { start: 0, end: folder ? name.length : extensionAt(name) };
}

/** Why `name` can't be given to a new or renamed entry beside `taken`, or null when it can. */
export function nameProblem(name: string, taken: readonly string[], folder: boolean): string | null {
  if (name === "" || /[\\/]/.test(name) || name === "." || name === "..") {
    return `That name is not a valid ${folder ? "folder name" : "filename"}.`;
  }
  if (taken.includes(name)) return `"${name}" already exists here.`;
  return null;
}

function promptFor(row: NewFileRow, name: string): PromptOptions {
  const base = { initialValue: name, confirmLabel: "Create", select: nameStem(name, row.kind === "folder") };
  switch (row.kind) {
    case "folder":
      return { ...base, title: "New folder" };
    case "type":
      return { ...base, title: row.name.slice(0, extensionAt(row.name)) };
    case "template":
      return { ...base, title: "New file", message: `A copy of ${row.name} from ${TEMPLATES_DIR}.` };
    case "empty":
      return {
        title: "New file",
        message: "Include the extension. It decides which app opens the file.",
        placeholder: "notes.md",
        confirmLabel: "Create",
      };
  }
}

/** Asks for the new entry's name, with a free default selected up to its extension, and says what to create. */
const untilMenuReturnsFocus = () => new Promise<void>((resolve) => setTimeout(resolve));

export async function askNewItem(row: NewFileRow, host: NewItemHost): Promise<NewItemPlan | null> {
  const name = row.kind === "empty" ? "" : uniqueName(row.name, await host.names());
  await untilMenuReturnsFocus();
  const answer = await host.prompt(promptFor(row, name));
  if (answer === null) return null;
  const chosen = answer.trim();
  const problem = nameProblem(chosen, await host.names(), row.kind === "folder");
  if (problem) {
    host.fail(problem);
    return null;
  }
  switch (row.kind) {
    case "folder":
      return { kind: "folder", name: chosen };
    case "template":
      return { kind: "copy", name: chosen, source: row.source };
    case "type":
      return { kind: "file", name: chosen, blank: row.blank };
    case "empty":
      return { kind: "file", name: chosen, blank: null };
  }
}

function bytesOf(base64: string): Uint8Array<ArrayBuffer> {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return bytes;
}

/**
 * The blank file of a kind, named `name`, or an empty file for `null`. Upload it: `PUT /files/content` refuses empty
 * content. The bytes load on first use.
 */
export async function blankFile(blank: BlankKind | null, name: string): Promise<File> {
  if (blank === null) return new File([], name);
  const blanks = await import("./newFileBlanks");
  const content =
    blank === "dxf"
      ? blanks.BLANK_DXF
      : bytesOf(
          blank === "docx"
            ? blanks.BLANK_DOCX_BASE64
            : blank === "xlsx"
              ? blanks.BLANK_XLSX_BASE64
              : blanks.BLANK_PPTX_BASE64,
        );
  return new File([content], name, { type: MIME[blank] });
}
