import type { ArchiveListing, FsEntry } from "../types";

const BROWSABLE_RE = /\.(zip|tar|tar\.gz|tgz|tar\.bz2|tbz2?|tar\.xz|txz)$/i;
const LONE_RE = /\.(gz|bz2|xz)$/i;

export function archiveKind(name: string): "browse" | "extract" | null {
  if (BROWSABLE_RE.test(name)) return "browse";
  if (LONE_RE.test(name)) return "extract";
  return null;
}

export function loneOutputName(name: string): string | null {
  if (archiveKind(name) !== "extract") return null;
  const out = name.replace(LONE_RE, "");
  return out === "" || out === "." || out === ".." ? null : out;
}

export function normaliseEntryName(name: string): string {
  return name.replace(/^(\.\/|\/)+/, "").replace(/\/+$/, "");
}

export function folderEntries(listing: ArchiveListing, inner: string): FsEntry[] {
  const out = new Map<string, FsEntry>();
  for (const e of listing.entries) {
    const full = normaliseEntryName(e.name);
    if (full === "") continue;
    if (inner !== "" && !full.startsWith(`${inner}/`)) continue;
    const rest = inner === "" ? full : full.slice(inner.length + 1);
    if (rest === "") continue;
    const slash = rest.indexOf("/");
    const name = slash === -1 ? rest : rest.slice(0, slash);
    const path = inner === "" ? name : `${inner}/${name}`;
    const isDir = slash !== -1 || e.directory;
    if (isDir) {
      out.set(name, { name, path, type: "directory", size: 0, modifiedAt: e.modified ?? "" });
    } else {
      out.set(name, { name, path, type: "file", size: e.size ?? 0, modifiedAt: e.modified ?? "" });
    }
  }
  return [...out.values()];
}

export function entryNamesFor(listing: ArchiveListing, paths: readonly string[]): string[] {
  const wanted = new Set(paths);
  const names: string[] = [];
  for (const e of listing.entries) {
    const full = normaliseEntryName(e.name);
    for (const p of wanted) {
      if (full === p || full.startsWith(`${p}/`)) {
        names.push(e.name);
        break;
      }
    }
  }
  return names;
}

export function crumbTarget(
  archivePath: string,
  clicked: string,
): { leave: true; path: string } | { leave: false; inner: string } {
  if (clicked === archivePath) return { leave: false, inner: "" };
  if (clicked === "" || archivePath.startsWith(`${clicked}/`)) return { leave: true, path: clicked };
  return { leave: false, inner: clicked.slice(archivePath.length + 1) };
}

export function uniqueArchiveName(base: string, existing: readonly string[]): string {
  const taken = new Set(existing);
  for (let n = 1; ; n++) {
    const name = n === 1 ? `${base}.zip` : `${base} (${n}).zip`;
    if (!taken.has(name)) return name;
  }
}
