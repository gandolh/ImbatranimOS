import reactRefresh from "eslint-plugin-react-refresh";
import tseslint from "typescript-eslint";
import { houseStyle } from "./vendor/house-style/eslint.config.js";

const WEB = ["apps/core/src", "packages/ui/src", "apps/add-ons/*/src"];

export default [
  ...houseStyle({
    root: import.meta.dirname,
    web: WEB,
    server: "apps/backend/src",
    scripts: ["scripts"],
    tests: ["**/*.test.{ts,tsx}", "**/*.spec.{ts,tsx}", "apps/backend/test/**"],
    playwright: ["apps/core/e2e/**", "apps/core/playwright.config.ts"],
    defaultExports: ["apps/core/e2e/global*.ts"],
    assertFunctionNames: ["expect", "expectTypeOf", "near", "**.expect", "checkCommit"],
    console: ["apps/backend/src/db/db.service.ts"],
    tailwind: { css: "apps/core/src/index.css" },
    ignores: [
      "apps/docs/**",
      "apps/backend/src/modules/browser/static/**",
      "apps/wayland-host/**",
      "infrastructure/**",
      "iso/**",
      "marketplace/**",
    ],
  }),

  { name: "imbatranimos/react-refresh", files: WEB.map((dir) => `${dir}/**/*.{ts,tsx}`), ...reactRefresh.configs.vite },

  {
    name: "imbatranimos/core-boundary",
    files: ["apps/core/src/**/*.{ts,tsx}"],
    ignores: ["apps/core/src/manifest.ts"],
    rules: {
      "no-restricted-imports": [
        "error",
        {
          paths: [
            {
              name: "framer-motion",
              importNames: ["motion"],
              message:
                "Use `m`: framer-motion's features load after the first paint (LazyMotion in src/main.tsx), and `motion` would put the whole library back in the eager bundle.",
            },
          ],
          patterns: [
            {
              group: ["@imbatranim/*", "!@imbatranim/ui"],
              message: "Only src/manifest.ts (the composition root) may import add-on packages.",
            },
          ],
        },
      ],
    },
  },
  {
    name: "imbatranimos/kit-boundary",
    files: ["packages/ui/**/*.{ts,tsx}"],
    rules: {
      "no-restricted-imports": [
        "error",
        {
          patterns: [
            {
              group: ["@imbatranim/core", "@imbatranim/core/*"],
              message:
                "The SDK must not depend on the OS. Capabilities reach apps through the injected system handle; the handle implementation lives in core.",
            },
          ],
        },
      ],
    },
  },
  {
    name: "imbatranimos/add-on-boundary",
    files: ["apps/add-ons/*/**/*.{ts,tsx}"],
    rules: {
      "@typescript-eslint/no-restricted-imports": [
        "error",
        {
          paths: [
            {
              name: "@imbatranim/core",
              message:
                "Value imports from the OS are forbidden: capabilities come from the injected `system` handle, the UI kit from @imbatranim/ui. Type-only imports are allowed.",
              allowTypeImports: true,
            },
          ],
        },
      ],
      "no-restricted-imports": [
        "error",
        {
          patterns: [
            { group: ["@imbatranim/core/*"], message: "Import only the public surface: '@imbatranim/core'." },
            {
              group: ["@imbatranim/!(core)", "@imbatranim/!(core)/*"],
              message: "Add-ons must not import other add-ons.",
            },
            {
              group: ["../../core/*", "../../../core/*"],
              message: "No relative escapes into core: use '@imbatranim/core'.",
            },
          ],
        },
      ],
    },
  },

  {
    name: "imbatranimos/backend",
    files: ["apps/backend/**/*.ts"],
    rules: {
      ...tseslint.configs.recommendedTypeChecked.at(-1)?.rules,
      "@typescript-eslint/no-unsafe-argument": "warn",
    },
  },

  {
    name: "imbatranimos/no-unnecessary-type-assertion-off",
    rules: { "@typescript-eslint/no-unnecessary-type-assertion": "off" },
  },
  {
    name: "imbatranimos/process-env-warns",
    files: ["apps/backend/src/**/*.ts"],
    ignores: ["**/*.spec.ts"],
    rules: { "n/no-process-env": "warn" },
  },
  {
    name: "imbatranimos/plain-css-classes",
    files: WEB.map((dir) => `${dir}/**/*.{ts,tsx}`),
    rules: { "better-tailwindcss/no-unknown-classes": ["error", { ignore: ["custom-scrollbar", "md-preview"] }] },
  },
];
