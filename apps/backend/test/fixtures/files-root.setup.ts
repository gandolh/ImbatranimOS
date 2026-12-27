import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const root = mkdtempSync(join(tmpdir(), "imb-tests-home-"));

// Not in a global teardown: a test that ran out of time can go on after that one, and would make the folder again.
process.once("exit", () => rmSync(root, { recursive: true, force: true }));

/**
 * Jest's global setup: every spec starts with `FILES_ROOT` on a temporary folder, whatever the shell has. A test that
 * runs out of time can still write after its `afterEach` put the old value back, and then writes here, never into the
 * repo or somebody's home.
 */
export = function startOnTemporaryHome(): void {
  process.env.FILES_ROOT = root;
};
