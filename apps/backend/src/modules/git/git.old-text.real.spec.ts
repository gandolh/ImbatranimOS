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

  /** Hunks of a one-file diff as a patch of their own, the way Git GUI cuts one: with the numbers of the whole diff. */
  function hunk(diff: string, ...wanted: number[]): string {
    const lines = diff.split("\n");
    const starts = lines.flatMap((line, at) => (line.startsWith("@@ ") ? [at] : []));
    const cut = wanted.flatMap((nth) => {
      const [, from, to] = /^@@ -(\d+)(?:,\d+)? \+(\d+)/.exec(lines[starts[nth]]) ?? [];
      const body = lines.slice(starts[nth] + 1, starts[nth + 1]).filter((line) => line !== "");
      const count = (marks: string) => body.filter((line) => marks.includes(line[0])).length;
      return [`@@ -${from},${count(" -")} +${to},${count(" +")} @@`, ...body];
    });
    return [...lines.slice(0, starts[0]), ...cut, ""].join("\n");
  }

  /** Every file of the index with its blob id. */
  const index = (cwd = repo) =>
    execFileSync("git", ["ls-files", "-s", "-z"], { cwd, env: process.env }).toString("latin1");

  /**
   * The index after git's own `add -p`, or `reset -p`, took those hunks in a copy of the
   * repository. Always with three lines of context: with none, git 2.54 itself puts a hunk
   * that only adds lines somewhere else, and refuses one that only takes lines away.
   */
  async function byHand(file: string[], wanted: number[], staged: boolean): Promise<string> {
    const cwd = join(home, "by-hand");
    await fs.cp(repo, cwd, { recursive: true });
    execFileSync("git", ["-c", "diff.context=3", ...(staged ? ["reset", "-q"] : ["add"]), "-p", "--", ...file], {
      cwd,
      env: process.env,
      input: `${Array.from({ length: Math.max(...wanted) + 1 }, (_, nth) => (wanted.includes(nth) ? "y\n" : "n\n")).join("")}q\n`,
      stdio: ["pipe", "ignore", "ignore"],
    });
    const after = index(cwd);
    await fs.rm(cwd, { recursive: true });
    return after;
  }

  /** Every file outside `.git`, its path and its bytes. */
  async function folder(at = Buffer.from(repo)): Promise<string[]> {
    const entries = await fs.readdir(at, { encoding: "buffer", withFileTypes: true });
    const found = entries
      .filter((entry) => entry.name.toString() !== ".git")
      .map(async (entry) => {
        const path = Buffer.concat([at, utf8("/"), entry.name]);
        return entry.isDirectory() ? folder(path) : [path.toString("hex") + (await fs.readFile(path, "hex"))];
      });
    return (await Promise.all(found)).flat();
  }

  /**
   * Stages or unstages hunks through the service, from the diff it shows. `ours` is the
   * index and the folder after it, `byGit` the index as git's own answer has it and the
   * folder before.
   */
  async function take(file: string | undefined, nth: number | number[], staged: boolean) {
    const wanted = [nth].flat();
    const { diff } = await service.diff("home", "repo", staged, file);
    const before = { index: index(), folder: await folder() };
    const byGit = { ...before, index: await byHand(file === undefined ? [] : [file], wanted, staged) };
    expect(byGit).not.toEqual(before);
    await service.applyPatch("home", hunk(diff, ...wanted), staged, "repo");
    return { diff, byGit, ours: { index: index(), folder: await folder() } };
  }

  // "Mașina" in windows-1250, with ş (BA), and what stands around it: plain ASCII, or "țară" (FE 61 72 E3).
  const car = hex("4d 61 ba 69 6e 61");
  const country = hex("fe 61 72 e3");
  const ascii = utf8("line");
  /** Fifteen lines, with `first` in the second and `last` in the last. Two changes there are two hunks. */
  const lines = (around: Buffer, first: Buffer, last: Buffer, end = "\n") =>
    Buffer.concat(Array.from({ length: 15 }, (_, i) => [i === 1 ? first : i === 14 ? last : around, utf8(end)]).flat());
  const plain = utf8("Masina");

  describe("one hunk of a windows-1250 file", () => {
    describe.each([
      ["plain ASCII around it", ascii, "\n"],
      ["Romanian letters around it", country, "\n"],
      ["Romanian letters around it and the line breaks of Windows", country, "\r\n"],
    ])("with %s", (_what, around, end) => {
      it.each([
        ["first", 0],
        ["last", 1],
      ])("is staged as git add -p stages it, the %s of two", async (_which, nth) => {
        await commit("a.txt", lines(around, plain, plain, end));
        await write("a.txt", lines(around, car, car, end));
        const { diff, ours, byGit } = await take("a.txt", nth, false);
        expect(ours).toEqual(byGit);
        expect(diff.match(/^\+Maşina/gm)).toHaveLength(2);
        expect(diff).not.toContain("\uFFFD");
      });

      it.each([
        ["first", 0],
        ["last", 1],
      ])("is unstaged as git reset -p unstages it, the %s of two", async (_which, nth) => {
        await commit("a.txt", lines(around, car, car, end));
        await write("a.txt", lines(around, country, country, end));
        git(["add", "--", "a.txt"]);
        const { ours, byGit } = await take("a.txt", nth, true);
        expect(ours).toEqual(byGit);
      });
    });

    it("keeps the end of a file without a last line break", async () => {
      await commit("a.txt", Buffer.concat([country, utf8("\n"), plain]));
      await write("a.txt", Buffer.concat([country, utf8("\n"), car]));
      const { ours, byGit } = await take("a.txt", 0, false);
      expect(ours).toEqual(byGit);
    });

    it.each([
      ["the windows-1250 one", 0],
      ["the UTF-8 one", 1],
    ])("is exact in a diff of two files, %s", async (_which, nth) => {
      await write("b.txt", utf8("țară\nMasina\n"));
      await commit("a.txt", Buffer.concat([country, utf8("\n"), plain, utf8("\n")]));
      git(["add", "."]);
      git(["commit", "-q", "-m", "both"]);
      await write("a.txt", Buffer.concat([country, utf8("\n"), car, utf8("\n")]));
      await write("b.txt", utf8("țară\nMașina\n"));

      const { diff } = await service.diff("home", "repo");
      expect(diff).toContain("\n ţară\n-Masina\n+Maşina\n");
      expect(diff).toContain("\n țară\n-Masina\n+Mașina");
      const expected = await byHand([["a.txt", "b.txt"][nth]], [0], false);
      const parts = diff.split(/(?<=\n)(?=diff --git )/);
      await service.applyPatch("home", hunk(parts[nth], 0), false, "repo");
      expect(index()).toBe(expected);
    });

    it("is exact when one patch has both files", async () => {
      await write("b.txt", utf8("țară\nMasina\n"));
      await commit("a.txt", Buffer.concat([country, utf8("\n"), plain, utf8("\n")]));
      git(["add", "."]);
      git(["commit", "-q", "-m", "both"]);
      await write("a.txt", Buffer.concat([country, utf8("\n"), car, utf8("\n")]));
      await write("b.txt", utf8("țară\nMașina\n"));

      const { diff } = await service.diff("home", "repo");
      await service.applyPatch("home", `${diff}\n`, false, "repo");
      const staged = index();
      git(["add", "."]);
      expect(staged).toBe(index());
    });

    it("is the whole of a deleted file, staged and unstaged", async () => {
      await commit("a.txt", Buffer.concat([car, utf8("\n")]));
      await fs.rm(join(repo, "a.txt"));
      const first = await take("a.txt", 0, false);
      expect(first.ours).toEqual(first.byGit);
      const second = await take("a.txt", 0, true);
      expect(second.ours).toEqual(second.byGit);
    });

    it("is the whole of a new file, staged and unstaged", async () => {
      await commit("other.txt", utf8("one\n"));
      await write("a.txt", Buffer.concat([car, utf8("\n")]));
      git(["add", "-N", "--", "a.txt"]);
      const first = await take("a.txt", 0, false);
      expect(first.ours).toEqual(first.byGit);
      const second = await take("a.txt", 0, true);
      expect(second.ours).toEqual(second.byGit);
    });

    it.each([
      ["as git quotes it", "true"],
      ["as it is, by a setting", "false"],
    ])("is exact in a file whose name has Romanian letters, %s", async (_how, quoted) => {
      git(["config", "core.quotePath", quoted]);
      await commit("Ședință nouă.txt", lines(country, plain, plain));
      await write("Ședință nouă.txt", lines(country, car, car));
      const first = await take("Ședință nouă.txt", 1, false);
      expect(first.ours).toEqual(first.byGit);
      git(["add", "."]);
      const second = await take("Ședință nouă.txt", 0, true);
      expect(second.ours).toEqual(second.byGit);
    });

    it("is exact in a file whose name is windows-1250 too", async () => {
      const name = Buffer.concat([Buffer.from(`${repo}/`), car]);
      await commit("other.txt", utf8("Mașina\n"));
      await fs.writeFile(name, lines(ascii, plain, plain));
      git(["add", "."]);
      git(["commit", "-q", "-m", "an old name"]);
      await write("other.txt", utf8("Maşina\n"));
      git(["add", "."]);
      await fs.writeFile(name, lines(ascii, car, car));
      const { ours, byGit } = await take(undefined, 0, false);
      expect(ours).toEqual(byGit);
    });

    it("is exact where the file changes from one encoding to the other", async () => {
      await commit("a.txt", Buffer.concat([ascii, utf8("\n"), car, utf8("\n")]));
      await write("a.txt", utf8("line\nMaşina\n"));
      const { ours, byGit } = await take("a.txt", 0, false);
      expect(ours).toEqual(byGit);
    });

    it("is exact where the same word is new in both encodings", async () => {
      await commit("a.txt", lines(ascii, plain, plain));
      await write("a.txt", lines(ascii, car, utf8("Maşina")));
      const first = await take("a.txt", 0, false);
      expect(first.ours).toEqual(first.byGit);
      const second = await take("a.txt", 0, false);
      expect(second.ours).toEqual(second.byGit);
    });

    it("stays UTF-8 where only a UTF-8 line is new in it", async () => {
      await commit("a.txt", lines(ascii, car, plain));
      await write("a.txt", lines(ascii, car, utf8("Mașina")));
      const { diff, ours, byGit } = await take("a.txt", 0, false);
      expect(ours).toEqual(byGit);
      expect(diff).toContain("+Mașina");
    });
  });

  describe("a hunk whose bytes can't be known", () => {
    const refused = {
      said: "That hunk no longer applies because the file changed underneath it. Refresh and try again.",
      sameIndex: true,
    };

    async function answerTo(patch: string) {
      const before = index();
      const said = await service.applyPatch("home", patch, false, "repo").then(
        () => "applied",
        (err: Error) => err.message,
      );
      return { said, sameIndex: index() === before };
    }

    it("is refused when it has a letter that windows-1250 lacks", async () => {
      await commit("a.txt", lines(ascii, plain, plain));
      await write("a.txt", lines(ascii, car, car));
      const { diff } = await service.diff("home", "repo", false, "a.txt");
      expect(await answerTo(hunk(diff, 0).replaceAll("ş", "ș"))).toEqual(refused);
    });

    it("is refused when an old file no longer has the change", async () => {
      await commit("a.txt", Buffer.concat([lines(ascii, plain, plain), country]));
      await write("a.txt", Buffer.concat([lines(ascii, car, plain), country]));
      const { diff } = await service.diff("home", "repo", false, "a.txt");
      git(["checkout", "-q", "--", "a.txt"]);
      expect(await answerTo(hunk(diff, 0))).toEqual(refused);
      await write("a.txt", Buffer.concat([lines(ascii, plain, country), country]));
      expect(await answerTo(hunk(diff, 0))).toEqual(refused);
    });

    it("is refused in a file with a NUL byte that isn't UTF-8", async () => {
      const long = Buffer.alloc(9000, "a line of text\n");
      await commit("a.txt", Buffer.concat([long, plain, hex("0a 61 0a 00 0a")]));
      await write("a.txt", Buffer.concat([long, car, hex("0a 61 0a 00 62 0a")]));
      git(["config", "diff.context", "0"]);
      const { diff } = await service.diff("home", "repo", false, "a.txt");
      expect(diff).toContain("+Ma\uFFFDina");
      expect(await answerTo(hunk(diff, 0))).toEqual(refused);
    });
  });

  // Files whose lines come again and again, so that a hunk fits in more places than its own.
  const blocks = Array.from({ length: 80 }, (_, i) => `line ${(i % 10) + 1}`);
  const ten = Array.from({ length: 10 }, (_, i) => `new ${i}`);
  const edit = (lines: string[], at: number, gone: number, ...put: string[]) => [
    ...lines.slice(0, at),
    ...put,
    ...lines.slice(at + gone),
  ];
  const text = (lines: string[]) => utf8(`${lines.join("\n")}\n`);

  describe("a hunk that is taken without the ones before it", () => {
    const places: [string, string, string[], string[], number[]][] = [
      ["after one that adds lines", "3", blocks, [...ten, ...edit(blocks, 44, 1, "other")], [1]],
      ["after one that takes lines away", "3", [...ten, ...blocks], edit(blocks, 44, 1, "other"), [1]],
      ["when it only adds lines", "0", blocks, [...ten, ...edit(blocks, 45, 0, "x", "y")], [1]],
      ["when it only takes lines away", "0", blocks, [...ten, ...edit(blocks, 44, 2)], [1]],
      [
        "with the first of three, without the second",
        "3",
        blocks,
        [...ten, ...edit(edit(blocks, 64, 1, "other"), 34, 0, ...ten)],
        [0, 2],
      ],
    ];

    it.each(places)("is staged where git add -p stages it, %s", async (_what, context, before, after, wanted) => {
      git(["config", "diff.context", context]);
      await commit("a.txt", text(before));
      await write("a.txt", text(after));
      const { ours, byGit } = await take("a.txt", wanted, false);
      expect(ours).toEqual(byGit);
    });

    // The same changes the other way round, so that the lines to take out are the ones that come again.
    it.each(places)("is unstaged where git reset -p unstages it, %s", async (_what, context, after, before, wanted) => {
      git(["config", "diff.context", context]);
      await commit("a.txt", text(before));
      await write("a.txt", text(after));
      git(["add", "."]);
      const { ours, byGit } = await take("a.txt", wanted, true);
      expect(ours).toEqual(byGit);
    });

    it("is staged and unstaged in its place in a windows-1250 file", async () => {
      const old = (lines: string[]) =>
        Buffer.concat(lines.map((line) => Buffer.concat([utf8(line), country, utf8("\n")])));
      const [odd, even] = [old(edit(blocks, 44, 1, "other")), old([...ten, ...blocks])];
      await commit("a.txt", odd);
      await write("a.txt", even);
      git(["add", "."]);
      const unstaged = await take("a.txt", 1, true);
      expect(unstaged.ours).toEqual(unstaged.byGit);
      git(["add", "."]);
      await write("a.txt", odd);
      const staged = await take("a.txt", 1, false);
      expect(staged.ours).toEqual(staged.byGit);
    });

    it("is found when git wrote a line of the file behind its numbers", async () => {
      // One byte far away that is not UTF-8: git decides about a patch only when there is none.
      const mixed = (lines: string[]) => Buffer.concat([text(lines.map((line) => `${line} țară`)), hex("fe 0a")]);
      await commit("a.txt", mixed(blocks));
      await write("a.txt", mixed([...ten, ...edit(blocks, 44, 1, "other")]));
      const expected = await byHand(["a.txt"], [1], false);
      const { diff } = await service.diff("home", "repo", false, "a.txt");
      const [first, second] = [...diff.matchAll(/^@@ /gm)].map((header) => header.index);
      const patch = `${diff.slice(0, first)}${diff.slice(second)}\n`;
      expect(patch).toContain("@@ line 1 țară\n");
      await service.applyPatch("home", patch, false, "repo");
      expect(index()).toBe(expected);
    });

    it("is counted from the hunk before it, whose lines look like the header of a file", async () => {
      await commit("a.txt", text(["-- a/b.txt", ...blocks]));
      await write("a.txt", text([...ten, "++ b/b.txt", ...edit(edit(blocks, 64, 1, "other"), 34, 0, ...ten)]));
      const expected = await byHand(["a.txt"], [0, 2], false);
      const patch = hunk((await service.diff("home", "repo", false, "a.txt")).diff, 0, 2);
      expect(patch).toContain("\n--- a/b.txt\n");
      await service.applyPatch("home", patch.slice(patch.indexOf("--- a/a.txt")), false, "repo");
      expect(index()).toBe(expected);
    });
  });

  describe("whatever the person's settings are, one hunk is staged as git add -p stages it", () => {
    const settings: [string, string, string][] = [
      ["a text conversion", "diff.up.textconv", "tr a-z A-Z <"],
      ["a diff program", "diff.external", "echo"],
      ["names without a prefix", "diff.noprefix", "true"],
      ["names with other prefixes", "diff.mnemonicPrefix", "true"],
    ];

    it.each(settings)("with %s", async (_what, name, value) => {
      await commit(".gitattributes", utf8("*.txt diff=up\n"));
      await commit("folder/a.txt", lines(country, plain, plain));
      await write("folder/a.txt", lines(country, car, car));
      git(["config", name, value]);
      const { diff, ours, byGit } = await take("folder/a.txt", 1, false);
      expect(ours).toEqual(byGit);
      expect(diff).toContain("+Maşina");
    });

    it.each(settings)("with %s, in a new file", async (_what, name, value) => {
      await commit(".gitattributes", utf8("*.txt diff=up\n"));
      await write("a.txt", lines(country, car, car));
      git(["add", "-N", "--", "a.txt"]);
      git(["config", name, value]);
      const { ours, byGit } = await take("a.txt", 0, false);
      expect(ours).toEqual(byGit);
    });
  });

  describe("a file with the line breaks of Windows", () => {
    it.each([
      ["when the file goes on after it", "a\r\nb\r\nc\r\nd\r\n", "a\r\nB\r\nc\r\nd\r\n"],
      ["when it is the end of the file", "a\r\nb\r\n", "a\r\nB\r\n"],
      ["when it adds the last line", "ș\r\nb\r\n", "ș\r\nb\r\nc\r\n"],
    ])("has its last hunk staged as git add -p stages it, %s", async (_what, before, after) => {
      await commit("a.txt", utf8(before));
      await write("a.txt", utf8(after));
      const { ours, byGit } = await take("a.txt", 0, false);
      expect(ours).toEqual(byGit);
    });
  });

  describe("a patch of many files", () => {
    /** The diff of 51 changed files, of which the first ones have a letter in their change. */
    async function manyFiles(withLetter: number): Promise<string> {
      const names = Array.from({ length: 51 }, (_, i) => `f${i}.txt`);
      await Promise.all(names.map((name) => write(name, utf8("one\n"))));
      git(["add", "."]);
      git(["commit", "-q", "-m", "many"]);
      await Promise.all(names.map((name, i) => write(name, utf8(i < withLetter ? "doi ă\n" : "two\n"))));
      return `${(await service.diff("home", "repo")).diff}\n`;
    }

    it("is refused when more than 50 of them have letters outside ASCII", async () => {
      const patch = await manyFiles(51);
      const before = index();
      await expect(service.applyPatch("home", patch, false, "repo")).rejects.toThrow(
        "That patch changes more than 50 files with letters outside ASCII. Stage the files whole",
      );
      expect(index()).toBe(before);
    });

    it("is staged when only one of them has", async () => {
      await service.applyPatch("home", await manyFiles(1), false, "repo");
      const staged = index();
      git(["add", "."]);
      expect(staged).toBe(index());
    });
  });

  describe("the patch for a UTF-8 file", () => {
    /** What the last `git apply` read, as it came. */
    let given: () => Promise<Buffer>;

    beforeEach(async () => {
      const [bin, real] = [join(home, "bin"), execFileSync("which", ["git"]).toString().trim()];
      await fs.mkdir(bin);
      const keep = `for a; do [ "$a" = apply ] && { cat > "$HOME/given"; exec ${real} "$@" < "$HOME/given"; }; done`;
      await fs.writeFile(join(bin, "git"), `#!/bin/sh\n${keep}\nexec ${real} "$@"\n`, { mode: 0o755 });
      process.env.PATH = `${bin}:${process.env.PATH}`;
      given = () => fs.readFile(join(home, "given"));
    });

    const letters = ["țară", "Masina", "Mașina", "Maşină"].map(utf8);

    it.each([
      ["with letters that windows-1250 lacks", letters[2], "\n"],
      ["with letters that windows-1250 has too", letters[3], "\n"],
      ["with the line breaks of Windows", letters[3], "\r\n"],
    ])("reaches git byte for byte, %s", async (_what, word, end) => {
      await commit("a.txt", lines(letters[0], letters[1], letters[1], end));
      await write("a.txt", lines(letters[0], word, word, end));
      const { diff } = await service.diff("home", "repo", false, "a.txt");
      expect(`${diff}\n`).toBe(git(["diff", "--", "a.txt"]).toString("utf8"));
      await service.applyPatch("home", hunk(diff, 0), false, "repo");
      expect((await given()).toString("hex")).toBe(utf8(hunk(diff, 0)).toString("hex"));
    });

    it("keeps every number when the whole diff is sent as it came", async () => {
      git(["config", "diff.context", "0"]);
      const before = ["-- a/b.txt", ...blocks, "ț"];
      await commit("a.txt", text(before));
      await commit("b.txt", text(blocks));
      const after = [
        ["++ b/b.txt", 70, 1],
        ["ș", 50, 1],
        ["x", 30, 0],
      ] as const;
      await write(
        "a.txt",
        text(
          edit(
            after.reduce((all, [put, at, gone]) => edit(all, at, gone, put), before),
            10,
            2,
          ),
        ),
      );
      await write("b.txt", text(["-- a/a.txt", ...edit(blocks, 40, 3)]));
      const patch = `${(await service.diff("home", "repo")).diff}\n`;
      expect(patch.match(/^@@ .*? @@/gm)).toEqual([
        "@@ -11,2 +10,0 @@",
        "@@ -30,0 +29 @@",
        "@@ -51 +50 @@",
        "@@ -71 +70 @@",
        "@@ -0,0 +1 @@",
        "@@ -41,3 +41,0 @@",
      ]);
      await service.applyPatch("home", patch, false, "repo");
      expect((await given()).toString("utf8")).toBe(patch);
      const staged = index();
      git(["add", "."]);
      expect(staged).toBe(index());
      await service.applyPatch("home", patch, true, "repo");
      expect((await given()).toString("utf8")).toBe(patch);
    });

    it("reaches git byte for byte when the file changed since, and git decides", async () => {
      await commit("a.txt", lines(ascii, plain, plain));
      await write("a.txt", lines(ascii, letters[3], plain));
      const patch = hunk((await service.diff("home", "repo", false, "a.txt")).diff, 0);
      await write("a.txt", lines(ascii, letters[2], plain));
      await service.applyPatch("home", patch, false, "repo");
      expect((await given()).toString("hex")).toBe(utf8(patch).toString("hex"));
      expect(git(["show", ":a.txt"]).equals(lines(ascii, letters[3], plain))).toBe(true);
    });
  });
});
