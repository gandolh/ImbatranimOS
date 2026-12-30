import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { defineConfig } from "@playwright/test";

// A folder for each run, which only its user can read: the session is in it. The config is read again in each worker, so
// the first reading hands the path on in the environment. A folder set by hand is used as it is.
if (!process.env.OS_E2E_DIR) {
  process.env.OS_E2E_DIR = mkdtempSync(join(tmpdir(), "imbatranimos-e2e-"));
  process.env.OS_E2E_DIR_MADE = "1";
}

export const E2E_DIR = process.env.OS_E2E_DIR;
export const STATE_FILE = join(E2E_DIR, "session.json");
export const LOOK_FILE = join(E2E_DIR, "appearance.json");

const phone = { isMobile: true, hasTouch: true, deviceScaleFactor: 2 };

export default defineConfig({
  testDir: "./e2e",
  outputDir: join(E2E_DIR, "results"),
  globalSetup: "./e2e/globalSetup.ts",
  globalTeardown: "./e2e/globalTeardown.ts",
  workers: 2,
  fullyParallel: false,
  retries: 0,
  reporter: "list",
  use: {
    baseURL: process.env.OS_E2E_URL ?? "http://localhost:5173",
    storageState: STATE_FILE,
    trace: "off",
    screenshot: "off",
    video: "off",
  },
  projects: [
    { name: "desktop-1280", use: { viewport: { width: 1280, height: 800 } } },
    { name: "laptop-1366", use: { viewport: { width: 1366, height: 768 } } },
    { name: "phone-390", use: { viewport: { width: 390, height: 844 }, ...phone } },
    { name: "phone-360", use: { viewport: { width: 360, height: 800 }, ...phone } },
  ],
});
