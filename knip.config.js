import preset from "./vendor/house-style/knip.json" with { type: "json" };

export default {
  ...preset,
  ignore: [
    ...preset.ignore,
    "apps/docs/**",
    // Art tooling for the design folders (brief 131), run by hand and never imported by the OS.
    "design/**",
    "apps/core/src/lib/dayjs.ts",
    "apps/core/src/shared/components/ui/PromptDialog.tsx",
    "apps/core/src/shared/components/window/index.ts",
    "apps/core/src/shared/hooks/useVirtualList.ts",
    "apps/core/src/shared/lib/systemLog.ts",
    "apps/core/src/shared/registry/index.ts",
  ],
  ignoreUnresolved: ["vite/client"],
  ignoreBinaries: ["codegraph"],
  workspaces: {
    ".": {
      entry: ["scripts/*.{js,mjs,ts}", "scripts/bench/*.mjs", "scripts/bench/workloads/*.mjs"],
      // The folder package in vendor/ that the override points every user of domutils at. Nothing imports it by name.
      ignoreDependencies: ["domutils"],
    },
    "apps/core": {
      ignoreDependencies: ["@tanstack/react-virtual", "clsx", "tailwind-merge"],
    },
    "apps/add-ons/*": { vitest: true, ignoreBinaries: ["vitest"] },
    "apps/add-ons/clock": { vitest: true, ignoreDependencies: ["react-dom"] },
    "apps/add-ons/file-manager": { vitest: true, ignoreBinaries: ["vitest"], ignoreDependencies: ["react-dom"] },
    "apps/add-ons/notepad": { vitest: true, ignoreBinaries: ["vitest"], ignoreDependencies: ["highlight.js"] },
    "apps/add-ons/snipping-tool": { vitest: true, ignoreBinaries: ["vitest"], ignoreDependencies: ["react-dom"] },
    "apps/add-ons/image-viewer": { vitest: true, ignoreBinaries: ["vitest"], ignoreDependencies: ["react-dom"] },
    "apps/add-ons/paint": { vitest: true, ignoreDependencies: ["react-dom"] },
    "packages/ui": { ignoreDependencies: ["lucide-react"] },
    "apps/backend": {
      entry: ["src/main.ts", "test/**/*.ts", "src/modules/browser/static/*.js"],
      ignoreDependencies: ["@mercuryworkshop/bare-mux", "multer", "jsdom", "source-map-support", "ts-loader"],
      ignoreBinaries: ["mkfifo", "dbus-daemon"],
    },
  },
};
