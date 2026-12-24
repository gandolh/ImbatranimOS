# Brief 239: `semver` moves to 6.3.2 and 7.8.6

**Depends on:** none.

**Builder:** Sonnet: one `npm update` and a read of the lockfile.

**Before you start:** run `brief-board guide`.

Filed 2026-12-24, after [brief 238](../done/238-the-docs-build-takes-domutils-through-a-layer-of-our-own.md) took
`domutils` out of the audit and left two names in it.

## Context

`npm audit` names one moderate advisory against `semver`, GHSA-rfgr-cjwv-66j6, for 6.0.0 up to 6.3.1 and 7.0.0 up to
7.8.5. `package-lock.json` holds 6.3.1 once (the copy at the top of `node_modules`), 7.8.5 thirteen times (nested
under `@compodoc/compodoc`, `@docusaurus/core`, `@docusaurus/faster`, `css-loader` and nine more) and 7.8.6 five
times. Every user asks for a range, `^6.3.1` or `^7.x`, that 6.3.2 and 7.8.6 satisfy, so no `overrides` entry is
needed and `package.json` doesn't change.

The other name in the audit is `dompurify` inside `monaco-editor`. It stays: `corpus/wiki/decisions-house-style.md`
records why on 2026-12-14 and 2026-12-23, and this brief doesn't touch it.

## Decisions

- **The lockfile moves, nothing else.** `npm update semver` rewrites the entries inside their ranges. No override, no
  pin: an override would hold a version in place after the ranges move on.
- **If a copy can't move** because its user asks for an exact version below the fix, leave that copy, name the package
  and its range in the outcome note, and don't add an override for it.

## Files you OWN

- `package-lock.json`
- `corpus/`: this brief's move to `done/` with its outcome, the log entry, and the sentence in
  `corpus/wiki/decisions-house-style.md` and `corpus/wiki/status.md` that says what the audit still names.

## Files you must NOT touch

- `package.json`, except the version bump the repo makes on every commit.
- `vendor/domutils-compat/` and the `domutils` entries of the lockfile.

## What to do

1. Save `npm audit --json`, `npm audit --omit=dev --json` and `npm ls semver --all` as the "before".
2. Run `npm update semver`. Read the lockfile's diff: only `semver` entries may change. If another package moved, put
   the lockfile back and stop with what you saw.
3. Run `npm ci`, then the same three commands as the "after".
4. Run the repo's gate in the dev container, in a folder of your own.
5. Correct the two corpus sentences, write the outcome note, bump the version and commit.

## Acceptance

- `npm ls semver --all` exits 0 and shows no 6.x below 6.3.2 and no 7.x below 7.8.6, or the outcome note names each
  copy that stayed and the exact range that holds it.
- `npm audit` and `npm audit --omit=dev` no longer name `semver`; `dompurify` is the only name left.
- The lockfile's diff changes `semver` entries only, and `npm ls domutils` still exits 0 with every user on
  `./vendor/domutils-compat`.
- `npm run check` exits 0 in the dev container. Nothing deploys on its own: the next `imbatranim-os all` carries it.

## Outcome (2026-12-24)

Built as written, in the commit whose subject ends in "(brief 239)", version 1.735.0. `npm update semver` changed 14
entries of the lockfile, all of them `semver`, each in its version, address and checksum only. No override, and no copy
had to stay behind: the one exact range, `dependency-cruiser`'s 7.8.6, was already on the fixed version.

| | Before | After |
|---|---|---|
| `semver` in the lockfile | 6.3.1 once, 7.8.5 thirteen times, 7.8.6 five times | 6.3.2 once, 7.8.6 eighteen times |
| `npm audit`, and with `--omit=dev` | `dompurify`, `monaco-editor`, `semver` | `dompurify`, `monaco-editor` |

`monaco-editor` is in the audit only because it asks for `dompurify`, so the two lines are one finding, the one that
stays. `npm audit` goes on exiting 1 for it.

`npm ls semver --all` and `npm ls domutils --all` exit 0. The second prints the same text as before, with every user on
`./vendor/domutils-compat`.

**Checks.** `npm ci` exits 0 on the host and in the dev container. `npm run docs` exits 0 and
writes 648 files, as under brief 240. `npm run check` exits 0 in the dev container, in
a folder of its own, with 2187 backend tests and 254 end-to-end tests run and no result taken from an earlier run.

**Not run:** an image build, and the deploy.
