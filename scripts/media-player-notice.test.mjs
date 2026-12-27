import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, it } from "node:test";

const NOTICE = "apps/core/public/licenses/NOTICE.txt";
const DECODER = "@mediabunny/ac3";
const read = (file) => readFileSync(new URL(`../${file}`, import.meta.url), "utf8");

describe("the licence notice of the Media Player's packages", () => {
  for (const name of ["mediabunny", DECODER]) {
    it(`names the installed version of ${name}`, () => {
      const installed = JSON.parse(read(`node_modules/${name}/package.json`)).version;
      const named = read(NOTICE).match(new RegExp(`^${name} ([\\w.-]+)`, "m"))?.[1];
      assert.equal(
        named,
        installed,
        `${NOTICE} names ${name} ${named ?? "(no version)"}, and ${installed} is installed. Write ${installed} into it, and check that ` +
          `what it says about the licence and the source of ${name} still holds in node_modules/${name}.`,
      );
    });
  }

  it("names the commit of FFmpeg that the decoder was built from", () => {
    const readme = `node_modules/${DECODER}/README.md`;
    const built = read(readme).match(/github\.com\/FFmpeg\/FFmpeg\/commit\/([0-9a-f]{40})/)?.[1];
    assert.ok(built, `${readme} no longer links the commit of FFmpeg. Find where it says it now, and read it there.`);
    const named = read(NOTICE).match(/FFmpeg at commit ([0-9a-f]{40})/)?.[1];
    assert.equal(
      named,
      built,
      `${NOTICE} names FFmpeg at commit ${named ?? "(none)"}, and ${readme} says that the decoder was built from ${built}. ` +
        `Write that commit into the notice, and check that the patch and the licence it names are still right.`,
    );
  });
});
