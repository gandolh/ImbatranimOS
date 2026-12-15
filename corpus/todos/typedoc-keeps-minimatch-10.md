---
title: typedoc keeps minimatch 10
created: 2026-12-14
status: promoted
tags: [dependencies, docs]
---

# typedoc keeps minimatch 10

Promoted 2026-12-15 to [brief 175](../briefs/done/175-the-docs-site-drops-typedoc.md): the owner chose to drop typedoc.

Brief 169 meant to lift `typedoc`'s `minimatch` to ^11.0.12 with an override, for GHSA-g3hv-75wg-m249 and
GHSA-c859-jr93-m5j4. typedoc 0.28.20, the newest, calls `minimatch`'s `matchOne` (in its `dist/node-utils.js`), which
minimatch 11 made private, so the API reference build would fail with
`TypeError: mini.matchOne is not a function`. The override was left out: typedoc and `eslint-plugin-import-x` share
minimatch 10.2.6 at the top of `node_modules`, and `npm audit` reports two moderate findings, `minimatch` and
`typedoc`. They are accepted, with the reason, in
[decisions-house-style.md](../wiki/decisions-house-style.md): typedoc reads only this repo's own entry points at
docs-build time, and the lint reads only this repo's own patterns.

Close this when a typedoc release accepts minimatch 11: update typedoc in `apps/docs`, add the override
`"typedoc": { "minimatch": "^11.0.12" }` if `eslint-plugin-import-x` still holds 10, check that `npm audit` lists only
`dompurify` and `monaco-editor`, and run the docs build.
