import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";
import { describe, it } from "node:test";

// The same two starts as the plugin `licenceTexts` in apps/core/vite.config.ts.
const fromCore = createRequire(new URL("../apps/core/vite.config.ts", import.meta.url));
const monaco = createRequire(new URL("../apps/add-ons/code-editor/package.json", import.meta.url)).resolve(
  "monaco-editor",
);
const packageOf = (resolved) => join(dirname(resolved), "..");

describe("the licence texts that the build copies out of packages", () => {
  const dompurify = packageOf(createRequire(monaco).resolve("dompurify"));

  for (const [name, root] of [
    ["tailwindcss", packageOf(fromCore.resolve("tailwindcss"))],
    ["DOMPurify", dompurify],
  ]) {
    it(`finds the text of ${name}`, () => {
      const text = join(root, "LICENSE");
      assert.ok(
        existsSync(text),
        `${text} is gone. Find where ${name} keeps its licence now, and point the plugin at it.`,
      );
    });
  }

  it("copies the text of the DOMPurify version that is inside Monaco's code", () => {
    const copy = join(monaco, "../../../esm/vs/base/browser/dompurify/dompurify.js");
    const inside = readFileSync(copy, "utf8")
      .split("\n", 1)[0]
      .match(/@license DOMPurify ([\w.-]+)/)?.[1];
    assert.ok(inside, `${copy} no longer names its version in its first line. Find where Monaco keeps DOMPurify now.`);
    const copied = JSON.parse(readFileSync(join(dompurify, "package.json"), "utf8")).version;
    assert.equal(
      copied,
      inside,
      `Monaco's code has DOMPurify ${inside} inside, and the text that the build copies is of ${copied}. ` +
        `Look which licence ${inside} has, and copy that one.`,
    );
  });
});
