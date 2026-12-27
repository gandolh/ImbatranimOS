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
