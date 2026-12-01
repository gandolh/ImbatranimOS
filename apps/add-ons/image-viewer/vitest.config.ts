import { defineConfig } from "vitest/config";

export default defineConfig({
  test: { environment: "node", env: { TZ: "Europe/Bucharest" }, include: ["src/**/*.test.ts", "src/**/*.test.tsx"] },
});
