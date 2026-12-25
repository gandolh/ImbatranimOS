import * as fs from "fs/promises";
import * as os from "os";
import { join } from "path";

jest.mock("execa", () => {
  const { execFile } =
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    require("node:child_process") as typeof import("node:child_process");
  return {
    __esModule: true,
    execa: (
      file: string,
      args: string[],
      opts: {
        cwd?: string;
        env?: NodeJS.ProcessEnv;
        maxBuffer?: number;
        timeout?: number;
        input?: string;
      } = {},
    ) =>
      new Promise((resolve) => {
        const child = execFile(
          file,
          args,
          {
            cwd: opts.cwd,
            env: { ...process.env, ...(opts.env ?? {}) },
            maxBuffer: opts.maxBuffer,
            timeout: opts.timeout,
            encoding: "utf8",
          },
          (err: (Error & { code?: number | string }) | null, stdout: string, stderr: string) => {
            resolve({
              stdout: stdout ?? "",
              stderr: stderr ?? "",
              exitCode: err && typeof err.code === "number" ? err.code : err ? 1 : 0,
            });
          },
        );
        if (opts.input !== undefined) child.stdin?.end(opts.input);
      }),
  };
});

import { GitService, type GitStatusEntry } from "./git.service";
import { FilesService } from "../files/files.service";

describe("git against a real repository", () => {
  let service: GitService;
  let jail: string;
  const repoRel = "repo";
  const prevEnv = process.env.FILES_ROOT;
  const repoAbs = () => join(jail, repoRel);
  const read = (name: string) => fs.readFile(join(repoAbs(), name), "utf8");

  beforeEach(async () => {
    jail = await fs.mkdtemp(join(os.tmpdir(), "imb-git76-"));
    process.env.FILES_ROOT = jail;
    service = new GitService(new FilesService());
    const repo = repoAbs();
    await fs.mkdir(repo);
    await service.exec(repo, ["init", "-q", "-b", "main"]);
    await service.exec(repo, ["config", "user.email", "t@example.com"]);
    await service.exec(repo, ["config", "user.name", "Tester"]);
    await service.exec(repo, ["config", "commit.gpgsign", "false"]);
  }, 30000);

  afterEach(async () => {
    process.env.FILES_ROOT = prevEnv;
    await fs.rm(jail, { recursive: true, force: true });
  });

  async function commitFile(name: string, content: string, message: string) {
    await fs.writeFile(join(repoAbs(), name), content);
    await service.exec(repoAbs(), ["add", "--", name]);
    await service.exec(repoAbs(), ["commit", "-q", "-m", message]);
  }

  describe("branches", () => {
    it("lists, creates and switches for real", async () => {
      await commitFile("a.txt", "one\n", "init");

      expect((await service.branches("home", repoRel)).current).toBe("main");

      await service.createBranch("home", "feature/x", repoRel);
      let state = await service.branches("home", repoRel);
      expect(state.current).toBe("feature/x");
      expect(state.branches.map((b) => b.name).sort()).toEqual(["feature/x", "main"]);
      expect(state.branches.find((b) => b.name === "feature/x")?.current).toBe(true);

      await service.switchBranch("home", "main", repoRel);
      state = await service.branches("home", repoRel);
      expect(state.current).toBe("main");
      expect(state.dirty).toBe(false);
    });

    it("refuses to create a branch that already exists, with git own words", async () => {
      await commitFile("a.txt", "one\n", "init");
      await service.createBranch("home", "dup", repoRel);
      await service.switchBranch("home", "main", repoRel);
      await expect(service.createBranch("home", "dup", repoRel)).rejects.toThrow(/already exists/i);
    });

    it("reports a dirty tree", async () => {
      await commitFile("a.txt", "one\n", "init");
      await fs.writeFile(join(repoAbs(), "a.txt"), "changed\n");
      expect((await service.branches("home", repoRel)).dirty).toBe(true);
    });
  });

  describe("discard", () => {
    it("restores a wrecked file from HEAD and leaves a staged change alone", async () => {
      await commitFile("a.txt", "original\n", "init");
      await commitFile("b.txt", "b-original\n", "add b");

      await fs.writeFile(join(repoAbs(), "b.txt"), "b-staged\n");
      await service.stage("home", ["b.txt"], repoRel);
      await fs.writeFile(join(repoAbs(), "a.txt"), "WRECKED\n");

      await service.discard("home", ["a.txt"], repoRel);

      expect(await read("a.txt")).toBe("original\n");
      expect(await read("b.txt")).toBe("b-staged\n");
      const { entries } = await service.status("home", repoRel);
      expect(entries.find((e) => e.path === "b.txt")?.staged).toBe(true);
    });

    it("refuses an untracked file rather than doing nothing", async () => {
      await commitFile("a.txt", "one\n", "init");
      await fs.writeFile(join(repoAbs(), "new.txt"), "hi\n");
      await expect(service.discard("home", ["new.txt"], repoRel)).rejects.toThrow(/Not tracked by git/);
      expect(await read("new.txt")).toBe("hi\n");
    });
  });

  describe("stash", () => {
    it("stashes, lists and pops for real", async () => {
      await commitFile("a.txt", "one\n", "init");
      await fs.writeFile(join(repoAbs(), "a.txt"), "work in progress\n");

      await service.stashPush("home", "wip", repoRel);
      expect(await read("a.txt")).toBe("one\n");

      const { stashes } = await service.stashList("home", repoRel);
      expect(stashes).toHaveLength(1);
      expect(stashes[0].label).toContain("wip");

      await service.stashPop("home", undefined, repoRel);
      expect(await read("a.txt")).toBe("work in progress\n");
      expect((await service.stashList("home", repoRel)).stashes).toHaveLength(0);
    });

    it("refuses when there is nothing to stash", async () => {
      await commitFile("a.txt", "one\n", "init");
      await expect(service.stashPush("home", undefined, repoRel)).rejects.toThrow(/nothing to stash/i);
    });
  });

  describe("amend", () => {
    it("replaces the last commit instead of adding one", async () => {
      await commitFile("a.txt", "one\n", "first");
      await commitFile("b.txt", "two\n", "typpo");
      const before = await service.log("home", repoRel);
      expect(before.commits).toHaveLength(2);

      expect((await service.lastCommitMessage("home", repoRel)).message).toBe("typpo");
      await service.amend("home", "typo fixed", repoRel);

      const after = await service.log("home", repoRel);
      expect(after.commits).toHaveLength(2);
      expect(after.commits[0].subject).toBe("typo fixed");
      expect(after.commits[0].hash).not.toBe(before.commits[0].hash);
    });
  });

  describe("per-hunk staging — the thing flags cannot prove", () => {
    const ORIGINAL = Array.from({ length: 20 }, (_, i) => `line ${i + 1}`).join("\n") + "\n";
    const EDITED = ORIGINAL.replace("line 2", "CHANGED TOP").replace("line 19", "CHANGED BOTTOM");

    it("stages ONE hunk of two, leaving the other unstaged and the file intact", async () => {
      await commitFile("f.txt", ORIGINAL, "init");
      await fs.writeFile(join(repoAbs(), "f.txt"), EDITED);

      const { diff } = await service.diff("home", repoRel, false, "f.txt");
      const lines = diff.split("\n");
      const header = lines.slice(
        0,
        lines.findIndex((l) => l.startsWith("@@")),
      );
      const hunkStarts = lines.map((l, i) => (l.startsWith("@@") ? i : -1)).filter((i) => i >= 0);
      expect(hunkStarts.length).toBe(2);

      const firstHunk = lines.slice(hunkStarts[0], hunkStarts[1]);
      const patch = [...header, ...firstHunk, ""].join("\n");

      await service.applyPatch("home", patch, false, repoRel);

      const staged = await service.diff("home", repoRel, true, "f.txt");
      expect(staged.diff).toContain("CHANGED TOP");
      expect(staged.diff).not.toContain("CHANGED BOTTOM");

      const unstaged = await service.diff("home", repoRel, false, "f.txt");
      expect(unstaged.diff).toContain("CHANGED BOTTOM");
      expect(unstaged.diff).not.toContain("CHANGED TOP");

      expect(await read("f.txt")).toBe(EDITED);
    });

    it("unstages that same hunk again with --reverse", async () => {
      await commitFile("f.txt", ORIGINAL, "init");
      await fs.writeFile(join(repoAbs(), "f.txt"), EDITED);
      const { diff } = await service.diff("home", repoRel, false, "f.txt");
      const lines = diff.split("\n");
      const at = lines.map((l, i) => (l.startsWith("@@") ? i : -1)).filter((i) => i >= 0);
      const patch = [...lines.slice(0, at[0]), ...lines.slice(at[0], at[1]), ""].join("\n");

      await service.applyPatch("home", patch, false, repoRel);
      expect((await service.diff("home", repoRel, true, "f.txt")).diff).toContain("CHANGED TOP");

      await service.applyPatch("home", patch, true, repoRel);
      expect((await service.diff("home", repoRel, true, "f.txt")).diff).toBe("");
      expect(await read("f.txt")).toBe(EDITED);
    });

    it("commits ONLY the staged hunk", async () => {
      await commitFile("f.txt", ORIGINAL, "init");
      await fs.writeFile(join(repoAbs(), "f.txt"), EDITED);
      const { diff } = await service.diff("home", repoRel, false, "f.txt");
      const lines = diff.split("\n");
      const at = lines.map((l, i) => (l.startsWith("@@") ? i : -1)).filter((i) => i >= 0);
      const patch = [...lines.slice(0, at[0]), ...lines.slice(at[0], at[1]), ""].join("\n");
      await service.applyPatch("home", patch, false, repoRel);

      await service.commit("home", "only the top change", repoRel);

      const head = await service.exec(repoAbs(), ["show", "HEAD:f.txt"]);
      expect(head.stdout).toContain("CHANGED TOP");
      expect(head.stdout).not.toContain("CHANGED BOTTOM");
      expect((await service.status("home", repoRel)).entries).toHaveLength(1);
    });

    it("CANNOT write outside the work tree, however the patch is crafted", async () => {
      await commitFile("a.txt", "one\n", "init");
      const victim = join(jail, "outside.txt");
      await fs.writeFile(victim, "SECRET\n");

      const traversal = [
        "diff --git a/../outside.txt b/../outside.txt",
        "--- a/../outside.txt",
        "+++ b/../outside.txt",
        "@@ -1 +1 @@",
        "-SECRET",
        "+PWNED",
        "",
      ].join("\n");
      await expect(service.applyPatch("home", traversal, false, repoRel)).rejects.toThrow();

      const creation = [
        "diff --git a/x b/../../tmp/imb-pwned-76",
        "--- /dev/null",
        "+++ b/../../tmp/imb-pwned-76",
        "@@ -0,0 +1 @@",
        "+pwned",
        "",
      ].join("\n");
      await expect(service.applyPatch("home", creation, false, repoRel)).rejects.toThrow();

      expect(await fs.readFile(victim, "utf8")).toBe("SECRET\n");
      await expect(fs.stat("/tmp/imb-pwned-76")).rejects.toThrow();
    });
  });

  describe("a patch that names a file outside the repository", () => {
    it("is refused in the same words whether that file is there or not", async () => {
      await commitFile("a.txt", "one\n", "init");
      await fs.writeFile(join(repoAbs(), "a.txt"), "onș\n");
      const outside = join(jail, "outside.txt");
      await fs.writeFile(outside, "one\n");
      const patch = ["a.txt", "../outside.txt"]
        .map((name) => `--- a/${name}\n+++ b/${name}\n@@ -1 +1 @@\n-one\n+onș\n`)
        .join("");

      const refusal = "Path must not leave the repository";
      await expect(service.applyPatch("home", patch, false, repoRel)).rejects.toThrow(refusal);
      await fs.rm(outside);
      await expect(service.applyPatch("home", patch, false, repoRel)).rejects.toThrow(refusal);
      expect((await service.diff("home", repoRel, true)).diff).toBe("");
    });
  });

  describe("showAtHead against real git", () => {
    it("returns the COMMITTED text, not the working copy", async () => {
      await commitFile("a.txt", "committed\n", "init");
      await fs.writeFile(join(repoAbs(), "a.txt"), "working\n");

      const res = await service.showAtHead("home", repoRel, "a.txt");
      expect(res).toEqual({ content: "committed\n", exists: true });
      expect(await read("a.txt")).toBe("working\n");
    });

    it("reads a file in a subdirectory by its repo-relative path", async () => {
      await fs.mkdir(join(repoAbs(), "src"));
      await commitFile("src/deep.txt", "nested\n", "init");
      const res = await service.showAtHead("home", repoRel, "src/deep.txt");
      expect(res).toEqual({ content: "nested\n", exists: true });
    });

    it("reports a file that is not in HEAD as new rather than failing", async () => {
      await commitFile("a.txt", "one\n", "init");
      await fs.writeFile(join(repoAbs(), "brand-new.txt"), "fresh\n");
      await service.stage("home", ["brand-new.txt"], repoRel);

      expect(await service.showAtHead("home", repoRel, "brand-new.txt")).toEqual({
        content: "",
        exists: false,
      });
    });

    it("refuses a path that tries to leave the repository", async () => {
      await commitFile("a.txt", "one\n", "init");
      await expect(service.showAtHead("home", repoRel, "../outside.txt")).rejects.toThrow(/must not leave/i);
      await expect(service.showAtHead("home", repoRel, "src/../../outside.txt")).rejects.toThrow(/must not leave/i);
    });

    it("refuses an absolute path and a leading dash", async () => {
      await commitFile("a.txt", "one\n", "init");
      await expect(service.showAtHead("home", repoRel, "/etc/passwd")).rejects.toThrow(/relative to the repository/i);
      await expect(service.showAtHead("home", repoRel, "--help")).rejects.toThrow(/invalid path/i);
    });

    it("keeps a path full of shell metacharacters literal", async () => {
      const nasty = "$(touch imb-pwned-show)`id`;.txt";
      await commitFile(nasty, "safe\n", "init");
      const res = await service.showAtHead("home", repoRel, nasty);
      expect(res.content).toBe("safe\n");
      await expect(fs.stat(join(repoAbs(), "imb-pwned-show"))).rejects.toThrow();
    });
  });

  describe("a commit message full of shell metacharacters is still literal", () => {
    it("stores it verbatim through amend, the newest message path", async () => {
      await commitFile("a.txt", "one\n", "init");
      const nasty = "$(touch /tmp/imb-pwned-amend) && `id` ; rm -rf ~";
      await service.amend("home", nasty, repoRel);
      const { commits } = await service.log("home", repoRel);
      expect(commits[0].subject).toBe(nasty);
      await expect(fs.stat("/tmp/imb-pwned-amend")).rejects.toThrow();
    });

    it("stores it verbatim through a stash message", async () => {
      await commitFile("a.txt", "one\n", "init");
      await fs.writeFile(join(repoAbs(), "a.txt"), "wip\n");
      const nasty = "$(touch /tmp/imb-pwned-stash)";
      await service.stashPush("home", nasty, repoRel);
      const { stashes } = await service.stashList("home", repoRel);
      expect(stashes[0].label).toContain(nasty);
      await expect(fs.stat("/tmp/imb-pwned-stash")).rejects.toThrow();
    });
  });

  describe.each([
    ["at its top", "repo"],
    ["at a folder inside it", "repo/sub"],
  ])("a repository opened %s", (_where, opened) => {
    const file = "sub/f";
    const listed = (answer: { entries: GitStatusEntry[] }) =>
      answer.entries.map((e) => `${e.index}${e.worktree} ${e.path}`);

    beforeEach(async () => {
      await fs.mkdir(join(repoAbs(), "sub"));
      await commitFile(file, "one\n", "init");
      await fs.writeFile(join(repoAbs(), file), "two\n");
    });

    it("lists a changed file by its path from the top", async () => {
      expect(listed(await service.status("home", opened))).toEqual([" M sub/f"]);
    });

    it("shows the diff of a listed file", async () => {
      const { diff } = await service.diff("home", opened, false, file);
      expect(diff.split("\n")).toEqual(expect.arrayContaining(["--- a/sub/f", "+++ b/sub/f", "-one", "+two"]));
    });

    it("stages a listed file", async () => {
      expect(listed(await service.stage("home", [file], opened))).toEqual(["M  sub/f"]);
    });

    it("unstages a listed file", async () => {
      await service.exec(repoAbs(), ["add", "--", file]);
      expect(listed(await service.unstage("home", [file], opened))).toEqual([" M sub/f"]);
    });

    it("discards the changes in a listed file", async () => {
      expect(listed(await service.discard("home", [file], opened))).toEqual([]);
      expect(await read(file)).toBe("one\n");
    });

    it("reads a listed file as it is at HEAD", async () => {
      expect(await service.showAtHead("home", opened, file)).toEqual({ content: "one\n", exists: true });
    });

    it("stages one hunk of a file at the top", async () => {
      await commitFile("top.txt", "one\n", "more");
      await fs.writeFile(join(repoAbs(), "top.txt"), "two\n");
      const hunk = "--- a/top.txt\n+++ b/top.txt\n@@ -1 +1 @@\n-one\n+two\n";
      expect(listed(await service.applyPatch("home", hunk, false, opened))).toEqual([" M sub/f", "M  top.txt"]);
    });
  });

  describe("the top of the repository in the status answer", () => {
    it("is empty when the root itself is the repository", async () => {
      await fs.mkdir(join(jail, "docs"));
      await service.exec(jail, ["init", "-q", "-b", "main"]);
      expect(await service.status("home")).toMatchObject({ top: "" });
      expect(await service.status("home", "docs")).toMatchObject({ top: "" });
    });

    it("is a path under the root for a repository two folders down", async () => {
      await fs.mkdir(join(jail, "work/proj/src"), { recursive: true });
      await service.exec(join(jail, "work/proj"), ["init", "-q", "-b", "main"]);
      for (const opened of ["work/proj", "work/proj/src"]) {
        expect(await service.status("home", opened)).toMatchObject({ top: "work/proj" });
      }
    });

    it("is the same path when the root or the folder is reached through a link", async () => {
      await fs.mkdir(join(repoAbs(), "src"));
      await fs.symlink(join(repoAbs(), "src"), join(jail, "shortcut"));
      const linkedRoot = `${jail}-link`;
      await fs.symlink(jail, linkedRoot);
      try {
        process.env.FILES_ROOT = linkedRoot;
        service = new GitService(new FilesService());
        for (const opened of ["repo", "shortcut"]) {
          expect(await service.status("home", opened)).toMatchObject({ top: "repo" });
        }
      } finally {
        await fs.rm(linkedRoot);
      }
    });
  });

  describe("a repository whose top is outside the root", () => {
    it("stays refused from a folder in the root, beside it, and through a link", async () => {
      const home = join(repoAbs(), "home");
      await fs.mkdir(join(home, "proj"), { recursive: true });
      await fs.mkdir(join(repoAbs(), "beside"));
      await fs.symlink(join(repoAbs(), "beside"), join(home, "way-out"));
      process.env.FILES_ROOT = home;
      service = new GitService(new FilesService());

      for (const opened of ["", "proj"]) {
        await expect(service.status("home", opened)).rejects.toThrow(/outside the allowed root/);
        await expect(service.stage("home", ["beside/f"], opened)).rejects.toThrow(/outside the allowed root/);
      }
      for (const opened of ["../beside", "way-out"]) {
        await expect(service.status("home", opened)).rejects.toThrow(/traversal/i);
      }
    });
  });
});
