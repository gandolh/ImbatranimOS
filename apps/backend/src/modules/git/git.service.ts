import {
  BadRequestException,
  Injectable,
  NotFoundException,
  PayloadTooLargeException,
  RequestTimeoutException,
  ServiceUnavailableException,
} from "@nestjs/common";
import * as fs from "fs/promises";
import { join, relative, sep } from "path";
import type { AppIdentity } from "../app-identity/app-identity.types";
import { FilesService } from "../files/files.service";
import { childEnv } from "../../child-env";

type ExecaFn = typeof import("execa").execa;
let execaFn: ExecaFn | null = null;
async function getExeca(): Promise<ExecaFn> {
  if (!execaFn) {
    ({ execa: execaFn } = await import("execa"));
  }
  return execaFn;
}

const GIT_TIMEOUT_MS = Number(process.env.GIT_TIMEOUT_MS) || 15_000;
const GIT_MAX_BUFFER = Number(process.env.GIT_MAX_BUFFER) || 10 * 1024 * 1024;
const DEFAULT_LOG_LIMIT = 50;
const MAX_LOG_LIMIT = 500;
const MAX_PATCH_BYTES = 1024 * 1024;

const GIT_ENV = {
  GIT_TERMINAL_PROMPT: "0",
  GIT_LITERAL_PATHSPECS: "1",
  GIT_OPTIONAL_LOCKS: "0",
} as const;

export interface GitStatusEntry {
  index: string;
  worktree: string;
  path: string;
  origPath?: string;
  staged: boolean;
}

export interface GitCommit {
  hash: string;
  authorName: string;
  authorEmail: string;
  date: string;
  subject: string;
}

interface ExecResult {
  stdout: string;
  stderr: string;
  exitCode: number;
}

const FIELD_SEP = "\x1f";
const RECORD_SEP = "\0";

export function isBinaryMissing(result: unknown): boolean {
  if (typeof result !== "object" || result === null) return false;
  const r = result as {
    code?: unknown;
    cause?: { code?: unknown };
    originalMessage?: unknown;
    shortMessage?: unknown;
  };
  if (r.code === "ENOENT") return true;
  if (r.cause?.code === "ENOENT") return true;
  const original = typeof r.originalMessage === "string" ? r.originalMessage : "";
  const short = typeof r.shortMessage === "string" ? r.shortMessage : "";
  return /\bENOENT\b/.test(`${original} ${short}`);
}

export function isTooBig(result: unknown): boolean {
  if (typeof result !== "object" || result === null) return false;
  const r = result as {
    isMaxBuffer?: unknown;
    shortMessage?: unknown;
    originalMessage?: unknown;
  };
  if (r.isMaxBuffer === true) return true;
  const text = `${typeof r.shortMessage === "string" ? r.shortMessage : ""} ${
    typeof r.originalMessage === "string" ? r.originalMessage : ""
  }`;
  return /maxBuffer|ENOBUFS/i.test(text);
}

export function isTimeout(result: unknown): boolean {
  if (typeof result !== "object" || result === null) return false;
  const r = result as { timedOut?: unknown; shortMessage?: unknown };
  if (r.timedOut === true) return true;
  return /timed out/i.test(typeof r.shortMessage === "string" ? r.shortMessage : "");
}

@Injectable()
export class GitService {
  private readonly caller: AppIdentity | null = null;

  constructor(private readonly filesService: FilesService) {}

  as(caller: AppIdentity | null): GitService {
    if (caller === null) return this;
    return Object.create(this, { caller: { value: caller } }) as GitService;
  }

  async exec(cwd: string, args: string[], input?: string): Promise<ExecResult> {
    const execa = await getExeca();
    const result = await execa("git", args, {
      cwd,
      timeout: GIT_TIMEOUT_MS,
      maxBuffer: GIT_MAX_BUFFER,
      env: { ...childEnv(), ...GIT_ENV },
      extendEnv: false,
      reject: false,
      shell: false,
      ...(input === undefined ? {} : { input }),
    });
    if (isBinaryMissing(result)) {
      throw new ServiceUnavailableException("git is not available in this image — the Git app cannot run");
    }
    if (isTooBig(result)) {
      throw new PayloadTooLargeException(
        "That output is too large for the Git app to show — use the Terminal for this one",
      );
    }
    if (isTimeout(result)) {
      throw new RequestTimeoutException(`git took longer than ${Math.round(GIT_TIMEOUT_MS / 1000)}s and was stopped`);
    }
    return {
      stdout: typeof result.stdout === "string" ? result.stdout : "",
      stderr: typeof result.stderr === "string" ? result.stderr : "",
      exitCode: typeof result.exitCode === "number" ? result.exitCode : 1,
    };
  }

  private git(subcommand: string, ...rest: string[]): string[] {
    return ["-c", "core.pager=cat", "-c", "color.ui=never", "--no-pager", subcommand, ...rest];
  }

  async resolveRepo(root: string, path?: string): Promise<string> {
    const { rootDir, abs } = await this.filesService.resolveSafe(root, path ?? "");

    const stat = await fs.stat(abs).catch(() => null);
    if (!stat || !stat.isDirectory()) {
      throw new NotFoundException("Repository directory not found");
    }

    const res = await this.exec(abs, this.git("rev-parse", "--is-inside-work-tree"));
    if (res.exitCode !== 0 || res.stdout.trim() !== "true") {
      throw new NotFoundException("Not a git work tree");
    }

    const top = await this.exec(abs, this.git("rev-parse", "--show-toplevel"));
    if (top.exitCode === 0 && top.stdout.trim()) {
      const realTop = await fs.realpath(top.stdout.trim()).catch(() => null);
      const realRoot = await fs.realpath(rootDir).catch(() => rootDir);
      if (!realTop || (realTop !== realRoot && !realTop.startsWith(realRoot + sep))) {
        throw new NotFoundException("Repository top-level is outside the allowed root");
      }
      if (this.caller !== null) {
        const key = join(rootDir, relative(realRoot, realTop));
        for (const op of ["list", "write"] as const) {
          this.filesService.assertCan(this.caller, op, key, root, path ?? "");
        }
      }
    } else if (this.caller !== null) {
      throw new NotFoundException("Not a git work tree");
    }
    return abs;
  }

  async status(root: string, path?: string): Promise<{ entries: GitStatusEntry[] }> {
    const cwd = await this.resolveRepo(root, path);
    const res = await this.exec(cwd, this.git("status", "--porcelain=v1", "-z", "--untracked-files=all"));
    if (res.exitCode !== 0) {
      throw new BadRequestException(res.stderr.trim() || "git status failed");
    }
    return { entries: this.parseStatus(res.stdout) };
  }

  async log(root: string, path?: string, limit?: number): Promise<{ commits: GitCommit[] }> {
    const cwd = await this.resolveRepo(root, path);
    const n = Math.min(Math.max(Math.trunc(limit ?? DEFAULT_LOG_LIMIT), 1), MAX_LOG_LIMIT);
    const format = ["%H", "%an", "%ae", "%at", "%s"].join(FIELD_SEP);
    const res = await this.exec(cwd, this.git("log", "-z", `--max-count=${n}`, `--pretty=format:${format}`));
    if (res.exitCode !== 0) {
      return { commits: [] };
    }
    return { commits: this.parseLog(res.stdout) };
  }

  async diff(root: string, path?: string, staged?: boolean, file?: string): Promise<{ diff: string }> {
    const cwd = await this.resolveRepo(root, path);
    const rest: string[] = [];
    if (staged) rest.push("--staged");
    rest.push("--");
    if (file) {
      this.assertPathspec(file);
      rest.push(file);
    }
    const res = await this.exec(cwd, this.git("diff", ...rest));
    if (res.exitCode !== 0) {
      throw new BadRequestException(res.stderr.trim() || "git diff failed");
    }
    return { diff: res.stdout };
  }

  async stage(root: string, paths: string[], path?: string): Promise<{ entries: GitStatusEntry[] }> {
    const cwd = await this.resolveRepo(root, path);
    this.assertPaths(paths);
    const res = await this.exec(cwd, this.git("add", "--", ...paths));
    if (res.exitCode !== 0) {
      throw new BadRequestException(res.stderr.trim() || "git add failed");
    }
    return this.status(root, path);
  }

  async unstage(root: string, paths: string[], path?: string): Promise<{ entries: GitStatusEntry[] }> {
    const cwd = await this.resolveRepo(root, path);
    this.assertPaths(paths);
    const res = await this.exec(cwd, this.git("reset", "--", ...paths));
    if (res.exitCode !== 0) {
      throw new BadRequestException(res.stderr.trim() || "git reset failed");
    }
    return this.status(root, path);
  }

  async commit(root: string, message: string, path?: string): Promise<{ output: string }> {
    const cwd = await this.resolveRepo(root, path);
    const msg = message.trim();
    if (!msg) {
      throw new BadRequestException("Commit message required");
    }
    const res = await this.exec(cwd, this.git("commit", "-m", msg));
    if (res.exitCode !== 0) {
      throw new BadRequestException(res.stderr.trim() || res.stdout.trim() || "git commit failed");
    }
    return { output: res.stdout.trim() };
  }

  async branches(
    root: string,
    path?: string,
  ): Promise<{
    branches: { name: string; current: boolean }[];
    current: string | null;
    detached: boolean;
    dirty: boolean;
  }> {
    const cwd = await this.resolveRepo(root, path);
    const res = await this.exec(
      cwd,
      this.git("for-each-ref", "--format=%(refname:short)", "--sort=refname", "refs/heads"),
    );
    if (res.exitCode !== 0) {
      throw new BadRequestException(res.stderr.trim() || "git branch failed");
    }
    const names = res.stdout
      .split("\n")
      .map((l) => l.trim())
      .filter((l) => l !== "");

    const head = await this.exec(cwd, this.git("symbolic-ref", "--quiet", "--short", "HEAD"));
    const current = head.exitCode === 0 ? head.stdout.trim() : null;

    const status = await this.exec(cwd, this.git("status", "--porcelain=v1", "-z", "--untracked-files=no"));
    return {
      branches: names.map((name) => ({ name, current: name === current })),
      current,
      detached: current === null,
      dirty: status.stdout.length > 0,
    };
  }

  async createBranch(root: string, name: string, path?: string): Promise<{ current: string }> {
    const cwd = await this.resolveRepo(root, path);
    this.assertRefName(name);
    const res = await this.exec(cwd, this.git("switch", "--create", name));
    if (res.exitCode !== 0) {
      throw new BadRequestException(res.stderr.trim() || res.stdout.trim() || "git switch --create failed");
    }
    return { current: name };
  }

  async switchBranch(root: string, name: string, path?: string): Promise<{ current: string }> {
    const cwd = await this.resolveRepo(root, path);
    this.assertRefName(name);
    const res = await this.exec(cwd, this.git("switch", name));
    if (res.exitCode !== 0) {
      throw new BadRequestException(res.stderr.trim() || res.stdout.trim() || "git switch failed");
    }
    return { current: name };
  }

  async discard(root: string, paths: string[], path?: string): Promise<{ entries: GitStatusEntry[] }> {
    const cwd = await this.resolveRepo(root, path);
    this.assertPaths(paths);

    const { entries } = await this.status(root, path);
    const untracked = new Set(entries.filter((e) => e.index === "?").map((e) => e.path));
    const blocked = paths.filter((p) => untracked.has(p));
    if (blocked.length > 0) {
      throw new BadRequestException(
        `Not tracked by git, so there is nothing to restore: ${blocked.join(", ")}. Delete it in Files instead.`,
      );
    }

    const res = await this.exec(cwd, this.git("restore", "--worktree", "--", ...paths));
    if (res.exitCode !== 0) {
      throw new BadRequestException(res.stderr.trim() || "git restore failed");
    }
    return this.status(root, path);
  }

  async stashList(root: string, path?: string): Promise<{ stashes: { index: number; label: string }[] }> {
    const cwd = await this.resolveRepo(root, path);
    const res = await this.exec(cwd, this.git("stash", "list", "-z", "--pretty=format:%gd%x1f%s"));
    if (res.exitCode !== 0) return { stashes: [] };
    const stashes = res.stdout
      .split(RECORD_SEP)
      .filter((rec) => rec.length > 0)
      .map((rec, index) => {
        const [, subject] = rec.split(FIELD_SEP);
        return { index, label: subject ?? rec };
      });
    return { stashes };
  }

  async stashPush(root: string, message?: string, path?: string): Promise<{ output: string }> {
    const cwd = await this.resolveRepo(root, path);
    const msg = (message ?? "").trim();
    const args = msg ? ["push", "-m", msg] : ["push"];
    const res = await this.exec(cwd, this.git("stash", ...args));
    if (res.exitCode !== 0) {
      throw new BadRequestException(res.stderr.trim() || res.stdout.trim() || "git stash failed");
    }
    const out = res.stdout.trim();
    if (/no local changes/i.test(out)) {
      throw new BadRequestException("There is nothing to stash");
    }
    return { output: out };
  }

  async stashPop(root: string, index?: number, path?: string): Promise<{ output: string }> {
    const cwd = await this.resolveRepo(root, path);
    const rest = ["pop"];
    if (index !== undefined) {
      const n = Math.trunc(index);
      if (!Number.isFinite(n) || n < 0 || n > 999) {
        throw new BadRequestException("Invalid stash index");
      }
      rest.push(`stash@{${n}}`);
    }
    const res = await this.exec(cwd, this.git("stash", ...rest));
    if (res.exitCode !== 0) {
      throw new BadRequestException(res.stderr.trim() || res.stdout.trim() || "git stash pop failed");
    }
    return { output: res.stdout.trim() };
  }

  async lastCommitMessage(root: string, path?: string): Promise<{ message: string }> {
    const cwd = await this.resolveRepo(root, path);
    const res = await this.exec(cwd, this.git("log", "-1", "--pretty=format:%B"));
    return {
      message: res.exitCode === 0 ? res.stdout.replace(/\n+$/, "") : "",
    };
  }

  async amend(root: string, message: string, path?: string): Promise<{ output: string }> {
    const cwd = await this.resolveRepo(root, path);
    const msg = message.trim();
    if (!msg) throw new BadRequestException("Commit message required");
    const res = await this.exec(cwd, this.git("commit", "--amend", "-m", msg));
    if (res.exitCode !== 0) {
      throw new BadRequestException(res.stderr.trim() || res.stdout.trim() || "git commit --amend failed");
    }
    return { output: res.stdout.trim() };
  }

  async applyPatch(
    root: string,
    patch: string,
    reverse?: boolean,
    path?: string,
  ): Promise<{ entries: GitStatusEntry[] }> {
    const cwd = await this.resolveRepo(root, path);
    this.assertPatch(patch);
    const rest = ["--cached"];
    if (reverse) rest.push("--reverse");
    rest.push("--unidiff-zero", "-");
    const res = await this.exec(cwd, this.git("apply", ...rest), patch);
    if (res.exitCode !== 0) {
      throw new BadRequestException(
        res.stderr.trim() || "That hunk no longer applies — the file changed underneath it. Refresh and try again.",
      );
    }
    return this.status(root, path);
  }

  parseStatus(stdout: string): GitStatusEntry[] {
    const tokens = stdout.split(RECORD_SEP);
    const entries: GitStatusEntry[] = [];
    for (let i = 0; i < tokens.length; i++) {
      const token = tokens[i];
      if (token.length < 3) continue;
      const index = token[0];
      const worktree = token[1];
      const path = token.slice(3);
      let origPath: string | undefined;
      if (index === "R" || index === "C") {
        origPath = tokens[i + 1];
        i++;
      }
      entries.push({
        index,
        worktree,
        path,
        origPath,
        staged: index !== " " && index !== "?" && index !== "!",
      });
    }
    return entries;
  }

  parseLog(stdout: string): GitCommit[] {
    return stdout
      .split(RECORD_SEP)
      .filter((rec) => rec.length > 0)
      .map((rec) => {
        const [hash, authorName, authorEmail, at, subject] = rec.split(FIELD_SEP);
        const epoch = Number(at);
        return {
          hash: hash ?? "",
          authorName: authorName ?? "",
          authorEmail: authorEmail ?? "",
          date: Number.isFinite(epoch) ? new Date(epoch * 1000).toISOString() : "",
          subject: subject ?? "",
        };
      });
  }

  private assertPaths(paths: string[]): void {
    if (!Array.isArray(paths) || paths.length === 0) {
      throw new BadRequestException("paths must be a non-empty array");
    }
    for (const p of paths) this.assertPathspec(p);
  }

  private assertPathspec(p: string): void {
    if (typeof p !== "string" || p.length === 0 || p.includes("\0")) {
      throw new BadRequestException("Invalid pathspec");
    }
  }

  private assertRepoRelPath(p: string): void {
    this.assertPathspec(p);
    if (p.startsWith("-")) {
      throw new BadRequestException("Invalid path");
    }
    if (p.startsWith("/") || /^[A-Za-z]:/.test(p)) {
      throw new BadRequestException("Path must be relative to the repository");
    }
    if (p.split("/").includes("..")) {
      throw new BadRequestException("Path must not leave the repository");
    }
  }

  async showAtHead(
    root: string,
    path: string | undefined,
    file: string,
  ): Promise<{ content: string; exists: boolean }> {
    const cwd = await this.resolveRepo(root, path);
    this.assertRepoRelPath(file);
    const res = await this.exec(cwd, this.git("show", `HEAD:${file}`));
    if (res.exitCode !== 0) {
      const err = res.stderr.toLowerCase();
      if (
        err.includes("does not exist") ||
        err.includes("exists on disk, but not in") ||
        err.includes("invalid object name") ||
        err.includes("unknown revision")
      ) {
        return { content: "", exists: false };
      }
      throw new BadRequestException(res.stderr.trim() || "git show failed");
    }
    return { content: res.stdout, exists: true };
  }

  private assertPatch(patch: string): void {
    if (typeof patch !== "string" || patch.trim() === "") {
      throw new BadRequestException("Empty patch");
    }
    if (patch.includes("\0")) {
      throw new BadRequestException("Invalid patch");
    }
    if (patch.length > MAX_PATCH_BYTES) {
      throw new BadRequestException("That hunk is too large to stage on its own");
    }
    if (!/^(diff --git |--- )/m.test(patch)) {
      throw new BadRequestException("That does not look like a diff");
    }
  }

  private assertRefName(name: string): void {
    const invalid = () =>
      new BadRequestException(
        "Invalid branch name — letters, digits, and - _ / . are allowed, and it cannot start with a dash",
      );
    if (typeof name !== "string") throw invalid();
    const n = name.trim();
    if (n.length === 0 || n.length > 255) throw invalid();
    if (n.startsWith("-") || n.startsWith(".")) throw invalid();

    if (/[\0-\x20\x7f~^:?*[\\]/.test(n)) throw invalid();
    if (n.includes("..") || n.includes("@{") || n === "@") throw invalid();
    if (n.includes("//") || n.endsWith("/") || n.endsWith(".")) throw invalid();
    if (n.split("/").some((part) => part === "" || part.endsWith(".lock"))) {
      throw invalid();
    }
  }
}
