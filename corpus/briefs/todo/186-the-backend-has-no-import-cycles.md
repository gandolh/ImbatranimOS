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
