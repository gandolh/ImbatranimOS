import { execFileSync } from "child_process";
import * as fs from "fs/promises";
import * as os from "os";
import { dirname, join } from "path";

// The real library, which Jest can't load by itself: Node loads it, outside Jest's modules.
jest.mock(
  "execa",
  () => process.getBuiltinModule("module").createRequire(__filename)("execa") as typeof import("execa"),
);

import { GitService } from "./git.service";
import { FilesService } from "../files/files.service";

/** Bytes as hex, or as the text whose UTF-8 they are. */
const hex = (digits: string) => Buffer.from(digits.replace(/\s/g, ""), "hex");
const utf8 = (text: string) => Buffer.from(text, "utf8");

describe("files that git keeps, read through the real execa", () => {
  const outside = { ...process.env };
  let home: string;
  let repo: string;
  let service: GitService;

  /** Real git beside the service: what it writes, as it is. Jest's `process.env` is a copy, so a child is given it. */
  const git = (args: string[]) =>
    execFileSync("git", args, { cwd: repo, env: process.env, stdio: ["ignore", "pipe", "ignore"] });

  async function write(name: string, bytes: Uint8Array) {
    await fs.mkdir(dirname(join(repo, name)), { recursive: true });
    await fs.writeFile(join(repo, name), bytes);
  }

  async function commit(name: string, bytes: Uint8Array) {
    await write(name, bytes);
    git(["add", "--", name]);
    git(["commit", "-q", "-m", "a commit"]);
  }

  beforeEach(async () => {
    home = await fs.realpath(await fs.mkdtemp(join(os.tmpdir(), "imb-git-old-")));
    repo = join(home, "repo");
    const settings = join(home, "gitconfig");
    await fs.writeFile(settings, "[user]\n\tname = Tester\n\temail = t@example.com\n");
    Object.assign(process.env, {
      HOME: home,
      FILES_ROOT: home,
      GIT_CONFIG_GLOBAL: settings,
      GIT_CONFIG_NOSYSTEM: "1",
    });
    await fs.mkdir(repo);
    git(["init", "-q", "-b", "main"]);
    service = new GitService(new FilesService());
  });

  afterEach(async () => {
    process.env = { ...outside };
    await fs.rm(home, { recursive: true, force: true });
  });

  describe("a file as it is at HEAD", () => {
    it.each([
      ["ends with a line break", utf8("one\ntwo\n"), "one\ntwo\n"],
      ["ends without one", utf8("one\ntwo"), "one\ntwo"],
      ["ends with an empty line", utf8("one\n\n"), "one\n\n"],
      ["has the line breaks of Windows", utf8("one\r\ntwo\r\n"), "one\r\ntwo\r\n"],
      ["is empty", utf8(""), ""],
      ["is UTF-8 with Romanian letters", utf8("Ședință\n"), "Ședință\n"],
      ["starts with a byte order mark", hex("ef bb bf 6f 6e 65 0a"), "\uFEFFone\n"],
      ["is windows-1250", hex("aa 65 64 69 6e fe e3 0d 0a"), "Şedinţă\r\n"],
    ])("is the text that git show writes when the file %s", async (_what, bytes, text) => {
      await commit("a.txt", bytes);
      await write("a.txt", utf8("something else\n"));

      expect(git(["show", "HEAD:a.txt"]).equals(bytes)).toBe(true);
      expect(await service.showAtHead("home", "repo", "a.txt")).toEqual({ content: text, exists: true });
    });

    it("is not guessed at when it has a NUL byte", async () => {
      await commit("a.txt", hex("ff fe 61 00 0a 00"));
      expect(await service.showAtHead("home", "repo", "a.txt")).toEqual({
        content: "\uFFFD\uFFFDa\0\n\0",
        exists: true,
      });
    });

    it("is an empty text for a file that isn't there", async () => {
      await commit("a.txt", utf8("one\n"));
      expect(await service.showAtHead("home", "repo", "new.txt")).toEqual({ content: "", exists: false });
    });

    it("is refused over 10 MB, in the words of every other call", async () => {
      await commit("a.txt", Buffer.alloc(10 * 1024 * 1024 + 1, "a"));
      await expect(service.showAtHead("home", "repo", "a.txt")).rejects.toThrow(
        "That output is too large for the Git app to show. Use the Terminal for this one",
      );
    });
  });
});
