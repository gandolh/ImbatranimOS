import {
  BadRequestException,
  Injectable,
  NotFoundException,
  PayloadTooLargeException,
  RequestTimeoutException,
  ServiceUnavailableException,
} from "@nestjs/common";
import { isAscii, isUtf8 } from "buffer";
import * as fs from "fs/promises";
import { join, relative, sep } from "path";
import type { AppIdentity } from "../app-identity/app-identity.types";
import { FilesService } from "../files/files.service";
import { childEnv } from "../../child-env";
import { patchParts } from "./patch-parts";
import { decodeText, encodeOldText, isOldText, splitDiff } from "./text-encoding";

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
/** How many files of one patch git is asked about. Each one costs a few calls. */
const MAX_FILES_ASKED = 50;
const HUNK_IS_STALE = "That hunk no longer applies because the file changed underneath it. Refresh and try again.";

const GIT_ENV = {
  GIT_TERMINAL_PROMPT: "0",
  GIT_LITERAL_PATHSPECS: "1",
  GIT_OPTIONAL_LOCKS: "0",
} as const;

export interface GitStatusEntry {
  /** Index (staged) status char, e.g. 'M', 'A', 'D', 'R', '?', ' '. */
  index: string;
  /** Work-tree (unstaged) status char. */
  worktree: string;
  /** Current path (the new name for a rename). */
  path: string;
  /** Original path for a rename/copy, if any. */
  origPath?: string;
  /** True when the index side shows a staged change (not '?'/'!'/' '). */
  staged: boolean;
}

export interface GitStatus {
  /** The repository's top as a path under the root that was asked for; "" when the root itself is the repository. */
  top: string;
  /** Every change in the repository, by its path from `top`, whichever folder of it was opened. */
  entries: GitStatusEntry[];
}

export interface GitCommit {
  hash: string;
  authorName: string;
  authorEmail: string;
  date: string;
  subject: string;
}

interface ExecResult<Out = string> {
  stdout: Out;
  stderr: string;
  exitCode: number;
}

const FIELD_SEP = "\x1f";
const RECORD_SEP = "\0";

/**
 * True when a spawn failed because the binary itself is not on PATH.
 *
 * We run execa with `reject: false` so git's benign non-zero exits (e.g.
 * "nothing to commit") come back as results. That also swallows a missing
 * binary: the result carries no exitCode and an empty stderr, which the
 * mapping below would flatten to `exitCode: 1` with no message — every Git
 * operation failing with nothing to show the user. That is precisely how the
 * shipped image behaved, since its prod stage installed no git.
 *
 * execa reports this as `code: 'ENOENT'`, but the property has moved between
 * versions and is nested under `cause` in some module/interop combinations, so
 * check the shapes rather than pin one.
 */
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

/**
 * True when execa aborted the call because output passed `maxBuffer`.
 *
 * The git GUI work's spec: a big `diff` hits the 10 MB cap, and with `reject: false` that
 * arrives as a *result* whose stdout is truncated or empty — indistinguishable from
 * "no changes" unless it is detected here. The user then sees an empty diff pane and
 * concludes the app is broken. Shape-checked rather than pinned to one property,
 * for the same reason as {@link isBinaryMissing}.
 */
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

/** True when the call was killed by the wall-clock cap rather than exiting. */
export function isTimeout(result: unknown): boolean {
  if (typeof result !== "object" || result === null) return false;
  const r = result as { timedOut?: unknown; shortMessage?: unknown };
  if (r.timedOut === true) return true;
  return /timed out/i.test(typeof r.shortMessage === "string" ? r.shortMessage : "");
}

/**
 * Whether the lines of a patch that name its file or have a letter outside ASCII are all in
 * this part of a diff. What stands behind a hunk's numbers is no line of the file.
 */
function hasLinesOf(part: Buffer, patch: Buffer): boolean {
  const lines = (bytes: Buffer) => bytes.toString("latin1").split("\n");
  const there = new Set(lines(part));
  return lines(patch)
    .filter((line) => !line.startsWith("@@ ") && /^(---|\+\+\+) |[\x80-\xff]/.test(line))
    .every((line) => there.has(line));
}

@Injectable()
export class GitService {
  /** The app a call is made for; null is the user. Set by {@link as}. */
  private readonly caller: AppIdentity | null = null;

  constructor(private readonly filesService: FilesService) {}

  /**
   * This service, for one caller: every repo it opens is checked against
   * that app. An app reaches a repo only when it may list and write the
   * repo's whole work tree, its top-level folder: one it was given (picked in
   * the folder chooser) or one in its own folders. A folder given inside a
   * bigger repo doesn't open that repo. The user (null) opens any repo in
   * the jail.
   */
  as(caller: AppIdentity | null): GitService {
    if (caller === null) return this;
    return Object.create(this, { caller: { value: caller } }) as GitService;
  }

  async exec(cwd: string, args: string[], input?: string | Buffer): Promise<ExecResult> {
    const { stdout, stderr, exitCode } = await this.run(cwd, args, false, input);
    return {
      stdout: typeof stdout === "string" ? stdout : "",
      stderr: typeof stderr === "string" ? stderr : "",
      exitCode,
    };
  }

  /**
   * {@link exec} for a call whose output is a file's own bytes. execa's text is without
   * its last line break and has a replacement sign for every byte that is not UTF-8.
   */
  private async execBytes(cwd: string, args: string[], input?: Buffer): Promise<ExecResult<Buffer>> {
    const { stdout, stderr, exitCode } = await this.run(cwd, args, true, input);
    return {
      stdout: Buffer.from(stdout ?? ""),
      stderr: Buffer.from(stderr ?? "").toString("utf8"),
      exitCode,
    };
  }

  /** The one place that starts git, with the same limits for every call. */
  private async run(cwd: string, args: string[], bytes: boolean, input?: string | Buffer) {
    const execa = await getExeca();
    const result = await execa("git", args, {
      cwd,
      timeout: GIT_TIMEOUT_MS,
      maxBuffer: GIT_MAX_BUFFER,
      env: { ...childEnv(), ...GIT_ENV },
      extendEnv: false,
      reject: false,
      shell: false,
      ...(bytes ? { encoding: "buffer" as const, stripFinalNewline: false } : {}),
      ...(input === undefined ? {} : { input }),
    });
    if (isBinaryMissing(result)) {
      throw new ServiceUnavailableException("git is not available in this image, so the Git app cannot run");
    }
    if (isTooBig(result)) {
      throw new PayloadTooLargeException(
        "That output is too large for the Git app to show. Use the Terminal for this one",
      );
    }
    if (isTimeout(result)) {
      throw new RequestTimeoutException(`git took longer than ${Math.round(GIT_TIMEOUT_MS / 1000)}s and was stopped`);
    }
    return {
      stdout: result.stdout,
      stderr: result.stderr,
      exitCode: typeof result.exitCode === "number" ? result.exitCode : 1,
    };
  }

  /**
   * Top-level git args shared by every command: no pager and no colour, so git
   * never blocks on a pager and output is clean text to parse. The subcommand
   * (from the fixed allowlist at each call site) and its args follow.
   */
  private git(subcommand: string, ...rest: string[]): string[] {
    return ["-c", "core.pager=cat", "-c", "color.ui=never", "--no-pager", subcommand, ...rest];
  }

  /**
   * Resolve a {root, path} pair to a jailed absolute directory and confirm it
   * is a git work-tree. The directory comes exclusively from
   * `FilesService.resolveSafe` (NUL reject, lexical + symlink
   * containment) — never a client absolute path. Non-repo / missing dir → 404.
   *
   * Answers the real path of the repository's top, where every command runs:
   * `git status` lists paths from the top, and `diff`, `add`, `reset` and
   * `restore` read them from the folder they run in.
   */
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
      return realTop;
    }
    if (this.caller !== null) {
      throw new NotFoundException("Not a git work tree");
    }
    return fs.realpath(abs);
  }

  /** `realPath`, from {@link resolveRepo}, as a path under the root: a client never gets a path of the machine. */
  private async underRoot(root: string, realPath: string): Promise<string> {
    const { rootDir } = await this.filesService.resolveSafe(root);
    return relative(await fs.realpath(rootDir), realPath);
  }

  async status(root: string, path?: string): Promise<GitStatus> {
    const cwd = await this.resolveRepo(root, path);
    const res = await this.exec(cwd, this.git("status", "--porcelain=v1", "-z", "--untracked-files=all"));
    if (res.exitCode !== 0) {
      throw new BadRequestException(res.stderr.trim() || "git status failed");
    }
    return { top: await this.underRoot(root, cwd), entries: this.parseStatus(res.stdout) };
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

  /**
   * The diff as text, each file's part of it in that file's own encoding.
   *
   * It comes without git's last `\n`, and Git GUI, which cuts one hunk out of it for
   * {@link applyPatch}, adds one. A `\r` before it stays: it belongs to the file's line.
   */
  async diff(root: string, path?: string, staged?: boolean, file?: string): Promise<{ diff: string }> {
    const cwd = await this.resolveRepo(root, path);
    if (file) this.assertPathspec(file);
    const res = await this.diffBytes(cwd, staged === true, file);
    if (res.exitCode !== 0) {
      throw new BadRequestException(res.stderr.trim() || "git diff failed");
    }
    return { diff: splitDiff(res.stdout).map(decodeText).join("").replace(/\n$/, "") };
  }

  /**
   * Git's own diff of one file or of the whole repository, whatever the person's settings
   * are: a hunk of it can be staged only when it is the file's own lines, under the names
   * that `git apply` reads. Never two files in one call: git compares two paths with each
   * other when one is outside the repository.
   */
  private diffBytes(cwd: string, staged: boolean, file?: string): Promise<ExecResult<Buffer>> {
    const own = ["--no-ext-diff", "--no-textconv", "--src-prefix=a/", "--dst-prefix=b/"];
    const paths = file ? [file] : [];
    return this.execBytes(cwd, this.git("diff", ...own, ...(staged ? ["--staged"] : []), "--", ...paths));
  }

  async stage(root: string, paths: string[], path?: string): Promise<GitStatus> {
    const cwd = await this.resolveRepo(root, path);
    this.assertPaths(paths);
    const res = await this.exec(cwd, this.git("add", "--", ...paths));
    if (res.exitCode !== 0) {
      throw new BadRequestException(res.stderr.trim() || "git add failed");
    }
    return this.status(root, path);
  }

  async unstage(root: string, paths: string[], path?: string): Promise<GitStatus> {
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

  /**
   * Branches, plus whether the tree is dirty.
   *
   * `for-each-ref` rather than `branch --list`: it takes an explicit `--format`,
   * so the output is parseable without depending on `branch`'s presentation (the
   * `* ` marker, column alignment, HEAD-detached wording), and it takes no user
   * input at all — the only argument is a literal.
   *
   * `dirty` rides along because the UI needs it to warn **before** a switch, which
   * is where the brief's "dirty-tree guard" belongs. See {@link switchBranch} for
   * why the block is not enforced server-side.
   */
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

  /** Create a branch at HEAD and switch to it. */
  async createBranch(root: string, name: string, path?: string): Promise<{ current: string }> {
    const cwd = await this.resolveRepo(root, path);
    this.assertRefName(name);
    const res = await this.exec(cwd, this.git("switch", "--create", name));
    if (res.exitCode !== 0) {
      throw new BadRequestException(res.stderr.trim() || res.stdout.trim() || "git switch --create failed");
    }
    return { current: name };
  }

  /**
   * Switch to an existing branch.
   *
   * **Deliberately no server-side dirty-tree block**, which is a considered
   * departure from the brief's wording. Git already refuses a switch that would
   * *overwrite* local changes, and it deliberately allows one that carries clean
   * changes across — that second case is a normal, safe, extremely common
   * workflow, and blocking it here would make the app worse than the Terminal it
   * is meant to save you from. So: the warning lives in the UI (which gets
   * `dirty` from {@link branches} and confirms, naming the files at risk), and
   * git's own refusal is surfaced verbatim rather than pre-empted by a guess.
   */
  async switchBranch(root: string, name: string, path?: string): Promise<{ current: string }> {
    const cwd = await this.resolveRepo(root, path);
    this.assertRefName(name);
    const res = await this.exec(cwd, this.git("switch", name));
    if (res.exitCode !== 0) {
      throw new BadRequestException(res.stderr.trim() || res.stdout.trim() || "git switch failed");
    }
    return { current: name };
  }

  /**
   * Discard work-tree changes to tracked files — the most common undo in Git.
   *
   * Tracked files only. An untracked file is not in HEAD, so "restore" has nothing
   * to restore it to: discarding it means *deleting* it, which is `git clean` — a
   * different and more dangerous verb that this brief does not add. The caller is
   * told that plainly rather than being silently given a no-op.
   */
  async discard(root: string, paths: string[], path?: string): Promise<GitStatus> {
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

  /** Stash everything, with an optional message. */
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

  /**
   * Pop a stash entry.
   *
   * The ref is built here as `stash@{n}` from a **validated integer**, never from
   * client text — `n` comes through the DTO as an int and is bounds-checked, so
   * there is no path by which a caller composes their own ref.
   */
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

  /** The previous commit's message, so the amend UI can start from it. */
  async lastCommitMessage(root: string, path?: string): Promise<{ message: string }> {
    const cwd = await this.resolveRepo(root, path);
    const res = await this.exec(cwd, this.git("log", "-1", "--pretty=format:%B"));
    return {
      message: res.exitCode === 0 ? res.stdout.replace(/\n+$/, "") : "",
    };
  }

  /** Replace the previous commit rather than stacking a "fix typo" on top of it. */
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

  /**
   * Stage or unstage a single hunk by applying a patch to the **index only**.
   *
   * This is how every Git GUI does per-hunk staging, and the safety rests on three
   * things, all verified rather than assumed:
   *
   * 1. **`--cached`** — the patch touches the index and never the working tree, so
   *    a bad patch cannot damage a file the user has open.
   * 2. **No `--unsafe-paths`.** Measured against git 2.43: a patch naming
   *    `../outside.txt` is refused with "does not exist in index", and one naming
   *    `../../etc/x` with "invalid path". Git's default *is* the jail here, and the
   *    arg-array test asserts that flag never appears.
   * 3. **The patch goes in on stdin**, so it is never an argument and never a file
   *    on disk — see the `input` parameter on {@link exec}.
   *
   * `--reverse` unstages: applying the same hunk backwards is exactly "take this
   * back out of the index", so one code path serves both directions.
   *
   * The patch arrives as text cut out of a longer diff. {@link patchBytes} finds out which
   * bytes it was and where each hunk belongs.
   */
  async applyPatch(root: string, patch: string, reverse?: boolean, path?: string): Promise<GitStatus> {
    const cwd = await this.resolveRepo(root, path);
    this.assertPatch(patch);
    const rest = ["--cached"];
    if (reverse) rest.push("--reverse");
    rest.push("--unidiff-zero", "-");
    const res = await this.exec(cwd, this.git("apply", ...rest), await this.patchBytes(cwd, patch, reverse === true));
    if (res.exitCode !== 0) {
      throw new BadRequestException(res.stderr.trim() || HUNK_IS_STALE);
    }
    return this.status(root, path);
  }

  /**
   * The patch as git reads it: each hunk with its own place, see {@link patchParts}, and
   * each file's part in the bytes of the diff it was cut from. Plain ASCII is the same in
   * both encodings, so git is asked only about the parts with other letters.
   */
  private async patchBytes(cwd: string, patch: string, staged: boolean): Promise<string | Buffer> {
    const parts = patchParts(patch, staged);
    const asked = parts.filter((part) => !isAscii(Buffer.from(part))).length;
    if (asked === 0) return parts.join("");
    if (asked > MAX_FILES_ASKED) {
      throw new BadRequestException(
        `That patch changes more than ${MAX_FILES_ASKED} files with letters outside ASCII. Stage the files whole`,
      );
    }
    // Every name in the patch is checked before git is asked about any of them.
    await this.filesOf(cwd, Buffer.from(patch));
    const bytes: Buffer[] = [];
    for (const part of parts.map((text) => Buffer.from(text))) {
      bytes.push(isAscii(part) ? part : await this.fileBytes(cwd, part, staged));
    }
    return Buffer.concat(bytes);
  }

  /**
   * One file's part of a patch. The client doesn't say which encoding the text had, so
   * the diff that was on screen is asked for again: the patch is right in the encoding
   * of that diff, and only when each of its lines with a letter is there byte for byte.
   *
   * When neither encoding fits, the file changed since. Git looks at a UTF-8 patch
   * itself, as long as the index has no other bytes that it would be mixed with.
   */
  private async fileBytes(cwd: string, patch: Buffer, staged: boolean): Promise<Buffer> {
    const files = new Set<string>();
    let allUtf8 = true;
    for (const bytes of [patch, encodeOldText(patch.toString("utf8"))]) {
      if (bytes === null) continue;
      const [file] = await this.filesOf(cwd, bytes);
      // Git can't read such a patch, and says so when it is given it.
      if (file === undefined) return patch;
      // A name that is not UTF-8 can't be an argument, and then every file's diff is looked through.
      const { stdout } = await this.diffBytes(cwd, staged, file ?? undefined);
      const isOld = bytes !== patch;
      if (splitDiff(stdout).some((part) => isOldText(part) === isOld && hasLinesOf(part, bytes))) return bytes;
      allUtf8 &&= file !== null && isUtf8(stdout);
      if (file !== null) files.add(file);
    }
    for (const file of files) {
      if (!allUtf8) break;
      allUtf8 = isUtf8((await this.execBytes(cwd, this.git("show", `:0:${file}`))).stdout);
    }
    if (!allUtf8) throw new BadRequestException(HUNK_IS_STALE);
    return patch;
  }

  /** The files a patch names, each one inside the repository; null for a name that is not UTF-8. */
  private async filesOf(cwd: string, patch: Buffer): Promise<(string | null)[]> {
    const { stdout } = await this.execBytes(cwd, this.git("apply", "--numstat", "-z", "-"), patch);
    // Each record is the lines added, the lines taken out and the name, with a tab between them.
    const records = stdout.toString("latin1").split(RECORD_SEP).filter(Boolean);
    return records.map((record) => {
      const name = Buffer.from(record.split("\t").slice(2).join("\t"), "latin1");
      this.assertRepoRelPath(name.toString("utf8"));
      return isUtf8(name) ? name.toString("utf8") : null;
    });
  }

  /**
   * Parse `git status --porcelain=v1 -z`. NUL-terminated records; each record
   * is `XY<space><path>`. For a rename/copy (X or Y is 'R'/'C') the ORIGINAL
   * path follows as the next NUL-terminated record. `-z` is used precisely so
   * paths with spaces/newlines/quotes parse unambiguously (no git quoting).
   */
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

  /**
   * Parse `git log -z --pretty=format:%H\x1f%an\x1f%ae\x1f%at\x1f%s`. Commits
   * are NUL-separated; fields are unit-separator (0x1f) separated so a subject
   * containing any printable character parses cleanly.
   */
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

  /**
   * Stricter than {@link assertPathspec}, for the one place a path becomes part
   * of a *revision* argument rather than a pathspec after `--`.
   *
   * `git show HEAD:<file>` has no `--` to hide behind, so the argv element is
   * checked itself: no leading `-` (never a flag), never absolute, and no `..`
   * segment. The filesystem jail is still `resolveRepo`'s job — this is defence
   * in depth on the argument, not a substitute for it.
   */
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

  /**
   * The committed contents of one file at HEAD — the left side of
   * Git GUI's "Compare with HEAD".
   *
   * The revision is the literal `HEAD`, never anything the client sends: the
   * feature is "compare with what is committed", and a `rev` parameter would
   * widen this to every object in the repository for nothing the UI asks for.
   *
   * A file with no blob at HEAD — newly added, or untracked — is a normal
   * answer, not an error: `{ content: '', exists: false }` lets the caller
   * diff against empty and say "new file" instead of showing a failure for a
   * file that is simply new.
   *
   * The text has every byte of the file, the last line break included: the other side
   * of the comparison is the file itself, read as bytes.
   */
  async showAtHead(
    root: string,
    path: string | undefined,
    file: string,
  ): Promise<{ content: string; exists: boolean }> {
    const cwd = await this.resolveRepo(root, path);
    this.assertRepoRelPath(file);
    const res = await this.execBytes(cwd, this.git("show", `HEAD:${file}`));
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
    return { content: decodeText(res.stdout), exists: true };
  }

  /**
   * Shape check on a patch before it reaches `git apply`.
   *
   * Not a security boundary — git's own path handling is that, and it was measured
   * (see {@link applyPatch}). This is a cheap sanity gate so obvious junk fails with
   * a useful message instead of a git parse error, and so an unbounded blob never
   * gets piped into a subprocess.
   */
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

  /**
   * Guard for anything that reaches git as a **ref**, not a pathspec.
   *
   * This is the guard the brief's security review is aimed at, and it exists
   * because a branch name is the one new class of input that cannot be protected
   * by `--`. `--` separates options from *pathspecs*; there is no equivalent for
   * `git switch <name>`, so a name like `--upload-pack=/bin/sh` or `-D` would be
   * read as a flag. Everything that is not obviously a ref is refused **before**
   * it becomes an argument.
   *
   * The rules are git's own (`git check-ref-format`), enforced here rather than by
   * shelling out to check them — a name that fails is rejected without ever being
   * passed to git at all, which is the point:
   *
   * - never begins with `-` (the flag-injection case) or `.`
   * - no ASCII control characters, no space, and no NUL
   * - none of `~ ^ : ? * [ \` (git forbids these in ref names)
   * - no `..`, no `@{`, not a bare `@`
   * - no `//`, no trailing `/` or `.`, no `.lock` component
   *
   * `assertPathspec` is deliberately NOT reused: it permits `-` and `..`, which are
   * fine for a path after `--` and are exactly what must not be allowed here.
   */
  private assertRefName(name: string): void {
    const invalid = () =>
      new BadRequestException(
        "Invalid branch name. Letters, digits, and - _ / . are allowed, and it cannot start with a dash",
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
