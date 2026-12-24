# Brief 186: The backend has no import cycles

**Depends on:** none.

**Builder:** Sonnet: one type moves.

**Before you start:** run `brief-board guide`.

Filed 2026-12-22 by an improvements sweep over the estate's repos. The code was read again before filing. Line numbers
are from that day.

## Context

The import check warns about cycles in the whole repo, so a new one goes unseen. The backend has a single knot and can
be made strict.

On 2026-12-22 the cycles were two knots: 34 files in `apps/core` and 6 in the backend. The backend's are
`url-app-record.ts`, `marketplace.service.ts` and `recorded-build.ts` in `apps/backend/src/modules/marketplace/`,
`installed-apps.ts` and `install-group.ts` in `app-identity/`, and `app-data.service.ts` in `app-data/`. Two type
imports close it: `recorded-build.ts:5` and `url-app-record.ts:5` take `InstalledRow` from `marketplace.service.ts`.

## Decisions

All settled. None is open.

- **`InstalledRow` moves to `apps/backend/src/modules/marketplace/installed-row.ts`.** That cuts both.
- **`.dependency-cruiser.cjs` keeps the warning for `apps/core` only.** Everywhere else `no-circular` is an error.
- **Core's knot isn't touched.** `corpus/wiki/decisions-house-style.md` gets today's numbers.

## Files you OWN

- The three marketplace files, the new file, `.dependency-cruiser.cjs`, `corpus/wiki/decisions-house-style.md`, the
  specs' imports

## Files you must NOT touch

- `apps/core/`

## What to do

1. Move the type and run the check.
2. Split the rule, add a cycle in the backend on purpose, see the error, and take it out again.

## Acceptance

- No cycle is reported outside `apps/core`, and `npm run check` exits 0. Nothing to deploy.

---

## Outcome (2026-12-24)

Built in one commit, "The backend has no import cycles (brief 186)", 1.725.0. Nothing to deploy.

`InstalledRow` is in `apps/backend/src/modules/marketplace/installed-row.ts`, a file that imports nothing.
`.dependency-cruiser.cjs` holds two rules: `no-circular` is an error outside `apps/core`, and `no-circular-in-core` is a
warning inside it.

**The numbers, counted with the check (2026-12-24).** Before: two knots and 58 findings. `apps/core` had 34 files and 51
findings, the backend 7 files and 7 findings. The seventh file is `installed-build.ts`: it came with brief 194, after this
brief was filed, and took the type from `marketplace.service.ts` as the other two did. After: one knot, the 34 files of
`apps/core`, with 51 warnings and no error.

**The proof.** With `import type { MarketplaceService } from "./marketplace.service"` added to `installed-row.ts` in a
scratch copy, the check ended with exit 8 and 8 errors, this one among them:

```
error no-circular: apps/backend/src/modules/marketplace/installed-row.ts →
    apps/backend/src/modules/marketplace/marketplace.service.ts →
    apps/backend/src/modules/marketplace/installed-row.ts
```

Taken out again: exit 0, 51 warnings.

**Deviation.** Two files outside the brief's list changed by one import line each, since the type's old home no longer
exports it: `installed-build.ts`, whose import closed a cycle of its own, and `marketplace-url.service.ts`.

**Checks.** The first `npm run check` ended with exit 1 at a load of 35: one test of `local-identity.e2e-spec.ts`,
"slows down guesses at the current password too…", ran over Jest's 5 s. It makes nine real password checks, brief 187
does not name it, and no file it runs changed here. It passed alone and in the backend's `test:e2e` run right after
(exit 0, 254 tests), and it is now in the
[todo](../../todos/tests-that-fail-when-the-machine-is-busy.md). The second `npm run check` ended with exit 0;
`bash corpus/lint.sh` OK.

