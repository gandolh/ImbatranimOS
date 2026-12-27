# Brief 299: The backend's tests take their temporary folders away

**Depends on:** none.

**Builder:** Sonnet: four places in three spec files.

**Before you start:** run `brief-board guide`.

Filed 2026-12-27 from this repo's open todos, which the owner had read and asked to be built: stored data stays as it
is, and nothing a person sees changes without an approved drawing. The code was read again before filing. Line numbers
are from that day.

## Context

Four places in the backend's tests make a folder in the temp folder and never remove it. Every run of `npm run check`
leaves a few dozen more there. The other specs clean up after themselves.

The places, read in the code:

- `apps/backend/src/modules/files/files.service.spec.ts:557` makes one starting with `imb-up-` for each upload it
  stages.
- `apps/backend/src/modules/files/files.service.spec.ts:655` makes one starting with `imb-155-`, the same way.
- `apps/backend/src/modules/logs/logs.brief84.spec.ts:282` makes one starting with `imb-b84-empty-`.
- `apps/backend/src/modules/linux-apps/mime-globs.spec.ts:51` and line 63 make one each, starting with `globs-`.

## Decisions

All settled. None is open.

- **Each folder is removed where the spec already cleans up:** in the `afterEach` of its block, or in a new one where
  the block has none. A folder is written down when it is made, so a test that fails halfway leaves nothing either.
- **What a test checks doesn't change.** The upload tests look at whether the staged file is gone, so the folder goes
  only after the test.
- **No code of the server changes.** `uploadFile` removes the staged file and not its folder, which is right: in the
  running system that folder is the temp folder itself.
- **Folders that are there from earlier runs stay.** The brief removes none by hand.

## Files you OWN

- `apps/backend/src/modules/files/files.service.spec.ts`, `apps/backend/src/modules/logs/logs.brief84.spec.ts`,
  `apps/backend/src/modules/linux-apps/mime-globs.spec.ts`

## Files you must NOT touch

- Every file that isn't a spec

## What to do

1. Run the backend's tests with `TMPDIR` set to a new empty folder, and write down what is left in it.
2. Remove the folders in the three files.
3. Run them the same way again. A folder that is left and isn't one of the four goes into the same change when it is
   one line. Name it in the outcome.

## Acceptance

- After `npm test -w apps/backend` and `npm run test:e2e -w apps/backend` with `TMPDIR` set to a new empty folder,
  that folder holds nothing but Jest's own cache. Before the change it held the four kinds.
- The same tests run and pass as before, by the counts that Jest prints.
- `npm run check` exits 0.

## Outcome (2026-12-27)

Built as decided. Tests alone, so nothing to deploy.

- **The upload tests** (`imb-up-`, `imb-155-`) stage their file in the spec's own `outside` folder, and the empty home of the log test
  (`imb-b84-empty-`) is made inside the test's home. The `afterEach` that was there removes both, so nothing has to be written down.
- **`mime-globs.spec.ts`** had no clean-up. It writes each profile folder down as it makes it, and a new `afterEach` removes them.
- **A fifth place, found by the first run:** `linux-apps/dbus/bus.integration.spec.ts` removes its folders but left one now and then (`imb-bus-`,
  `imb-run-`), 3 in 12 runs of the spec. It stops its `dbus-daemon` and removes the folder at once, while the daemon takes its socket away. Node's
  `rmSync` stops at a file that goes under it and reports nothing: in a test of its own it left the folder 20 times in 20. `rm` of `fs/promises` goes
  on, 0 in 20. The spec uses that now, and 12 runs left nothing.

| Acceptance | Evidence |
|---|---|
| With `TMPDIR` on a new empty folder, both suites leave nothing but Jest's cache | Before: 2 `globs-`, 2 `imb-155-`, 1 `imb-b84-empty-`, 8 `imb-up-`, 1 `imb-bus-`, 1 `imb-run-`. After: `jest_rs`, which is Jest's, and `node-compile-cache`, which is Node's. The e2e suite left only those two before, too |
| The same tests run and pass | 2869 and 283 tests before and after. After: 2866 passed and 3 skipped, and 283 passed |
| `npm run check` exits 0 | Not run here: once for the whole batch, on the merged main. `npm run check:fast` exits 0 |

The run before had 18 failures, all in tests that need `xz` or GNU `tar`, which the dev image lacks. The runs after had both in their `PATH`, from a
scratch folder. They were made together with [brief 300](300-the-backend-tests-have-a-home-of-their-own.md).
