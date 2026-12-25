# Brief 259: The tests of the root scripts run in the gate

**Depends on:** none.

**Builder:** Sonnet: one line in the root package file, and two suites that have to pass.

**Before you start:** run `brief-board guide`.

Filed 2026-12-24 from this repo's open todos, which the owner had read and asked to be built: stored data stays as it
is, and nothing a person sees changes without an approved drawing. The code was read again before filing. Line numbers
are from that day.

## Context

Two test files in the root's scripts folder are run by nothing. A change that breaks our Linux icon themes or the list
of verified Marketplace apps would pass the whole gate. After this the gate runs them.

`scripts/icon-themes.test.mjs` and `scripts/verified-sync.test.mjs` belong to no workspace, and the root's `test`
script is `turbo test test:e2e --concurrency=2` (`package.json:23`), which only knows workspaces. Named by the
builders of briefs 238 and 183, read again for this draft. Whether the two pass today isn't known: they were not run
for it.

## Decisions

All settled. None is open.

- **The root's `test` script runs them first,** with Node's own test runner over `scripts/*.test.mjs`, then turbo as
  today. `npm run check` calls that script, so the gate has them with no new step.
- **They stay where they are.** A workspace for two files would be more to keep than the line.
- **They run every time, without a cache.** They read files all over the repository, and a cache that didn't know of
  one would answer with an old green.

## Files you OWN

- `package.json` (the `test` script only), `scripts/icon-themes.test.mjs`, `scripts/verified-sync.test.mjs`

## Files you must NOT touch

- `turbo.json`, `vendor/`, the workspaces

## What to do

1. Run both files as they are and write the result down.
2. If a test fails, find out whether the test or the script is out of date. Repair an old test. When it is the script
   that is wrong, stop and say so: that is a change of what the image or the store ships.
3. Add them to the `test` script. Look at how long they take.

## Acceptance

- The output of `npm run check` shows both files' tests.
- With one expectation in `scripts/icon-themes.test.mjs` made wrong for a moment, `npm run check` exits with an error
  and names it.
- `npm run check` exits 0.

## Outcome (2026-12-25)

Built as written, 1.778.0. Nothing to deploy.

- **Both files passed as they were,** 10 tests in 0.4 s, before anything was changed. No test and no script needed a
  repair.
- **Where things are.** The root's `test` script runs `node --test "scripts/*.test.mjs"` and then turbo. A script test that
  fails ends the step before turbo starts. A new `scripts/*.test.mjs` is picked up without another change.
- **What the check shows.** `npm run check` prints one line a step, and a failing step's last lines. The names of the tests
  that passed are in its log, `node_modules/.cache/check/last.log`.
- **Tried once with a wrong expectation** (15 links where the theme has 14): `npm run check` ended with exit 1 and named
  "holds 17 drawings, and every alias is a relative link to one of them", with the file and the line.
- `docs/getting-started.md` says that `npm test` runs them too.

The full `npm run check` runs once, after the last of briefs 259, 260, 249, 253, 254, 257 and 258; the last one's outcome
has the result.
