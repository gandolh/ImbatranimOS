import { BadRequestException, ConflictException } from "@nestjs/common";
import { FilesService } from "./files.service";
import * as fs from "fs/promises";
import * as os from "os";
import { join } from "path";
import type { Readable } from "stream";

async function collect(stream: Readable): Promise<Buffer> {
  const chunks: Buffer[] = [];
  for await (const chunk of stream) {
    chunks.push(Buffer.from(chunk as Buffer));
  }
  return Buffer.concat(chunks);
}

describe("FilesService (jail + real filesystem)", () => {
  let service: FilesService;
  let jail: string;
  let outside: string;
  const prevEnv = process.env.FILES_ROOT;

  beforeEach(async () => {
    jail = await fs.mkdtemp(join(os.tmpdir(), "imb-jail-"));
    outside = await fs.mkdtemp(join(os.tmpdir(), "imb-outside-"));
    process.env.FILES_ROOT = jail;
    service = new FilesService();
  });

  afterEach(async () => {
    process.env.FILES_ROOT = prevEnv;
    await fs.rm(jail, { recursive: true, force: true });
    await fs.rm(outside, { recursive: true, force: true });
  });

  describe("real filesystem round-trips", () => {
    it("mkdir + createFile land on the real disk and list back", async () => {
      await service.createDirectory("home", "projects");
      await service.createFile("home", "projects/readme.txt", "hi");

      const onDisk = await fs.readFile(join(jail, "projects/readme.txt"), "utf-8");
      expect(onDisk).toBe("hi");

      const listing = await service.list("home", "projects");
      expect(listing.map((e) => e.name).sort()).toEqual(["readme.txt"]);
    });

    it("says whether the bytes of a file are UTF-8 text", async () => {
      // "Rețetă" in windows-1250.
      await fs.writeFile(join(jail, "old.srt"), Buffer.from([0x52, 0x65, 0xfe, 0x65, 0x74, 0xe3]));
      await fs.writeFile(join(jail, "new.srt"), "\ufeffRețetă în șir\r\n");
      await fs.writeFile(join(jail, "empty.txt"), "");

      expect((await service.readFile("home", "old.srt")).utf8).toBe(false);
      expect(await service.readFile("home", "new.srt")).toMatchObject({
        utf8: true,
        content: "\ufeffRețetă în șir\r\n",
      });
      expect((await service.readFile("home", "empty.txt")).utf8).toBe(true);
    });

    it("addresses a real file whose name contains a percent-escape literal", async () => {
      await service.createFile("home", "a%2Bb.txt", "plus");
      await service.createFile("home", "report%20v2.txt", "space");

      expect(await fs.readFile(join(jail, "a%2Bb.txt"), "utf-8")).toBe("plus");
      expect(await fs.readFile(join(jail, "report%20v2.txt"), "utf-8")).toBe("space");

      expect((await service.readFile("home", "a%2Bb.txt")).content).toBe("plus");
      expect((await service.readFile("home", "report%20v2.txt")).content).toBe("space");

      const names = (await service.list("home")).map((e) => e.name);
      expect(names).toContain("a%2Bb.txt");
      expect(names).toContain("report%20v2.txt");
    });

    it("a file created directly on disk shows up via list (and vice versa)", async () => {
      await fs.writeFile(join(jail, "external.txt"), "made outside the api");
      const listing = await service.list("home");
      expect(listing.find((e) => e.name === "external.txt")).toBeTruthy();
    });

    it("round-trips a BINARY file byte-for-byte through upload + download", async () => {
      const bytes = Buffer.from([0x00, 0x01, 0x02, 0xff, 0xfe, 0x80, 0x7f, 0x00, 0xab, 0xcd]);
      const tmpSrc = join(outside, "upload-src.dat");
      await fs.writeFile(tmpSrc, bytes);
      await service.uploadFile("home", "bin/blob.dat", tmpSrc);
      await expect(fs.stat(tmpSrc)).rejects.toThrow();

      const stream = await service.readFileStream("home", "bin/blob.dat");
      const out = await collect(stream);
      expect(out.equals(bytes)).toBe(true);
      const onDisk = await fs.readFile(join(jail, "bin/blob.dat"));
      expect(onDisk.equals(bytes)).toBe(true);
    });

    it("move renames on the real disk", async () => {
      await service.createFile("home", "a.txt", "x");
      await service.move("home", "a.txt", "b.txt");
      await expect(fs.stat(join(jail, "a.txt"))).rejects.toBeTruthy();
      expect(await fs.readFile(join(jail, "b.txt"), "utf-8")).toBe("x");
    });

    it("delete removes from the real disk", async () => {
      await service.createFile("home", "gone.txt", "x");
      await service.delete("home", "gone.txt");
      await expect(fs.stat(join(jail, "gone.txt"))).rejects.toBeTruthy();
    });
  });

  describe("path-traversal jail", () => {
    it("refuses ../../etc/passwd", async () => {
      await expect(service.resolveSafe("home", "../../etc/passwd")).rejects.toThrow(/traversal/i);
      await expect(service.list("home", "../../etc")).rejects.toThrow(/traversal/i);
    });

    it("refuses deeper ../ escapes and absolute re-rooting", async () => {
      await expect(service.resolveSafe("home", "../../../../../../etc/passwd")).rejects.toThrow(/traversal/i);
      const { abs } = await service.resolveSafe("home", "/etc/passwd");
      expect(abs).toBe(join(jail, "etc/passwd"));
    });

    it("takes %2e%2e and %2f as the letters of a name in the home", async () => {
      const { abs } = await service.resolveSafe("home", "%2e%2e/%2e%2e/etc/passwd");
      expect(abs).toBe(join(jail, "%2e%2e/%2e%2e/etc/passwd"));
      const flat = await service.resolveSafe("home", "%2e%2e%2f%2e%2e%2fetc%2fpasswd");
      expect(flat.abs).toBe(join(jail, "%2e%2e%2f%2e%2e%2fetc%2fpasswd"));
      await expect(service.readFile("home", "%2e%2e/%2e%2e/etc/passwd")).rejects.toThrow(/not found/i);
    });

    it("treats double-encoded %252e as a safe in-jail literal (no over-decode)", async () => {
      const { abs } = await service.resolveSafe("home", "%252e%252e/%252e%252e/etc");
      expect(abs.startsWith(jail + "/")).toBe(true);
      expect(abs).toBe(join(jail, "%252e%252e/%252e%252e/etc"));
    });

    it("refuses NUL byte injection", async () => {
      await expect(service.resolveSafe("home", "ok\0/../../etc")).rejects.toThrow();
    });

    it("refuses a symlink that points outside the jail", async () => {
      await fs.writeFile(join(outside, "secret.txt"), "top secret");
      await fs.symlink(outside, join(jail, "escape"), "dir");

      await expect(service.resolveSafe("home", "escape/secret.txt")).rejects.toThrow(/traversal/i);
      await expect(service.list("home", "escape")).rejects.toThrow(/traversal/i);
      await expect(service.readFile("home", "escape/secret.txt")).rejects.toThrow(/traversal/i);
    });

    it("refuses writing THROUGH a symlinked directory to escape the jail", async () => {
      await fs.symlink(outside, join(jail, "link"), "dir");
      await expect(service.createFile("home", "link/planted.txt", "nope")).rejects.toThrow(/traversal/i);
    });

    it("allows legitimate nested paths inside the jail", async () => {
      const { abs } = await service.resolveSafe("home", "a/b/c.txt");
      expect(abs).toBe(join(jail, "a/b/c.txt"));
    });

    it("refuses a mid-segment ../ that climbs out (a/../../etc)", async () => {
      await expect(service.resolveSafe("home", "a/b/../../../etc/passwd")).rejects.toThrow(/traversal/i);
    });

    it("normalises an in-jail mid-segment ../ without escaping", async () => {
      const { abs } = await service.resolveSafe("home", "a/b/../c.txt");
      expect(abs).toBe(join(jail, "a/c.txt"));
    });

    it("treats backslashes as literal filename chars on POSIX (no escape)", async () => {
      const { abs } = await service.resolveSafe("home", "..\\..\\etc");
      expect(abs.startsWith(jail)).toBe(true);
    });

    it("takes leading backslashes as letters of the name, which cannot re-root", async () => {
      const { abs } = await service.resolveSafe("home", "\\\\etc\\passwd");
      expect(abs).toBe(`${jail}/\\\\etc\\passwd`);
    });

    // Where each path leads in the home, when a link at its end is followed and when it is not.
    it.each<[path: string, followed: string | null, itself: string | null]>([
      ["../../etc/passwd", null, null],
      ["/../../etc/passwd", null, null],
      ["in/../../x", null, null],
      ["..", null, null],
      ["../", null, null],
      ["a\0/../../x", null, null],
      ["out/secret.txt", null, null],
      ["out/new.txt", null, null],
      ["out", null, "out"],
      ["out-again", null, "out-again"],
      ["out-again/secret.txt", null, null],
      ["gone", "gone", "gone"],
      ["..%2f..%2fetc%2fpasswd", "..%2f..%2fetc%2fpasswd", "..%2f..%2fetc%2fpasswd"],
      ["%2e%2e/", "%2e%2e", "%2e%2e"],
      ["..\\..\\", "..\\..\\", "..\\..\\"],
      ["/etc/passwd", "etc/passwd", "etc/passwd"],
      ["//etc/passwd", "etc/passwd", "etc/passwd"],
      ["in/../mine.txt", "mine.txt", "mine.txt"],
      ["", "", ""],
      [".", "", ""],
      ["./", "", ""],
      ["///", "", ""],
    ])("%j stays in the home or is refused", async (path, followed, itself) => {
      await fs.symlink(outside, join(jail, "out"));
      await fs.symlink("out", join(jail, "out-again"));
      await fs.symlink("nowhere", join(jail, "gone"));
      const lead = (at: Promise<{ abs: string; key: string }>) =>
        at.then(
          ({ abs, key }) => {
            expect(key).toBe(abs);
            return abs;
          },
          (err: unknown) => {
            expect(err).toBeInstanceOf(BadRequestException);
            return null;
          },
        );
      const inHome = (rel: string | null) => rel && join(jail, rel);
      expect(await lead(service.resolveSafe("home", path))).toBe(followed === "" ? jail : inHome(followed));
      expect(await lead(service.resolveSafeNoFollow("home", path))).toBe(itself === "" ? jail : inHome(itself));
    });
  });

  describe("renaming a link", () => {
    beforeEach(async () => {
      await fs.mkdir(join(jail, "folder"));
      await fs.writeFile(join(jail, "folder", "a.txt"), "inside");
      await fs.writeFile(join(outside, "secret.txt"), "outside");
    });

    it.each([
      ["a folder", () => "folder"],
      ["outside the home", () => outside],
      ["gone", () => "nowhere"],
    ])("acts on the link when its target is %s, and leaves the target", async (_, target) => {
      const to = target();
      await fs.symlink(to, join(jail, "link"));
      expect(await service.move("home", "link", "renamed")).toMatchObject({ name: "renamed", isSymlink: true });
      expect((await fs.readdir(jail)).sort()).toEqual(["folder", "renamed"]);
      expect(await fs.readlink(join(jail, "renamed"))).toBe(to);
      expect(await fs.readdir(join(jail, "folder"))).toEqual(["a.txt"]);
      expect(await fs.readdir(outside)).toEqual(["secret.txt"]);
    });

    it("does not replace a link whose target is gone", async () => {
      await fs.symlink("nowhere", join(jail, "link"));
      await expect(service.move("home", "folder/a.txt", "link")).rejects.toThrow(/already exists/i);
      expect(await fs.readlink(join(jail, "link"))).toBe("nowhere");
      expect(await fs.readFile(join(jail, "folder", "a.txt"), "utf-8")).toBe("inside");
    });
  });

  it.each(["", ".", "./", "/", "///"])("refuses to delete the root folder itself, named %j", async (path) => {
    await expect(service.delete("home", path)).rejects.toThrow(BadRequestException);
    expect(await fs.readdir(jail)).toEqual([]);
  });

  describe("delete acts on the link itself (never the target)", () => {
    it("removes a BROKEN symlink instead of 404ing", async () => {
      await fs.symlink("does-not-exist", join(jail, "broken"));
      await expect(service.delete("home", "broken")).resolves.toBeUndefined();
      await expect(fs.lstat(join(jail, "broken"))).rejects.toThrow();
    });

    it("removes an OUT-OF-JAIL symlink without touching its target", async () => {
      await fs.writeFile(join(outside, "secret.txt"), "top secret");
      await fs.symlink(join(outside, "secret.txt"), join(jail, "escape"));

      await expect(service.delete("home", "escape")).resolves.toBeUndefined();
      await expect(fs.lstat(join(jail, "escape"))).rejects.toThrow();
      expect(await fs.readFile(join(outside, "secret.txt"), "utf-8")).toBe("top secret");
    });

    it("still 404s a path that simply does not exist", async () => {
      await expect(service.delete("home", "nope.txt")).rejects.toThrow(/not found/i);
    });
  });

  describe("move/copy reject nesting a folder into itself (400, not 500)", () => {
    beforeEach(async () => {
      await service.createDirectory("home", "a");
    });

    it("move a → a/b is a 400", async () => {
      await expect(service.move("home", "a", "a/b")).rejects.toThrow(/into itself/i);
    });

    it("copy a → a/b is a 400", async () => {
      await expect(service.copy("home", "a", "a/b")).rejects.toThrow(/into itself/i);
    });
  });

  describe("search (jailed + bounded)", () => {
    const capEnvKeys = [
      "FILES_SEARCH_MAX_RESULTS",
      "FILES_SEARCH_MAX_ENTRIES",
      "FILES_SEARCH_MAX_DEPTH",
      "FILES_SEARCH_BUDGET_MS",
      "FILES_SEARCH_MAX_CONTENT_BYTES",
      "FILES_SEARCH_MAX_MATCHES",
      "FILES_SEARCH_MAX_MATCH_CHARS",
    ];
    const capEnvSnapshot: Record<string, string | undefined> = {};
    beforeEach(() => {
      for (const k of capEnvKeys) capEnvSnapshot[k] = process.env[k];
    });
    afterEach(() => {
      for (const k of capEnvKeys) {
        if (capEnvSnapshot[k] === undefined) delete process.env[k];
        else process.env[k] = capEnvSnapshot[k];
      }
    });

    it("finds a file by case-insensitive filename substring", async () => {
      await service.createDirectory("home", "docs");
      await service.createFile("home", "docs/Report-2026.txt", "body");
      await service.createFile("home", "docs/notes.md", "body");

      const { items, truncated } = await service.search("home", "report");
      expect(truncated).toBe(false);
      expect(items.map((i) => i.name)).toEqual(["Report-2026.txt"]);
      expect(items[0].path).toBe(join("docs", "Report-2026.txt"));
      expect(items[0].type).toBe("file");
    });

    it("matches directory names too and returns type directory", async () => {
      await service.createDirectory("home", "my-secret-folder");
      const { items } = await service.search("home", "secret");
      expect(items).toEqual([
        {
          name: "my-secret-folder",
          path: "my-secret-folder",
          type: "directory",
        },
      ]);
    });

    it("content grep finds a string inside a text file (content flag)", async () => {
      await service.createFile("home", "a.txt", "hello WORLD inside");
      await service.createFile("home", "b.txt", "nothing here");

      const plain = await service.search("home", "world");
      expect(plain.items).toEqual([]);

      const grep = await service.search("home", "world", { content: true });
      expect(grep.items.map((i) => i.name)).toEqual(["a.txt"]);
    });

    it("content grep skips binary files (NUL byte) and oversized files", async () => {
      await fs.writeFile(join(jail, "blob.bin"), Buffer.from([0x6e, 0x65, 0x65, 0x64, 0x00, 0x6c, 0x65]));
      const bin = await service.search("home", "need", { content: true });
      expect(bin.items).toEqual([]);

      process.env.FILES_SEARCH_MAX_CONTENT_BYTES = "8";
      await service.createFile("home", "big.txt", "this is a long needle line");
      const big = await service.search("home", "needle", { content: true });
      expect(big.items).toEqual([]);
    });

    it("jail holds: an unknown root is rejected via resolveSafe", async () => {
      await expect(service.search("nope", "x")).rejects.toThrow(/unknown root/i);
    });

    it("jail holds: a symlink out of the jail is never followed", async () => {
      await fs.writeFile(join(outside, "target-secret.txt"), "x");
      await fs.symlink(outside, join(jail, "escape"), "dir");

      const { items } = await service.search("home", "secret");
      expect(items).toEqual([]);
    });

    it("result cap trips → truncated, list bounded", async () => {
      process.env.FILES_SEARCH_MAX_RESULTS = "3";
      for (let i = 0; i < 10; i++) {
        await service.createFile("home", `match-${i}.txt`, "x");
      }
      const { items, truncated } = await service.search("home", "match");
      expect(items).toHaveLength(3);
      expect(truncated).toBe(true);
    });

    it("entry-scan cap trips → truncated", async () => {
      process.env.FILES_SEARCH_MAX_ENTRIES = "2";
      for (let i = 0; i < 10; i++) {
        await service.createFile("home", `file-${i}.txt`, "x");
      }
      const { truncated } = await service.search("home", "zzz-no-match");
      expect(truncated).toBe(true);
    });

    it("skips node_modules, .git and dot-directories", async () => {
      await service.createDirectory("home", "node_modules");
      await service.createFile("home", "node_modules/match.txt", "x");
      await service.createDirectory("home", ".git");
      await service.createFile("home", ".git/match.txt", "x");
      await service.createDirectory("home", ".hidden");
      await service.createFile("home", ".hidden/match.txt", "x");
      await service.createFile("home", "match.txt", "x");

      const { items } = await service.search("home", "match");
      expect(items.map((i) => i.path)).toEqual(["match.txt"]);
    });

    describe("folder scope", () => {
      beforeEach(async () => {
        await service.createDirectory("home", "docs");
        await service.createDirectory("home", "docs/sub");
        await service.createFile("home", "docs/report-a.md", "x");
        await service.createFile("home", "docs/sub/report-c.md", "x");
        await service.createFile("home", "report-b.md", "x");
      });

      it("searches only under the scope", async () => {
        const { items } = await service.search("home", "report", {
          path: "docs",
        });
        expect(items.map((i) => i.path).sort()).toEqual(["docs/report-a.md", "docs/sub/report-c.md"]);
      });

      it("emits ROOT-relative paths, not scope-relative ones", async () => {
        const { items } = await service.search("home", "report-a", {
          path: "docs",
        });
        expect(items.map((i) => i.path)).toEqual(["docs/report-a.md"]);
      });

      it("omitting the scope still walks the whole root", async () => {
        const { items } = await service.search("home", "report");
        expect(items.map((i) => i.path).sort()).toEqual(["docs/report-a.md", "docs/sub/report-c.md", "report-b.md"]);
      });

      it("an empty scope is the same as no scope", async () => {
        const scoped = await service.search("home", "report", { path: "" });
        const unscoped = await service.search("home", "report");
        expect(scoped).toEqual(unscoped);
      });

      it("rejects a traversal scope — the jail applies to it too", async () => {
        await expect(service.search("home", "report", { path: "../.." })).rejects.toThrow(/traversal/i);
      });

      it("still honours the caps inside a scope", async () => {
        process.env.FILES_SEARCH_MAX_RESULTS = "1";
        const { items, truncated } = await service.search("home", "report", {
          path: "docs",
        });
        expect(items).toHaveLength(1);
        expect(truncated).toBe(true);
      });

      it("scopes the content grep as well", async () => {
        await service.createFile("home", "docs/has.txt", "needle here");
        await service.createFile("home", "outside.txt", "needle here");

        const { items } = await service.search("home", "needle", {
          content: true,
          path: "docs",
        });
        expect(items.map((i) => i.path)).toEqual(["docs/has.txt"]);
      });
    });

    describe("match lines", () => {
      beforeEach(async () => {
        await service.createFile(
          "home",
          "code.ts",
          ["const a = 1", "function needle() {}", "const b = 2", "  needle()  "].join("\n"),
        );
      });

      it("reports 1-based line numbers and the trimmed line text", async () => {
        const { items } = await service.search("home", "needle", {
          content: true,
          matches: true,
        });
        const hit = items.find((i) => i.path === "code.ts");
        expect(hit?.matches).toEqual([
          { line: 2, text: "function needle() {}" },
          { line: 4, text: "needle()" },
        ]);
      });

      it("omits `matches` entirely unless asked for — the palette shape is untouched", async () => {
        const withContent = await service.search("home", "needle", {
          content: true,
        });
        expect(withContent.items[0]).not.toHaveProperty("matches");

        const nameOnly = await service.search("home", "code");
        expect(nameOnly.items[0]).not.toHaveProperty("matches");
      });

      it("is byte-identical to the pre-brief-113 response when not opted in", async () => {
        const { items } = await service.search("home", "needle", {
          content: true,
        });
        expect(items).toEqual([{ name: "code.ts", path: "code.ts", type: "file" }]);
      });

      it("caps the matches reported per file", async () => {
        process.env.FILES_SEARCH_MAX_MATCHES = "2";
        await service.createFile("home", "many.txt", ["needle", "needle", "needle", "needle"].join("\n"));
        const { items } = await service.search("home", "needle", {
          content: true,
          matches: true,
        });
        const hit = items.find((i) => i.path === "many.txt");
        expect(hit?.matches).toHaveLength(2);
        expect(hit?.matches?.map((m) => m.line)).toEqual([1, 2]);
      });

      it("caps the length of a single previewed line", async () => {
        process.env.FILES_SEARCH_MAX_MATCH_CHARS = "20";
        await service.createFile("home", "long.txt", `needle${"x".repeat(500)}`);
        const { items } = await service.search("home", "needle", {
          content: true,
          matches: true,
        });
        const hit = items.find((i) => i.path === "long.txt");
        expect(hit?.matches?.[0].text).toHaveLength(20);
      });

      it("matches case-insensitively, like the rest of the search", async () => {
        await service.createFile("home", "case.txt", "NEEDLE in caps");
        const { items } = await service.search("home", "needle", {
          content: true,
          matches: true,
        });
        const hit = items.find((i) => i.path === "case.txt");
        expect(hit?.matches).toEqual([{ line: 1, text: "NEEDLE in caps" }]);
      });

      it("skips binary files without reporting lines", async () => {
        await service.createFile("home", "bin.dat", "needle\u0000needle");
        const { items } = await service.search("home", "needle", {
          content: true,
          matches: true,
        });
        expect(items.map((i) => i.path)).not.toContain("bin.dat");
      });

      it("still returns a name hit with no lines when only the NAME matches", async () => {
        await service.createFile("home", "needle-named.txt", "nothing inside");
        const { items } = await service.search("home", "needle", {
          content: true,
          matches: true,
        });
        const hit = items.find((i) => i.path === "needle-named.txt");
        expect(hit).toBeDefined();
        expect(hit?.matches).toBeUndefined();
      });
    });
  });

  describe("uploadFile is atomic", () => {
    async function stageTmp(content: string): Promise<string> {
      const dir = await fs.mkdtemp(join(os.tmpdir(), "imb-up-"));
      const p = join(dir, "upload.bin");
      await fs.writeFile(p, content);
      return p;
    }

    it("replaces an existing file with the new bytes", async () => {
      await service.createFile("home", "doc.txt", "old contents");
      await service.uploadFile("home", "doc.txt", await stageTmp("new contents"));
      expect(await fs.readFile(join(jail, "doc.txt"), "utf-8")).toBe("new contents");
    });

    it("leaves the original intact when the source vanishes mid-upload", async () => {
      await service.createFile("home", "important.txt", "the only copy");
      const tmp = await stageTmp("replacement");
      await fs.rm(tmp);

      await expect(service.uploadFile("home", "important.txt", tmp)).rejects.toThrow();

      expect(await fs.readFile(join(jail, "important.txt"), "utf-8")).toBe("the only copy");
      expect(await fs.readdir(jail)).toEqual(["important.txt"]);
    });

    it("leaves the original intact when the commit itself fails", async () => {
      await service.createDirectory("home", "blocked");
      await service.createFile("home", "blocked/keep.txt", "still here");

      await expect(service.uploadFile("home", "blocked", await stageTmp("replacement"))).rejects.toThrow();

      expect(await fs.readFile(join(jail, "blocked/keep.txt"), "utf-8")).toBe("still here");
      expect(await fs.readdir(jail)).toEqual(["blocked"]);
    });

    it("removes the multer temp file on success", async () => {
      const tmp = await stageTmp("hello");
      await service.uploadFile("home", "new.bin", tmp);
      await expect(fs.access(tmp)).rejects.toThrow();
    });

    it("removes the multer temp file when the commit fails", async () => {
      await service.createDirectory("home", "blocked");
      const tmp = await stageTmp("replacement");
      await expect(service.uploadFile("home", "blocked", tmp)).rejects.toThrow();
      await expect(fs.access(tmp)).rejects.toThrow();
    });

    it("creates a file that did not exist yet, including its parents", async () => {
      await service.uploadFile("home", "nested/new.bin", await stageTmp("hello"));
      expect(await fs.readFile(join(jail, "nested/new.bin"), "utf-8")).toBe("hello");
    });

    it("preserves the existing file mode across the rename", async () => {
      await service.createFile("home", "secret.txt", "old");
      await fs.chmod(join(jail, "secret.txt"), 0o600);
      await service.uploadFile("home", "secret.txt", await stageTmp("new"));

      const mode = (await fs.stat(join(jail, "secret.txt"))).mode & 0o777;
      expect(mode).toBe(0o600);
    });

    it("still refuses to escape the jail", async () => {
      await expect(service.uploadFile("home", "../escape.bin", await stageTmp("nope"))).rejects.toThrow();
      await expect(fs.access(join(outside, "..", "escape.bin"))).rejects.toThrow();
    });
  });

  describe("writeFile is atomic too", () => {
    it("replaces an existing file and leaves no staging file", async () => {
      await service.createFile("home", "note.txt", "old contents");
      await service.writeFile("home", "note.txt", "new contents");
      expect(await fs.readFile(join(jail, "note.txt"), "utf-8")).toBe("new contents");
      expect(await fs.readdir(jail)).toEqual(["note.txt"]);
    });

    it("creates a file that did not exist yet, including its parents", async () => {
      await service.writeFile("home", "a/b/new.txt", "hello");
      expect(await fs.readFile(join(jail, "a/b/new.txt"), "utf-8")).toBe("hello");
    });

    it("preserves the existing file mode", async () => {
      await service.createFile("home", "secret.txt", "old");
      await fs.chmod(join(jail, "secret.txt"), 0o600);
      await service.writeFile("home", "secret.txt", "new");
      const mode = (await fs.stat(join(jail, "secret.txt"))).mode & 0o777;
      expect(mode).toBe(0o600);
    });

    it("leaves a directory in the way untouched, with no staging file", async () => {
      await service.createDirectory("home", "blocked");
      await service.createFile("home", "blocked/keep.txt", "still here");
      await expect(service.writeFile("home", "blocked", "replacement")).rejects.toThrow();
      expect(await fs.readFile(join(jail, "blocked/keep.txt"), "utf-8")).toBe("still here");
      expect(await fs.readdir(jail)).toEqual(["blocked"]);
    });
  });

  describe("saves detect external changes", () => {
    const tmpUpload = async (content: string) => {
      const dir = await fs.mkdtemp(join(os.tmpdir(), "imb-155-"));
      const p = join(dir, "up.bin");
      await fs.writeFile(p, content);
      return p;
    };

    it("reports a version on read and on every entry", async () => {
      const entry = await service.writeFile("home", "a.txt", "one");
      const read = await service.readFile("home", "a.txt");
      expect(read.version).toBe(entry.version);
      expect(read.version).toMatch(/^\d+-3$/);
    });

    it("writes when the expected version still matches, and returns the new one", async () => {
      const first = await service.writeFile("home", "a.txt", "one");
      const second = await service.writeFile("home", "a.txt", "two!", first.version);
      expect(await fs.readFile(join(jail, "a.txt"), "utf-8")).toBe("two!");
      expect(second.version).not.toBe(first.version);
    });

    it("refuses a stale version with 409 and the current token, writing nothing", async () => {
      const opened = await service.writeFile("home", "notes.txt", "mine");
      await fs.appendFile(join(jail, "notes.txt"), "\nfrom the terminal");
      const err = (await service
        .writeFile("home", "notes.txt", "mine plus one", opened.version)
        .catch((e: unknown) => e)) as ConflictException;
      expect(err).toBeInstanceOf(ConflictException);
      const body = err.getResponse() as { current: string | null };
      expect(body.current).toBe((await service.readFile("home", "notes.txt")).version);
      expect(await fs.readFile(join(jail, "notes.txt"), "utf-8")).toBe("mine\nfrom the terminal");
    });

    it("a file deleted meanwhile is a conflict with current null", async () => {
      const opened = await service.writeFile("home", "gone.txt", "x");
      await fs.rm(join(jail, "gone.txt"));
      const err = (await service
        .writeFile("home", "gone.txt", "y", opened.version)
        .catch((e: unknown) => e)) as ConflictException;
      expect((err.getResponse() as { current: unknown }).current).toBeNull();
    });

    it("no expected token is the old blind overwrite", async () => {
      await service.writeFile("home", "a.txt", "one");
      await fs.appendFile(join(jail, "a.txt"), " changed");
      await service.writeFile("home", "a.txt", "overwrite");
      expect(await fs.readFile(join(jail, "a.txt"), "utf-8")).toBe("overwrite");
    });

    it("uploads honour the same precondition", async () => {
      const opened = await service.writeFile("home", "doc.bin", "v1");
      await fs.writeFile(join(jail, "doc.bin"), "v1 edited elsewhere");
      await expect(service.uploadFile("home", "doc.bin", await tmpUpload("v2"), opened.version)).rejects.toBeInstanceOf(
        ConflictException,
      );
      expect(await fs.readFile(join(jail, "doc.bin"), "utf-8")).toBe("v1 edited elsewhere");
      const current = (await service.readFile("home", "doc.bin")).version;
      await service.uploadFile("home", "doc.bin", await tmpUpload("v2"), current);
      expect(await fs.readFile(join(jail, "doc.bin"), "utf-8")).toBe("v2");
    });
  });
});
