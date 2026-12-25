import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { copyFileSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, it } from "node:test";
import { fileURLToPath } from "node:url";

import { namesFolder } from "./check-reference-paths.mjs";

const name = "check-reference-paths.mjs";
const script = path.join(path.dirname(fileURLToPath(import.meta.url)), name);

describe("a folder named in a text", () => {
  for (const text of [
    "<code>src/app.module.ts</code>",
    "src/app/x.ts",
    "docs/app/",
    "/app.module.ts",
    "/apps/backend/src/x.ts",
    "/app-data/x.ts",
    "~/app/x.ts",
    "//app/x.ts",
  ]) {
    it(`does not find /app in ${text}`, () => assert.equal(namesFolder(text, "/app"), false));
  }

  for (const text of [
    "<code>/app/apps/backend/src/x.ts</code>",
    '{"file":"/app/src/x.ts"}',
    "File:\n/app/src/x.ts",
    "/app/src/x.ts:31",
    "built in /app",
    "<b>/app</b>",
    "src/app.module.ts and /app/src/x.ts",
  ]) {
    it(`finds /app in ${JSON.stringify(text)}`, () => assert.equal(namesFolder(text, "/app"), true));
  }

  it("finds a folder of two parts, and not one that only starts the same", () => {
    assert.equal(namesFolder("(/srv/site/src/x.ts)", "/srv/site"), true);
    assert.equal(namesFolder("(/srv/site2/src/x.ts)", "/srv/site"), false);
  });

  for (const [where, text, folder] of [
    ["after a line break that JSON writes as \\n", '{"body":"File\\n/app/src/x.ts"}', "/app"],
    ["in a file address", "file:///srv/site/src/x.ts", "/srv/site"],
    ["at the end of the last sentence", "built in /srv/site.", "/srv/site"],
    ["at the end of a sentence", "built in /srv/site. Then", "/srv/site"],
    ["before a full stop and a quote", '{"body":"built in /srv/site."}', "/srv/site"],
    ["before a full stop and a tag", "<p>built in /srv/site.</p>", "/srv/site"],
    ["before a quote", '{"root":"/app"}', "/app"],
    ["before a space", "from /app to", "/app"],
    ["before a colon", "/app:12", "/app"],
    ["with two folders", "Defined in /srv/site/src/x.ts:31", "/srv/site"],
  ]) {
    it(`finds ${folder} ${where}`, () => assert.equal(namesFolder(text, folder), true));
  }

  for (const [what, text, folder] of [
    ["a folder under one that ends in a dot", "../app/x.ts", "/app"],
    ["a second slash", "docs//app/x.ts", "/app"],
    ["a folder under one with an accent", "caf\u00e9/app/x.ts", "/app"],
    ["a longer name", "/application/x.ts", "/app"],
    ["a longer name with a dash", "/srv/site-old/x.ts", "/srv/site"],
    ["a longer name with an ending", "/srv/site.old/x.ts", "/srv/site"],
    ["the same two folders further down", "backup/srv/site/x.ts", "/srv/site"],
    ["a folder whose name ends in a full stop", "/srv/site./x.ts", "/srv/site"],
    ["a server of that name", "https://app/x.ts", "/app"],
  ]) {
    it(`does not take ${what} for ${folder}`, () => assert.equal(namesFolder(text, folder), false));
  }
});

// The check works out both folders from where it lies and who runs it, so the test gives it a repository and a home
// of its own.
describe("the reference's paths", () => {
  let base;
  let repo;
  let home;

  beforeEach(() => {
    base = mkdtempSync(path.join(tmpdir(), "reference-paths-"));
    repo = path.join(base, "checkout");
    home = path.join(base, "people", "somebody");
    mkdirSync(path.join(repo, "apps/docs/scripts"), { recursive: true });
    copyFileSync(script, path.join(repo, "apps/docs/scripts", name));
  });
  afterEach(() => rmSync(base, { recursive: true, force: true }));

  const page = (file, text) => {
    const full = path.join(repo, "apps/docs/static/reference/backend", file);
    mkdirSync(path.dirname(full), { recursive: true });
    writeFileSync(full, text);
  };
  const run = (homeFolder = home) => {
    const { status, stdout, stderr } = spawnSync(process.execPath, [path.join(repo, "apps/docs/scripts", name)], {
      cwd: base,
      encoding: "utf8",
      env: { ...process.env, HOME: homeFolder, USERPROFILE: homeFolder },
    });
    return { status, stdout, stderr };
  };

  it("passes when every page names a file from the backend's folder", () => {
    page("classes/Prefs.html", "<code>src/modules/prefs/prefs.dto.ts:31</code>");
    page("js/search/search_index.js", '{"file":"src/modules/prefs/prefs.dto.ts"}');
    assert.deepEqual(run(), { status: 0, stdout: "", stderr: "" });
  });

  it("fails on a page that names the checkout's folder", () => {
    page("index.html", "<p>src/main.ts</p>");
    page("classes/Prefs.html", `<code>${repo}/apps/backend/src/prefs.dto.ts:31</code>`);
    const { status, stderr } = run();
    assert.equal(status, 1);
    assert.match(stderr, /classes\/Prefs\.html/);
    assert.doesNotMatch(stderr, /index\.html/);
  });

  it("fails on a file of any kind that names the home folder", () => {
    page("index.html", "<p>src/main.ts</p>");
    page("llms.txt", `File: ${home}/elsewhere/main.ts`);
    const { status, stderr } = run();
    assert.equal(status, 1);
    assert.match(stderr, /llms\.txt/);
  });

  it("says that it leaves out a home folder of /, and still looks for the checkout", () => {
    page("index.html", "<p>src/main.ts / src/app.module.ts</p>");
    const { status, stdout } = run("/");
    assert.equal(status, 0);
    assert.match(stdout, /^Not looking for the home folder: .*\n$/);
    page("classes/Prefs.html", `<code>${repo}/apps/backend/src/prefs.dto.ts</code>`);
    assert.equal(run("/").status, 1);
  });

  it("counts every file and names five", () => {
    for (const n of [1, 2, 3, 4, 5, 6, 7]) page(`classes/C${n}.html`, repo);
    const { status, stderr } = run();
    assert.equal(status, 1);
    assert.match(stderr, /^7 of 7 reference files /);
    assert.equal(stderr.match(/classes\/C\d\.html/g).length, 5);
  });

  it("fails when there is no page to read", () => {
    mkdirSync(path.join(repo, "apps/docs/static/reference/backend"), { recursive: true });
    assert.equal(run().status, 1);
  });
});
