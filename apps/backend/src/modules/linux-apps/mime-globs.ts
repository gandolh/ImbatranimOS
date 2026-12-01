import { promises as fs } from "fs";
import { join } from "path";

export function claimOfGlob(glob: string, caseSensitive = false): string | null {
  if (caseSensitive) return null;
  const g = glob.toLowerCase();
  const ext = /^\*\.([a-z0-9_+-]+)$/.exec(g);
  if (ext) return ext[1];
  if (/^[a-z0-9_+-][a-z0-9_.+-]*$/.test(g)) return g;
  return null;
}

export type MimeGlobs = Map<string, string[]>;

export function parseGlobs(text: string): MimeGlobs {
  const out: MimeGlobs = new Map();
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim();
    if (line === "" || line.startsWith("#")) continue;
    const parts = line.split(":");
    const [type, glob, flags] =
      parts.length >= 3 && /^\d+$/.test(parts[0]) ? [parts[1], parts[2], parts[3] ?? ""] : [parts[0], parts[1], ""];
    if (!type || !glob) continue;
    const claim = claimOfGlob(glob, flags.split(",").includes("cs"));
    if (!claim) continue;
    const claims = out.get(type.toLowerCase()) ?? [];
    if (!claims.includes(claim)) claims.push(claim);
    out.set(type.toLowerCase(), claims);
  }
  return out;
}

export function claimsOf(globs: MimeGlobs, mimeTypes: readonly string[]): string[] {
  const out = new Set<string>();
  for (const t of mimeTypes) for (const c of globs.get(t) ?? []) out.add(c);
  return [...out];
}

export const IMAGE_MIME_DIR = "/usr/share/mime";

export async function loadGlobs(
  profile: string,
  fallbackDir: string = IMAGE_MIME_DIR,
): Promise<{ globs: MimeGlobs } | { missing: string }> {
  const dirs = [join(profile, "share", "mime"), fallbackDir];
  for (const dir of dirs) {
    for (const name of ["globs2", "globs"]) {
      const text = await fs.readFile(join(dir, name), "utf8").catch(() => null);
      if (text !== null) return { globs: parseGlobs(text) };
    }
  }
  return { missing: `no globs2 in ${dirs.join(" or ")}` };
}
