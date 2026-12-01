import { readFileSync } from "fs";
import { join, posix } from "path";
import { z } from "zod";

import { isInnerPath, VERIFIED_FILE } from "./catalog";
import { parseSourceUrl } from "./source-url";

const COMMIT = /^[0-9a-f]{40}$/;

const entrySchema = z.strictObject({
  repo: z.string().min(1).max(500),
  subdir: z.string().min(1).max(500).refine(isInnerPath, "must be a folder inside the repository").optional(),
  commit: z.string().regex(COMMIT, "must be a full 40-character commit id"),
  note: z.string().max(300).default(""),
});

const fileSchema = z.strictObject({
  from: z.literal("imbatranim-apps"),
  commit: z.string().regex(COMMIT, "must be a full 40-character commit id"),
  apps: z.array(entrySchema).max(1000),
});

export interface VerifiedApp {
  repo: string;
  subdir: string | null;
  commit: string;
  note: string;
}

export interface VerifiedList {
  commit: string | null;
  apps: VerifiedApp[];
  problem: string | null;
}

function normalSubdir(subdir: string | null | undefined): string | null {
  if (!subdir) return null;
  const p = posix.normalize(subdir).replace(/\/+$/, "");
  return p === "." || p === "" ? null : p;
}

export function loadVerified(dir: string, options: { allowLocalRepos: boolean }): VerifiedList {
  const none = (problem: string | null): VerifiedList => ({
    commit: null,
    apps: [],
    problem,
  });
  let text: string;
  try {
    text = readFileSync(join(dir, VERIFIED_FILE), "utf8");
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code === "ENOENT") return none(null);
    return none(`could not be read: ${(err as Error).message}`);
  }
  return parseVerified(text, options);
}

export function parseVerified(text: string, options: { allowLocalRepos: boolean }): VerifiedList {
  const none = (problem: string): VerifiedList => ({
    commit: null,
    apps: [],
    problem,
  });
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch (err) {
    return none(`not JSON: ${(err as Error).message}`);
  }
  const parsed = fileSchema.safeParse(raw);
  if (!parsed.success) {
    const issue = parsed.error.issues[0];
    return none(`${issue.path.join(".") || "(root)"}: ${issue.message}`);
  }
  const apps: VerifiedApp[] = [];
  const seen = new Set<string>();
  for (const [i, entry] of parsed.data.apps.entries()) {
    let repo: string;
    try {
      const url = parseSourceUrl(entry.repo, options);
      if (url.refPath.length > 0) throw new Error("names a branch");
      repo = url.repo;
    } catch {
      return none(`apps.${i}.repo: must be a repository's address, like https://github.com/<owner>/<repo>`);
    }
    const subdir = normalSubdir(entry.subdir);
    const key = `${repo}#${subdir ?? ""}`;
    if (seen.has(key)) {
      return none(`apps.${i}: ${entry.repo} is listed twice`);
    }
    seen.add(key);
    apps.push({ repo, subdir, commit: entry.commit, note: entry.note });
  }
  return { commit: parsed.data.commit, apps, problem: null };
}

export function verifiedEntry(list: VerifiedList, repo: string, subdir: string | null): VerifiedApp | null {
  const folder = normalSubdir(subdir);
  return list.apps.find((a) => a.repo === repo && a.subdir === folder) ?? null;
}

export function isVerified(
  list: VerifiedList,
  source: { repo: string; subdir: string | null; commit: string },
): boolean {
  return verifiedEntry(list, source.repo, source.subdir)?.commit === source.commit;
}
