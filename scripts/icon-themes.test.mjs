import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { lstatSync, mkdtempSync, readdirSync, readFileSync, readlinkSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { after, before, describe, it } from "node:test";
import { fileURLToPath } from "node:url";

const script = path.join(path.dirname(fileURLToPath(import.meta.url)), "icon-themes.mjs");

describe("the Linux icon themes", () => {
  let out;
  const read = (...parts) => readFileSync(path.join(out, ...parts), "utf8");

  before(() => {
    out = mkdtempSync(path.join(tmpdir(), "icon-themes-"));
    execFileSync(process.execPath, [script, out]);
  });
  after(() => rmSync(out, { recursive: true, force: true }));

  it("writes one theme for each look", () => {
    assert.deepEqual(readdirSync(out).sort(), [
      "ImbatranimOS-Apricot-Dark",
      "ImbatranimOS-Apricot-Light",
      "ImbatranimOS-Classic",
      "ImbatranimOS-Classic-Dark",
    ]);
    for (const theme of readdirSync(out)) assert.match(read(theme, "index.theme"), /^Directories=scalable\/apps$/m);
  });

  it("holds 17 drawings, and every alias is a relative link to one of them", () => {
    const apps = path.join(out, "ImbatranimOS-Apricot-Light", "scalable", "apps");
    const all = readdirSync(apps);
    const links = all.filter((name) => lstatSync(path.join(apps, name)).isSymbolicLink());
    assert.equal(all.length - links.length, 17);
    assert.equal(links.length, 14);
    assert.equal(readlinkSync(path.join(apps, "terminal.svg")), "utilities-terminal.svg");
    assert.equal(readlinkSync(path.join(apps, "video-player.svg")), "multimedia-video-player.svg");
    for (const own of ["imbatranim-paint.svg", "imbatranim-diff.svg", "imbatranim-code-editor.svg"]) {
      assert.ok(all.includes(own), own);
    }
  });

  it("bakes each look's colours and corner into the file", () => {
    const terminal = (theme) => read(theme, "scalable", "apps", "utilities-terminal.svg");
    assert.match(terminal("ImbatranimOS-Apricot-Light"), /<rect width="24" height="24" rx="6" fill="#726156"\/>/);
    assert.match(terminal("ImbatranimOS-Apricot-Light"), /stroke="#f2a97e"/);
    assert.match(terminal("ImbatranimOS-Apricot-Dark"), /<rect width="24" height="24" rx="6" fill="#978579"\/>/);
    assert.match(terminal("ImbatranimOS-Classic"), /<rect width="24" height="24" rx="0" fill="#787980"\/>/);
    for (const theme of readdirSync(out)) {
      const apps = path.join(out, theme, "scalable", "apps");
      for (const file of readdirSync(apps)) assert.doesNotMatch(readFileSync(path.join(apps, file), "utf8"), /var\(/);
    }
  });

  it("links Classic Dark's drawings to Classic's", () => {
    assert.equal(
      readlinkSync(path.join(out, "ImbatranimOS-Classic-Dark", "scalable")),
      "../ImbatranimOS-Classic/scalable",
    );
  });
});
