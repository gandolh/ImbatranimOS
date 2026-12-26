import { promises as fs } from "node:fs";
import { join } from "node:path";
import { IMAGE_MIME_DIR, loadGlobs } from "../mime-globs";

/** A file type as an app names it for its dialog: a name, and globs (0) or MIME types (1). */
export type FileFilter = [name: string, rules: [kind: number, text: string][]];

const GLOB = 0;

/** `*.[pP][nN][gG]`, as GTK and Firefox write a pattern for either case, is `*.png`. */
const plain = (glob: string) =>
  glob
    .replace(/\[(.)(.)\]/g, (pair, a: string, b: string) => (a.toLowerCase() === b.toLowerCase() ? a : pair))
    .toLowerCase();

/** The last extension a glob asks for: a name is matched by that alone. Null for a glob that asks for something else. */
function extensionOfGlob(glob: string): string | null {
  return /^\*(?:\.[a-z0-9_+-]+)*\.([a-z0-9_+-]+)$/.exec(plain(glob))?.[1] ?? null;
}

/** Whether a type is `wanted` or a kind of it, as shared-mime-info has it: every text type is a kind of plain text. */
function isKindOf(type: string, wanted: string, parents: Map<string, string[]>): boolean {
  if (type === wanted) return true;
  if (wanted.endsWith("/*") && type.startsWith(wanted.slice(0, -1))) return true;
  if (wanted === "text/plain" && type.startsWith("text/")) return true;
  return (parents.get(type) ?? []).some((parent) => isKindOf(parent, wanted, parents));
}

/** `child parent` lines, as shared-mime-info's `subclasses` file has them. */
async function parentsOf(mimeDir: string): Promise<Map<string, string[]>> {
  const text = await fs.readFile(join(mimeDir, "subclasses"), "utf8").catch(() => "");
  const parents = new Map<string, string[]>();
  for (const line of text.split("\n")) {
    const [child, parent] = line.trim().split(/\s+/);
    if (parent) parents.set(child, [...(parents.get(child) ?? []), parent]);
  }
  return parents;
}

/**
 * The extensions of a filter's files, lowercase and without the dot, as the desktop's file dialog takes them. Undefined
 * when the filter is for every file, or has a rule that no extension says: the dialog then hides nothing.
 */
export async function extensionsOf(
  filter: FileFilter,
  profile: string,
  mimeDir: string = IMAGE_MIME_DIR,
): Promise<string[] | undefined> {
  const found = new Set<string>();
  const types: string[] = [];
  for (const [kind, text] of filter[1]) {
    if (kind !== GLOB) {
      types.push(text.toLowerCase());
      continue;
    }
    const extension = extensionOfGlob(text);
    if (extension === null) return undefined;
    found.add(extension);
  }
  if (types.length > 0) {
    const [known, parents] = await Promise.all([loadGlobs(profile, mimeDir), parentsOf(mimeDir)]);
    if (!("globs" in known)) return undefined;
    for (const wanted of types) {
      const claims = [...known.globs].filter(([type]) => isKindOf(type, wanted, parents)).flatMap(([, c]) => c);
      if (claims.length === 0) return undefined;
      for (const claim of claims) found.add(claim);
    }
  }
  return found.size > 0 ? [...found] : undefined;
}
