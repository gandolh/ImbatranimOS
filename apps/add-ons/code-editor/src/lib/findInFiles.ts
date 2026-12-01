import type { SystemHttp } from "@imbatranim/ui";

export type SearchMatch = { line: number; text: string };

export type RawHit = {
  name: string;
  path: string;
  type: "file" | "directory";
  matches?: SearchMatch[];
};

export type FileGroup = {
  path: string;
  name: string;
  dir: string;
  matches: SearchMatch[];
  nameOnly: boolean;
};

export type FindResult = {
  groups: FileGroup[];
  truncated: boolean;
  matchCount: number;
};

export const EMPTY_RESULT: FindResult = { groups: [], truncated: false, matchCount: 0 };

function dirOf(path: string): string {
  const i = path.lastIndexOf("/");
  return i === -1 ? "" : path.slice(0, i);
}

export function groupHits(items: readonly RawHit[]): FindResult {
  const groups: FileGroup[] = [];
  let matchCount = 0;
  for (const hit of items) {
    if (hit.type !== "file") continue;
    const matches = hit.matches ?? [];
    matchCount += matches.length;
    groups.push({
      path: hit.path,
      name: hit.name,
      dir: dirOf(hit.path),
      matches,
      nameOnly: matches.length === 0,
    });
  }
  return { groups, truncated: false, matchCount };
}

export async function runFindInFiles(
  http: SystemHttp,
  args: { root: string; query: string; scope?: string },
): Promise<FindResult> {
  const res = await http.get<{ items: RawHit[]; truncated: boolean }>("/files/search", {
    params: {
      root: args.root,
      query: args.query,
      content: 1,
      matches: 1,
      ...(args.scope ? { path: args.scope } : {}),
    },
  });
  const grouped = groupHits(res.data.items ?? []);
  return { ...grouped, truncated: Boolean(res.data.truncated) };
}
