import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, it } from "node:test";

// The desktop is built from the source of the add-ons and of packages/, and turbo counts only the packages of apps/core
// itself. A new version of a package that only an add-on uses is seen through that add-on's package.json or not at all.
const CONFIG = "apps/core/turbo.json";
const { tasks } = JSON.parse(readFileSync(new URL(`../${CONFIG}`, import.meta.url), "utf8"));

describe("the inputs of the desktop's turbo tasks", () => {
  for (const task of ["build", "typecheck", "test"]) {
    it(`${task} counts the package.json beside every source it takes in`, () => {
      const inputs = tasks[task].inputs;
      const sources = inputs.filter((input) => input.endsWith("/src/**"));
      assert.ok(sources.length > 0, `${CONFIG} no longer names a src/ folder as an input of ${task}`);
      const manifests = sources.map((input) => input.replace(/src\/\*\*$/, "package.json"));
      assert.deepEqual(
        manifests.filter((manifest) => !inputs.includes(manifest)),
        [],
        `add these to the inputs of ${task} in ${CONFIG}, or turbo may hand out a build with an old package in it`,
      );
    });
  }
});
