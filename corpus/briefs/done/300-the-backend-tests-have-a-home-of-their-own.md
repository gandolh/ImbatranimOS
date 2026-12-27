# Brief 300: The backend's tests have a home folder of their own from the start

**Depends on:** none.

**Builder:** Sonnet: one setup file and two settings.

**Before you start:** run `brief-board guide`.

Filed 2026-12-27 from this repo's open todos, which the owner had read and asked to be built: stored data stays as it
is, and nothing a person sees changes without an approved drawing. The code was read again before filing. Line numbers
are from that day.

## Context

A backend test sets the home folder for itself and puts the old value back at the end. When there was no old value, it
puts back the word "undefined", and the server then takes a folder of that name for the home. On a busy machine a test
that ran out of time wrote its files there, inside the repo, and one of them was in git for six weeks.

About 25 specs do this with `process.env.FILES_ROOT = prevRoot`. The todo has the list. A test that runs out of time
goes on after its `afterEach`, so a late write lands wherever the variable points then. With a time limit of 5 or 15
ms, `apps/backend/src/modules/archive/archive.compressed-file.spec.ts` made the folder again (seen by the writer of
the todo).

To delete the variable instead isn't better. Without it the server takes the home of whoever runs the tests:
`apps/backend/src/modules/files/files.service.ts:237`, `apps/backend/src/modules/app-data/app-data.paths.ts:59`,
`apps/backend/src/modules/logs/log.service.ts:87` and `apps/backend/src/modules/linux-apps/linux-apps.service.ts:148`.

## Decisions

All settled. None is open.

- **One setting for all of Jest.** A global setup makes a temporary folder and sets `FILES_ROOT` to it before any test
  file is loaded, and a global teardown removes it. Then the value to put back is never missing, and a late write
  lands in a folder that goes.
- **Both Jest settings get it:** the one in `apps/backend/package.json` and `apps/backend/test/jest-e2e.json`.
- **It is set even when the shell has a value.** A test never runs in somebody's real home.
- **No spec changes.** Each keeps its own folder and puts back what it found, which is right once there is always
  something to find. A shared helper for the 25 specs would touch all of them and change nothing more.
- **The setup file is TypeScript, in `apps/backend/test/fixtures/`,** beside the other helpers.
- **Stored data isn't touched.** This is about tests alone.

## Files you OWN

- `apps/backend/package.json` (the `jest` part), `apps/backend/test/jest-e2e.json`
- one or two new files in `apps/backend/test/fixtures/`

## Files you must NOT touch

- Every `*.spec.ts` and `*.e2e-spec.ts`, everything under `apps/backend/src/`

## What to do

1. Show the fault: with `FILES_ROOT` unset, run `archive.compressed-file.spec.ts` with `--testTimeout=5`. The tests
   fail, and a folder named "undefined" is in `apps/backend`. Remove it: it is yours.
2. Add the setup and the teardown.
3. Run it the same way again.
4. Search the specs for one that expects the variable to be unset or the real home. A read of them on 2026-12-27 found
   none. If there is one, stop and name it.

## Acceptance

- Step 1 makes the folder before the change and doesn't after it, with `FILES_ROOT` unset and also with it set to an
  invented folder. That invented folder stays empty.
- `git status` is clean after a full run of both test commands, and the temp folder has no folder of the setup left.
- The same tests run and pass as before, by the counts that Jest prints.
- `npm run check` exits 0, `knip` included.

## Outcome (2026-12-27)

Built as decided, with one difference. Tests alone, so nothing to deploy.

- **One new file,** `apps/backend/test/fixtures/files-root.setup.ts`, named as `globalSetup` in both Jest settings. It makes a folder `imb-tests-home-…`
  in the temp folder and points `FILES_ROOT` at it, also when the shell has a value.
- **No global teardown, against the decision.** One was built first and left the folder in 4 of 12 runs with a short time limit: a test that ran out
  of time goes on after the teardown too, and makes the folder again. The setup file now removes it when Jest's process ends: none left in 12 runs.
- **It ends in `export =`,** because the lint refuses a default export and Jest takes this form as well.
- **No spec expects the variable unset or the real home** (`grep` over all that name it).

| Acceptance | Evidence |
|---|---|
| `archive.compressed-file.spec.ts` with `--testTimeout=5` makes no folder "undefined" | Before: `apps/backend/undefined/docs`. After: none, with `FILES_ROOT` unset and set, also with limits of 3 to 15 ms, ten runs |
| An invented `FILES_ROOT` stays empty | Before: `docs` was in it. After: empty, in all of those runs |
| `git status` is clean after both suites, and no folder of the setup is left | Clean, and only the caches of Jest and Node are in the temp folder |
| The same tests run and pass | 2869 tests (2866 passed, 3 skipped) and 283 passed, as many as before |
| `npm run check` exits 0, `knip` included | `knip` exits 0. The whole check wasn't run here: once for the whole batch, on the merged main |

A test that runs out of time still leaves its own folders in the temp folder (`imb-lone-…`), for the same reason: it writes after its `afterEach`. A
run that passes leaves none.
