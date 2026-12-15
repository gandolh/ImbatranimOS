# Brief 175: The docs site drops TypeDoc

**Depends on:** nothing.

**Builder:** Sonnet: a dependency out, a re-resolve of minimatch, and the docs pages that named the core reference.

**Before you start:** run `brief-board guide`.

Filed 2026-12-15 from the todo [typedoc-keeps-minimatch-10](../../todos/typedoc-keeps-minimatch-10.md).

## Context

`npm audit` lists four findings. Two of them, `minimatch` 10.2.6 and `typedoc` 0.28.20 (GHSA-g3hv-75wg-m249,
GHSA-c859-jr93-m5j4, moderate), are accepted in [decisions-house-style.md](../../wiki/decisions-house-style.md). No
minimatch 10.x carries the fixes, and typedoc 0.28.20, the newest (2026-07-05), breaks on minimatch 11.

On 2026-12-15, typedoc 0.28.20 on minimatch 11.0.13 was run against this repo's `apps/docs/typedoc.json` (output to
a scratch folder): it failed in `expandGlobs` with `mini.matchOne is not a function`. typedoc's own glob calls
`matchOne` whenever it walks into a subfolder, so an override can't work here. No more widely used generator
replaces it (Microsoft's API Extractor is heavier and made for libraries). Asked the same day, the owner chose to
drop typedoc (rejected: waiting for a typedoc release, keeping it here for add-on authors).

What goes is the generated core reference at `/reference/core/`, TypeDoc over the `@imbatranim/core` barrel. The
backend reference (Compodoc, `/reference/backend/`), the pages rendered from the corpus and the diagrams stay.

`eslint-plugin-import-x` 4.18.1 shares the top-level minimatch 10.2.6 with typedoc today, though it accepts
`^9.0.3 || ^10.1.2 || ^11.0.1`. Once typedoc is gone, minimatch has to be re-resolved to 11 for the finding to go.

| Where | Today | To |
|---|---|---|
| `apps/docs/package.json` | `typedoc` ^0.28.20; `"ref:core": "typedoc"`; `ref` runs `ref:core` then `ref:backend` | typedoc and `ref:core` go; `ref` runs `ref:backend` alone |
| `apps/docs/typedoc.json` | the settings | deleted |
| `apps/docs/sidebars.ts:66` | the "Core surface (TypeDoc) ↗" link | the link goes; the Compodoc link stays |
| `apps/docs/docs/reference.mdx` | a Core — TypeDoc card, the description naming TypeDoc, the "Kept honest" note's TypeDoc sentence | the card, the mention and the sentence go; Compodoc's stay |
| `apps/docs/docs/patterns.mdx:57-58` | "The interface shows up in the Core reference the moment it lands" | the sentence goes |
| `apps/docs/docs/patterns.mdx:244`, `apps/docs/docs/stack.mdx:149-151`, `apps/docs/src/pages/index.mdx:86-87` | the API reference "TypeDoc for core, Compodoc for the backend" | the backend reference, Compodoc, alone |
| `apps/docs/README.md:17-19, 35, 55-57` | the TypeDoc bullets and command note | Compodoc alone |
| `corpus/wiki/decisions-house-style.md:2, 50-56` | the accepted minimatch and typedoc findings, and "four" in the summary | one dated line saying typedoc was dropped on the owner's call; the summary says two findings (DOMPurify inside Monaco) |

## Decisions

All settled. None is open.

- **typedoc goes, with everything that exists only for it.** Nothing replaces the core reference.
- **`static/reference/` stays** in `.gitignore`, `.prettierignore` and `apps/docs/tsconfig.json`: Compodoc writes
  there.
- **minimatch moves to 11 for `eslint-plugin-import-x`**: after `npm uninstall typedoc --workspace apps/docs`, run
  `npm update minimatch` (or `npm dedupe`). If the lockfile still keeps 10.2.6 at the top, add the root override
  `"eslint-plugin-import-x": { "minimatch": "^11.0.12" }`, which its own range allows. Then run the lint once, since
  it is the one thing that loads that copy.
- **vps-deploy's stack description** ("Docker container + TypeDoc/Compodoc docs", `stacks/imbatranim-os.ts:18`) is
  another repo's line: name it in the outcome, don't edit it.
- **History stays.** Done briefs, past log entries and dated wiki history keep naming TypeDoc.

## What to do

1. The table's edits, and `npm uninstall typedoc --workspace apps/docs`.
2. Re-resolve minimatch as the decision says. `npm ls minimatch` shows no 10.x, and `npm audit` lists only
   `dompurify` and `monaco-editor`.
3. `git grep -n -i "typedoc\|reference/core" -- ':!corpus/briefs/done' ':!corpus/log.md' ':!package-lock.json' ':!vendor'`
   finds nothing that describes today.
4. `npm run docs --workspace apps/docs` builds, `apps/docs/dist/reference/backend/` exists and
   `apps/docs/dist/reference/core/` doesn't.
5. `npm run check`.
6. `npm run version:bump -- --stage` before each commit.

## Files you OWN

- The files and lines in the table, the root `package.json` (an override only if step 2 needs it),
  `package-lock.json`
- `corpus/wiki/status.md` (its dependency line), `corpus/log.md` (the todo is already marked promoted)

## Files you must NOT touch

- `apps/core`, the backend, the add-ons, every other dependency, `vendor/`
- Compodoc's scripts and settings
- Done briefs and past log entries

## Acceptance

- `npm audit` lists only `dompurify` and `monaco-editor`, and `npm ls minimatch` lists no 10.x.
- Step 3's grep finds nothing current; step 4's build has the backend reference and no core reference.
- `npm run check` exits 0 with the same test count as before.
- The outcome names the owner step: `node cli.ts imbatranim-os server` (the image carries the docs), and vps-deploy's
  stack description line.
- `bash corpus/lint.sh` is clean.

## Outcome (2026-12-15)

Built in ca76e446 (1.640.0). Ready for deploy.

- **typedoc out:** `npm uninstall typedoc --workspace apps/docs` (typedoc and its shiki, markdown-it and linkify
  dependencies leave the lockfile; nothing else vanished), `ref:core` and `typedoc.json` deleted, `ref` runs
  `ref:backend` alone, the sidebar link, the reference page's card, description and "Kept honest" sentence, the
  patterns and stack pages, the landing card and the docs README name Compodoc alone. `turbo.json` listed
  `typedoc.json` as a docs-task input; that entry went too.
- **minimatch:** after the uninstall, `npm update minimatch` moved `eslint-plugin-import-x` to 11.0.13 by itself, so
  no override was needed and the root `package.json` has none. `npm ls minimatch` shows 3.1.5 (jest's side) and
  11.0.13, no 10.x. `npm audit`: 2 (dompurify, monaco-editor). The lint, the one thing that loads that copy, ran on the
  host against the new tree: exit 0.
- **The docs build** (`npm run docs --workspace apps/docs`, on the host): exit 0; `dist/reference/backend/` exists and
  `dist/reference/core/` doesn't. A first build still had a core reference: it came from ignored leftovers
  (`static/reference/core/`, `dist/`) of earlier builds, not from the code. They were deleted and the build rerun.
- **The grep** (step 3) finds only history: this brief and its todo, `index.md`'s summary line of the house-style page
  (generated), and the decision page's dated entry.
- **Corpus:** `decisions-house-style.md` says typedoc was dropped on 2026-12-15 and the summary says two findings;
  `status.md`'s dependency line says 75 to 4, then 2.
- **vps-deploy's stack description** ("Docker container + TypeDoc/Compodoc docs", `stacks/imbatranim-os.ts:18`) is
  another repo's line and is the controller's to edit.

**The shared gate** (one run for 172, 174 and 175, after this brief's commit, in the kept dev container with the
Brief 171 adjustments): `npm run check` exit 0: typecheck, lint, format:check, check:conventions and test. Tests,
before to after: backend 1178 to 1181 in 84 suites (Brief 172's three); backend e2e 226 in 20; core 975 in 92 files;
ui 161 in 24; notepad 156 in 10; repl-interpreter 148 in 12; file-manager 137 in 15; calculator 106 in 5;
image-viewer 92 in 9; calendar 87 in 5; clock 67 in 6; media-player 67 in 5; code-editor 33 in 4; snipping-tool 28 in
4; paint 24 in 3; sticky-notes 21 in 2; system-monitor 17 in 1; logs 14 in 2; browser 8 in 2. Web 2141 in 201, 3548
in all, against 3545. The container's own lint ran on its older node_modules (minimatch 10), hence the host lint run.

- **Owner step:** from the vps-deploy checkout, `node cli.ts imbatranim-os server` (the image carries the docs), once
  for 172, 174 and 175 together (and 173 when it lands), after the image build.

