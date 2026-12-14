---
summary: The house style, formatted and checked (2026-11-11) — Prettier at 120 on the vendored house-style copy, one root ESLint config with the NestJS backend as a carve-out, one web tsconfig base, the check and check:fast gate, and what was rejected or left as a dated warning; plus the four `npm audit` findings left open on 2026-12-14 (DOMPurify inside Monaco, typedoc's minimatch 10).
updated: 2026-12-14
---

# Decisions: the house style (2026-11-11)

Split out of [decisions.md](decisions.md), which has a 200-line cap. Same rule: changing an entry needs an explicit
revisit and a `log.md` entry.

## 2026-11-11 — The house style, formatted and checked

- **One format, one gate, for the web workspaces and the backend.** Prettier at width 120, double quotes,
  semicolons and trailing commas, from the estate's vendored `house-style` copy (`vendor/house-style/`, version
  1.1.0, refreshed by `npm run house-style:sync`). `prettier-plugin-tailwindcss` stays, so Prettier sorts class
  names; `eslint-plugin-better-tailwindcss` checks only that classes exist and are not deprecated. Markdown stays out
  of Prettier. The reformat is one commit (`645d06d`, listed in `.git-blame-ignore-revs`); it rewrote 866 files, the
  web workspaces' single quotes and no semicolons, and the backend's quotes and wrapping.
- **One ESLint config at the root** (`eslint.config.mjs`) calls the vendored `houseStyle()`, with the three import
  boundary blocks (core, the kit, the add-ons) kept as they were. The six typed rules, no `any`, no `!` in source,
  no enum, no default export outside configs and no `// TODO:` are errors. `check` is typecheck, lint, format
  check, conventions (knip, dependency-cruiser, `check-base-ui` warn-only) and tests; `check:fast` is the typecheck of
  the changed workspaces plus ESLint on the changed files.
- **The NestJS backend is a carve-out.** It takes the formatter and the typed lint it already ran
  (`recommendedTypeChecked`, `no-floating-promises` raised to an error), `no-explicit-any`, `no-non-null-assertion`
  and the console rule. It keeps parameter properties, decorators and `emitDecoratorMetadata`, so `erasableSyntaxOnly`
  and `strict` are not turned on (55 errors, 50 of them property initialisers), `eslint-plugin-prettier` is gone, and
  it stays on its own TypeScript 5.9. The root's TypeScript 6 runs the lint and `ts-jest`, so the backend's tsconfig
  names its `@types` packages. check-structure is not wired: the server is NestJS, not Fastify.
- **One tsconfig base for the web**: `packages/tsconfig.base.json`, with `noImplicitOverride` on.
  `noUncheckedIndexedAccess` stays off (664 errors summed, 372 in core), and so does
  `@typescript-eslint/no-unnecessary-type-assertion`, whose autofix would strip every `!` on an indexed read. Both
  come back together.
- **Rejected:** a git dependency for the config (the image's `npm ci` has no git); a second `.prettierrc` per
  workspace (four unrelated styles); a blanket `no-console` warning (the 20 browser diagnostics carry a dated
  disable instead, until the desktop has a client logger); deleting knip's 6 dead core files and 160 unused exports
  in the same change (accepted in `knip.config.js` with a note).
- **Temporary warnings, each dated in its config:** `n/no-process-env` in the backend source (46 reads in 18 files),
  dependency-cruiser's `no-circular` (57 cycles in core and the backend).

## 2026-12-14 — Four `npm audit` findings stay open

Brief 169 took the root `npm audit` from 75 findings to 4. The four have no fix that is worth taking today:

- **`dompurify` 3.4.15 inside `monaco-editor` 0.57.0** (one high, one low). The newest Monaco, 0.58.0, carries
  3.4.17, which is still inside the advisories' range, so moving it would change nothing. The faults need
  DOMPurify's `SAFE_FOR_TEMPLATES` or `IN_PLACE`, which Monaco doesn't turn on. Rejected: overriding Monaco's
  DOMPurify to 3.5 (Monaco pins 3.4.x exactly, and a copy past its pin is one the editor was never tested with);
  `npm audit fix --force` (it offers Monaco 0.58.0, which fixes nothing).
- **`minimatch` 10.2.6 and `typedoc` 0.28.20** (two moderate). typedoc, the newest, calls minimatch's `matchOne`,
  which minimatch 11 made private, so the `typedoc > minimatch ^11` override would break the API reference build
  (`mini.matchOne is not a function`, as Atrium found). typedoc
  reads only this repo's entry points at docs-build time, and `eslint-plugin-import-x`, which shares that copy, only
  the lint's own patterns: neither ever sees a pattern from outside. Rejected: `npm audit fix --force` (it offers
  typedoc 0.23.25, a downgrade). The way out is in
  [the typedoc todo](../todos/typedoc-keeps-minimatch-10.md).
