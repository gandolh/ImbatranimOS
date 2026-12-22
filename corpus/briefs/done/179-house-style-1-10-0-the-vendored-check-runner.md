# Brief 179: house-style 1.10.0, the vendored check runner

**Depends on:** my-personal-skills task 76 (house-style 1.10.0).

**Builder:** Sonnet: a sync, one script line and one deleted copy.

**Before you start:** run `brief-board guide`.

Filed 2026-12-21 by my-personal-skills' third look at shared code.

## Context

House-style ships the gate scripts every repo copied: `vendor/house-style/bin/check.mjs`, the runner behind
`npm run check`, since 1.4.0, and `vendor/house-style/bin/check-fast.mjs`, the ESLint half of `npm run check:fast`,
from 1.10.0. Repos that synced later versions skipped 1.4.0's switch, so most still call their own copies.

imbatranimOS on 2026-12-21: house-style 1.9.0 in `vendor/house-style/`;
`check` calls its own `scripts/check.mjs`, which is house-style's runner byte for byte, so pointing `check` at the
vendored copy changes nothing it does.

`scripts/check-fast.mjs` stays: it runs a turbo typecheck of the changed packages before ESLint, which the shared script doesn't.

Checks run where this repo's `CLAUDE.md` says they run.

## Decisions

All settled. None is open.

- **Sync** with `npm run house-style:sync -- house-style-v1.10.0`; never edit `vendor/house-style/` by hand.
- **`check`** keeps its own list of steps and calls `node vendor/house-style/bin/check.mjs` with them. `scripts/check.mjs`
  goes.
- **References follow:** every other mention of a deleted script outside `corpus/` (the root `CLAUDE.md`, a README,
  docs, knip's `entry`) names the vendored one. Knip's `entry` drops `scripts/*` only if the folder is now empty, and
  an empty folder goes. Done briefs and `log.md` keep their history.
- **Nothing else changes:** no rule, pin or step list, so the gate's result is today's.

## Files you OWN

- `vendor/house-style/` (generated)
- `package.json` (the script)
- `scripts/check.mjs` (deleted)
- files that name a deleted script, outside `corpus/`
- `corpus/log.md`

## Files you must NOT touch

- Source code, tests, other scripts, other repos

## Steps

1. Sync house-style 1.10.0.
2. Point the script at the vendored copies and delete the repo's own.
3. Update the references.
4. `npm run check`; then change one source file, run `npm run check:fast`, and undo the change.

## Acceptance

- [ ] `npm run check` exits 0 and prints the runner's line per step.
- [ ] `scripts/check.mjs` is gone, and `grep -rnE "scripts/check\.mjs" --exclude-dir=node_modules --exclude-dir=vendor --exclude-dir=corpus .` finds nothing.
- [ ] `vendor/house-style/` is 1.10.0.
- [ ] `bash corpus/lint.sh` passes.

## Owner steps

- None: the gate runs on this machine only; nothing deploys.

## Owner decisions

- 2026-12-21, owner: write all the briefs. A brief per repo replaces the plan to let the next sweep carry the switch.

## Outcome (2026-12-22, done)

house-style 1.10.0 is vendored (`house-style:sync -- --check` exit 0), `npm run check` calls
`vendor/house-style/bin/check.mjs` with the same five steps, and the repo's copy is gone (it was still byte for byte the
same). Built in `c7e679f2` (1.671.0). Step 3 had nothing to do: only the `check` script named the deleted file. The fast
check, and knip's `scripts/*` entry with it, stay. The sync reports TypeScript pins in `apps/backend` and `apps/docs` that
differ from house-style's; unchanged.

**`npm run check` never exited 0 in one run.** It ran three times in the dev container on a loaded laptop (load average up
to 26, then 41 on a later test run). `typecheck`, `lint`, `format:check` and `check:conventions` passed each time; `test`
failed each time, on a different set:

1. `bus.integration.spec.ts`: the listener also received the bus's `NameAcquired`. The spec passed 3 of 3 alone.
2. `marketplace-servers.spec.ts`, "restarts a crashed server": the server exited before it was ready.
3. That spec again, and 5 s timeouts in the Browser proxy and local sign-in e2e specs.

The `test` step alone with `--testTimeout=60000` failed too (load 41). The same tasks one at a time (`--concurrency=1
--continue`) passed 3694 of 3695: backend 1192, its e2e 226, ui 264, core 1007 of 1008, the add-ons 1005. The one failure,
in `WindowsButton.test.tsx`, was a file that passed 3 of 3 twice when run alone. No test or config changed.

A later run the same day, on a quiet machine, exited 0: all five steps, backend 1192 and its e2e 226. The tests that
failed under load are in [a todo](../../todos/tests-that-fail-when-the-machine-is-busy.md).

**Checks run:** the above; `npm run check:fast` with one add-on file changed and then restored (exit 0);
`bash corpus/lint.sh` (exit 0). The container had the four adjustments of brief 171, none in the repo, and one `npm ci`
(its `node_modules` was behind the lockfile).

**Owner step:** none. Rerun `npm run check` when the machine is quiet.
