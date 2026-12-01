import { required } from "../../lib/required";
import { createHash } from "crypto";

export interface AppSource {
  url: string;
  repo: string;
  ref: string | null;
  commit: string;
  subdir: string | null;
}

export interface ParsedSourceUrl {
  repo: string;
  refPath: string[];
}

export class SourceUrlError extends Error {}

export const ONLY_GITHUB = "Only github.com URLs can be installed for now.";
const NOT_A_REPO =
  "That is not a repository URL. Paste https://github.com/<owner>/<repo>, or …/tree/<branch>/<folder> for an app in a folder.";

const NAME = /^[A-Za-z0-9_.-]+$/;
const FULL_SHA = /^[0-9a-fA-F]{40}$/;
const REF_LINE = /^([0-9a-f]{40})\t(\S+)$/;
const PEELED = "^{}";
const MAX_SEGMENTS = 32;
const MAX_URL_LENGTH = 2000;

export function parseSourceUrl(input: string, options: { allowLocalRepos: boolean }): ParsedSourceUrl {
  const text = input.trim();
  if (text === "" || text.length > MAX_URL_LENGTH || /[\s\\]/.test(text) || hasControl(text)) {
    throw new SourceUrlError(NOT_A_REPO);
  }
  if (/^file:/i.test(text)) {
    if (!options.allowLocalRepos) throw new SourceUrlError(ONLY_GITHUB);
    return parseFileUrl(text);
  }
  const withScheme = /^[a-z][a-z0-9+.-]*:\/\//i.test(text) ? text : `https://${text}`;
  let url: URL;
  try {
    url = new URL(withScheme);
  } catch {
    throw new SourceUrlError(NOT_A_REPO);
  }
  if (url.hostname.toLowerCase() !== "github.com") {
    throw new SourceUrlError(ONLY_GITHUB);
  }
  if (url.protocol !== "https:") {
    throw new SourceUrlError("Use the https:// address of the repository on github.com.");
  }
  if (url.username || url.password || url.port) {
    throw new SourceUrlError(
      "That URL carries a user name, a password or a port. Paste the plain https://github.com/<owner>/<repo> address.",
    );
  }

  const rawPath = required(/^[a-z][a-z0-9+.-]*:\/\/[^/?#]*([^?#]*)/i.exec(withScheme), "the URL")[1];
  const segments = rawPath.split("/").slice(1);
  if (segments.length > 0 && segments[segments.length - 1] === "") {
    segments.pop();
  }
  const [owner, repoName, tree, ...rest] = segments;
  if (owner === undefined || repoName === undefined) {
    throw new SourceUrlError(NOT_A_REPO);
  }
  const repo = repoName.replace(/\.git$/i, "");
  for (const name of [owner, repo]) {
    if (!NAME.test(name) || name === "." || name === "..") {
      throw new SourceUrlError(NOT_A_REPO);
    }
  }
  if (tree !== undefined && (tree !== "tree" || rest.length === 0)) {
    throw new SourceUrlError(NOT_A_REPO);
  }
  return {
    repo: `https://github.com/${owner.toLowerCase()}/${repo.toLowerCase()}`,
    refPath: decodeSegments(rest),
  };
}

function parseFileUrl(text: string): ParsedSourceUrl {
  let url: URL;
  try {
    url = new URL(text);
  } catch {
    throw new SourceUrlError(NOT_A_REPO);
  }
  const hashAt = text.indexOf("#");
  const rawPath = (hashAt === -1 ? text : text.slice(0, hashAt)).replace(/^file:\/\/[^/]*/i, "");
  if (
    url.host !== "" ||
    url.search !== "" ||
    !rawPath.startsWith("/") ||
    rawPath.split("/").some((s) => s === "." || s === "..")
  ) {
    throw new SourceUrlError("A local repository is file:///absolute/path[#<ref>[/<folder>]].");
  }
  const path = rawPath.replace(/\/+$/, "") || "/";
  const fragment = hashAt === -1 ? "" : text.slice(hashAt + 1);
  const refPath = fragment === "" ? [] : fragment.split("/");
  if (refPath.length > 0 && refPath[refPath.length - 1] === "") refPath.pop();
  return { repo: `file://${path}`, refPath: decodeSegments(refPath) };
}

function decodeSegments(raw: string[]): string[] {
  if (raw.length > MAX_SEGMENTS) throw new SourceUrlError(NOT_A_REPO);
  return raw.map((segment) => {
    let decoded: string;
    try {
      decoded = decodeURIComponent(segment);
    } catch {
      throw new SourceUrlError(NOT_A_REPO);
    }
    if (decoded === "" || decoded === "." || decoded === ".." || /[/\\]/.test(decoded) || hasControl(decoded)) {
      throw new SourceUrlError(NOT_A_REPO);
    }
    return decoded;
  });
}

function hasControl(text: string): boolean {
  for (let i = 0; i < text.length; i++) {
    const c = text.charCodeAt(i);
    if (c < 0x20 || c === 0x7f) return true;
  }
  return false;
}

export function lsRemotePatterns(refPath: string[]): string[] {
  if (refPath.length === 0 || FULL_SHA.test(refPath[0])) return [];
  const patterns: string[] = [];
  for (let k = 1; k <= refPath.length; k++) {
    const name = refPath.slice(0, k).join("/");
    patterns.push(`refs/heads/${name}`, `refs/tags/${name}`, `refs/tags/${name}^{}`);
  }
  return patterns;
}

export function isCommitRefPath(refPath: string[]): boolean {
  return refPath.length > 0 && FULL_SHA.test(refPath[0]);
}

export function commitTipLines(commit: string): (line: string) => boolean {
  const sha = commit.toLowerCase();
  const kept = new Set<string>();
  return (line) => {
    const m = REF_LINE.exec(line);
    if (!m) return false;
    if (m[1] === sha) {
      kept.add(m[2]);
      return true;
    }
    return m[2].endsWith(PEELED) && kept.has(m[2].slice(0, -PEELED.length));
  };
}

function tipCommits(refs: ReadonlyMap<string, string>): Set<string> {
  const tips = new Set<string>();
  for (const [ref, sha] of refs) {
    if (ref.startsWith("refs/heads/") && !ref.endsWith(PEELED)) {
      tips.add(sha);
    } else if (ref.startsWith("refs/tags/")) {
      if (ref.endsWith(PEELED) || !refs.has(`${ref}${PEELED}`)) tips.add(sha);
    }
  }
  return tips;
}

export interface ResolvedRef {
  ref: string | null;
  commit: string;
  subdir: string | null;
}

export function resolveRef(lsRemoteOutput: string, refPath: string[], repo: string): ResolvedRef {
  const refs = new Map<string, string>();
  let headTarget: string | null = null;
  for (const line of lsRemoteOutput.split("\n")) {
    const symref = /^ref: (\S+)\tHEAD$/.exec(line);
    if (symref) {
      headTarget = symref[1];
      continue;
    }
    const m = REF_LINE.exec(line);
    if (m) refs.set(m[2], m[1]);
  }
  const subdirOf = (rest: string[]) => (rest.length ? rest.join("/") : null);

  if (refPath.length === 0) {
    const commit = refs.get("HEAD");
    if (!commit) {
      throw new SourceUrlError(`${repo} has no default branch to install.`);
    }
    const branch = headTarget?.startsWith("refs/heads/") ? headTarget.slice("refs/heads/".length) : null;
    return { ref: branch, commit, subdir: null };
  }

  if (FULL_SHA.test(refPath[0])) {
    const commit = refPath[0].toLowerCase();
    if (!tipCommits(refs).has(commit)) {
      throw new SourceUrlError(
        `That commit is not the tip of any branch or tag of ${repo}. Install from a branch or tag URL instead.`,
      );
    }
    return { ref: commit, commit, subdir: subdirOf(refPath.slice(1)) };
  }

  for (let k = refPath.length; k >= 1; k--) {
    const name = refPath.slice(0, k).join("/");
    const commit = refs.get(`refs/heads/${name}`) ?? refs.get(`refs/tags/${name}^{}`) ?? refs.get(`refs/tags/${name}`);
    if (commit) {
      return { ref: name, commit, subdir: subdirOf(refPath.slice(k)) };
    }
  }

  const asked = refPath.join("/");
  if (/^[0-9a-f]{4,39}$/i.test(refPath[0])) {
    throw new SourceUrlError(
      `There is no branch or tag "${refPath[0]}" in ${repo}. A commit needs its full 40-character id.`,
    );
  }
  throw new SourceUrlError(
    refPath.length === 1
      ? `There is no branch or tag "${asked}" in ${repo}.`
      : `No branch or tag in ${repo} matches the start of "${asked}".`,
  );
}

export function sourceUrl(repo: string, askedRef: string | null, subdir: string | null): string {
  if (askedRef === null) return repo;
  const path = [...askedRef.split("/"), ...(subdir ? subdir.split("/") : [])].map(encodeURIComponent).join("/");
  return repo.startsWith("file:") ? `${repo}#${path}` : `${repo}/tree/${path}`;
}

export function deriveAppId(repo: string, subdir: string | null): string {
  const hash = createHash("sha256")
    .update(`${repo}#${subdir ?? ""}`)
    .digest("hex");
  return `x-${hash.slice(0, 12)}`;
}

export function isUrlAppId(id: string): boolean {
  return id.startsWith("x-");
}
