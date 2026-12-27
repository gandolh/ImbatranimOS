---
summary: The house style, formatted and checked (2026-11-11) — Prettier at 120 on the vendored house-style copy, one root ESLint config with the NestJS backend as a carve-out, one web tsconfig base, the check and check:fast gate, and what was rejected or left as a dated warning; plus what `npm audit` was left to say, and why DOMPurify under Monaco is the one name it still gives (since 2026-12-24) and is left there; and the folder package that every user of `domutils` gets since 2026-12-24, with the two steps that put it in and the day it goes.
updated: 2026-12-24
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
  check, conventions (knip, dependency-cruiser, `check-base-ui` warn-only, `check-models`) and tests; `check:fast` is
  the typecheck of the changed workspaces plus ESLint on the changed files. `check-models` fails when code changes under
  one of the checked models in `.claude/skills/verify-*`. It doesn't run them, because that needs Java.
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
  dependency-cruiser's `no-circular` (57 cycles in core and the backend). Since 2026-12-24
  ([brief 186](../briefs/done/186-the-backend-has-no-import-cycles.md)) the warning is `no-circular-in-core` and covers
  `apps/core` alone: one knot of 34 files, 51 findings. The backend's knot of 7 files is cut, and a cycle anywhere else
  is an error.

## 2026-12-14 — `npm audit` findings stay open

Brief 169 took the root `npm audit` from 75 findings to 4. The four have no fix that is worth taking today:

- **`dompurify` 3.4.15 inside `monaco-editor` 0.57.0** (one high, one low). The newest Monaco, 0.58.0, carries
  3.4.17, which is still inside the advisories' range, so moving it would change nothing. The faults need
  DOMPurify's `SAFE_FOR_TEMPLATES` or `IN_PLACE`, which Monaco doesn't turn on. Rejected: overriding Monaco's
  DOMPurify to 3.5 (Monaco pins 3.4.x exactly, and a copy past its pin is one the editor was never tested with);
  `npm audit fix --force` (it offers Monaco 0.58.0, which fixes nothing).
- **`minimatch` 10.2.6 and `typedoc` 0.28.20** (two moderate): gone on 2026-12-15. typedoc, the newest, calls
  minimatch's `matchOne`, which minimatch 11 made private, so no override could work. On the owner's call typedoc was
  dropped from the docs site (the generated core reference with it), and minimatch re-resolved to 11 for
  `eslint-plugin-import-x`.

## 2026-12-23 — An override for Monaco's DOMPurify was tried and taken out

[Brief 237](../briefs/done/237-the-app-groups-move-to-the-apps-newest-commit-and-three-advisories-close.md) asked for the
override that the first point above rejects: `overrides` gave `monaco-editor` a `dompurify` of `^3.5.0`, and `npm audit`
stopped naming it. The brief was written without this page. The override was taken out the same day, and the decision
of 2026-12-14 stands.

**The override changed the npm package only, and Monaco doesn't load that one.** `monaco-editor` 0.57.0 carries a copy of
its own, `esm/vs/base/browser/dompurify/dompurify.js`, and `domSanitize.js` beside it imports that file. With the
override in place the page still loaded DOMPurify 3.4.15, seen in the running Code Editor.

**So it repaired nothing and hid the one sign there is.** The version Monaco names in its `package.json` is the version
of the copy it carries, which makes the audit's line a true report of what runs. With the override the audit would have
stayed quiet about a later advisory that the carried copy has.

The seven advisories against 3.4.15 can't be reached there. Each needs `IN_PLACE`, `SAFE_FOR_TEMPLATES` or
`PARSER_MEDIA_TYPE`, and Monaco's `domSanitize.js` sets none of them. `npm audit` goes on naming `dompurify`, and
since 2026-12-24, when `semver` moved to 6.3.2 and 7.8.6, nothing else: its second line, `monaco-editor`, is the package
that asks for it. When it names an advisory that isn't one of the seven, read what that one needs and look for it in
`domSanitize.js`. On a Monaco update, read the version in the carried file.

The estate's dependency audit reads the line under this paragraph and lists the seven as accepted for this exact
version. A new `dompurify` version under Monaco is a finding again, and so is an eighth advisory once its reason is
read: the line's date is the day the seven were read.

<!-- audit-accepted: dompurify@3.4.15 2026-12-24 -->

## 2026-12-24 — `domutils` comes through a folder package of our own

`npm audit` named six advisories against every `domutils` up to 4.0.2, two of them high. All six are about deeply nested
or wide documents, and 4.1.0 fixes them. The lockfile held 3.2.2 and 2.8.0, and no release of `cheerio`,
`cheerio-select`, `css-select`, `htmlparser2` or `renderkid` asks for 4.1. The owner's rule of that day: a package that
gives trouble is replaced, or we write a small one of our own, before its advisory is accepted.

**The call.** Every user of `domutils` gets `vendor/domutils-compat/`, a folder package of 29 lines
([brief 238](../briefs/done/238-the-docs-build-takes-domutils-through-a-layer-of-our-own.md)). It exports everything
`domutils` 4.1.2 exports and adds back the seven names that the 4 line dropped and the older callers still use. It walks
no tree itself. The real package is in the lockfile as `domutils-upstream`, so `npm audit` goes on checking its true
name and version. The four files are a copy from the skill library's `corpus-docs-site` skill, which holds the source
and its 13 tests. Don't edit them here.

**Two steps, in this order, and npm writes the lockfile.**

1. **The plain override.** `"domutils": "^4.1.2"` under `overrides`, `npm install`, then `npm update domutils`. The
   lockfile now holds one `node_modules/domutils` at 4.1.2 and no nested copy. Here `npm install` alone left 3.2.2 and
   2.8.0 where they were, and the update moved both.
2. **The folder package.** `"domutils": "file:./vendor/domutils-compat"` under `dependencies`, the override becomes
   `"domutils": "$domutils"`, then `npm install` twice.

Both at once, on a lockfile that still holds a nested copy, writes links to folders that don't exist, and `npm audit`
then shows a clean result over a broken lockfile. So the proof is `npm ls domutils` with exit 0 and every user on
`./vendor/domutils-compat`. A clean audit alone proves nothing.

**Who uses it.** The docs build does, through Docusaurus (`renderkid`, the blog plugin's `cheerio`) and through
compodoc's `cheerio`. The backend's `@mercuryworkshop/scramjet` lists it too, so the image's `proddeps` stage installs
the link. `infrastructure/Dockerfile` copies the folder into the `manifests` stage, which feeds both `npm ci` stages, and
into `prod`. Without the folder `npm ci` exits 0 and leaves a link that leads nowhere. knip has `domutils` in the root's
`ignoreDependencies`, because nothing imports it by name.

**The audit's silence doesn't cover Scramjet's own files.** The backend loads none of Scramjet's dependencies. It serves
that package's prebuilt files to the browser, and their source maps name one file of `domutils` 3.2.2 that was built in,
`lib/esm/helpers.js`. No override reaches a built-in copy, the same as with Monaco's DOMPurify above. Before this day
the audit's `domutils` line stood for that copy as well. Now only a Scramjet release changes it, so read the source map
again on a Scramjet update.

**Rejected.** A plain override to `^4.1.2`: the audit is clean and the docs build fails with
`adapter.isTag is not a function`. An override straight to the folder: npm resolves the path against each dependant and
writes links to folders that aren't there. An own `domutils`: about 21 functions that upstream writes in 1,374 lines.
Accepting the six advisories.

**The day it goes.** When `cheerio`, `cheerio-select`, `css-select`, `htmlparser2` and `renderkid` ask for `domutils`
4.1 or newer themselves. Then the dependency, the override, the folder, the two `COPY` lines and the knip entry go
together, followed by `npm install` and the checks in the brief's outcome. A `domutils` 5 needs the seven names checked
again.
