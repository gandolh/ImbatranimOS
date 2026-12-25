import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, it } from "node:test";

const PIN = "infrastructure/nix/nixpkgs-pin.env";
const STORE = "apps/core/src/shared/store/appearanceStore.ts";
const read = (file) => readFileSync(new URL(`../${file}`, import.meta.url), "utf8");

describe("the download sizes of the icon sets", () => {
  it("were read at the commit the image installs from", () => {
    const pin = read(PIN).match(/^NIXPKGS_COMMIT=(.*)$/m)?.[1];
    const readAt = read(STORE).match(/The sizes were read at nixpkgs commit ([0-9a-f]{40})\./)?.[1];
    assert.ok(pin, `${PIN} names no NIXPKGS_COMMIT`);
    assert.equal(
      readAt,
      pin,
      `Settings shows how much Fluent and WhiteSur download, and the pin is at another commit than those sizes. ` +
        `Read both download sizes at ${pin} with the command in infrastructure/README.md ("The pin"), ` +
        `change the numbers in ${STORE} if they moved, and write the new commit into the comment above them.`,
    );
  });
});
