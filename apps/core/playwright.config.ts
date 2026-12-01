import { tmpdir } from "node:os";
import { join } from "node:path";
import { defineConfig } from "@playwright/test";

export const E2E_DIR = join(tmpdir(), "imbatranimos-e2e");
export const STATE_FILE = join(E2E_DIR, "session.json");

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
