# Brief 324: The clone of an accepted install stays until it is built

**Depends on:** none.

**Builder:** Sonnet: one set of folder names, and the model's steps.

**Before you start:** run `brief-board guide`.

Filed 2026-12-27 from this repo's open todos, which the owner had read and asked to be built: stored data stays as it
is, and nothing a person sees changes without an approved drawing. The code was read again before filing. Line numbers
are from that day.

## Context

Two tabs check the same URL and press Install in both. If the second press comes in the moment after the first app is
installed, its clone is deleted and its row says "Install failed: null is not a directory in the repository". It is
rare, and a test forces it already.

A check's clone is safe from the clean-up only until Install is pressed: `PendingInspections.take`
(`apps/backend/src/modules/marketplace/pending-inspections.ts:109`) forgets it then. After that it waits in the queue
as a folder that no row names. `removeBuilds` (`apps/backend/src/modules/marketplace/marketplace.service.ts:1092`) of
the first install deletes every folder of the app but its own and the pending ones.

`marketplace.replay.spec.ts` has the path as a test that is expected to fail
(`apps/backend/src/modules/marketplace/marketplace.replay.spec.ts:444`). The checked model has it as
`Installs.today-clone.cfg`, and says that every rule holds with `KeepsQueuedClone`.

## Decisions

All settled. None is open.

- **The service remembers the folders of accepted installs.** `enqueue` writes down the name of a URL install's clone,
  and the name goes when that build has ended, well or not. `removeBuilds` leaves those names.
- **In memory.** After a restart no install is waiting, and the sweep at a start removes such folders as today.
- **Stored data stays as it is:** the clean-up removes less than today and nothing new, and no row changes.
- **The model follows its own steps** (`.claude/skills/verify-app-installs/SKILL.md`, "When you change the code").
  `KeepsQueuedClone` is `TRUE` in every config that describes the code: `Installs.today.cfg` and the five `no-`
  configs that have `FALSE` now. `CloneStays` joins the rules of `Installs.today.cfg`. `Installs.fixed.cfg` says the
  same after that, so it goes. `Installs.today-clone.cfg` keeps `FALSE` and gets a name of its own, like the other
  configs that take one rule away.

## Files you OWN

- `apps/backend/src/modules/marketplace/marketplace.service.ts`,
  `apps/backend/src/modules/marketplace/marketplace.replay.spec.ts`
- `.claude/skills/verify-app-installs/`

## Files you must NOT touch

- `apps/backend/src/modules/marketplace/pending-inspections.ts`,
  `apps/backend/src/modules/marketplace/marketplace-url.service.ts`, `apps/core/`

## What to do

1. Run the test at line 444 as a plain `it` and see it fail with the sentence above.
2. The set of names and the look in `removeBuilds`.
3. A second test: when the build of that clone has failed, its folder is gone.
4. The model, `model.json`, the skill's text with its line about the todo, then `sync`.

## Acceptance

- "the clean-up of one install leaves the clone of the next one that was accepted" passes as a plain `it`, with
  nothing else in it changed.
- `node vendor/house-style/bin/check-models.mjs run verify-app-installs` gives each config its recorded result, and
  `CloneStays` holds in `Installs.today.cfg`. `check-models` is clean at the end.
- After both installs the apps folder has one build of that app, the one that its row names.
- `npm run check` exits 0.

## Outcome (2026-12-27)

Built as decided. Ready for deploy (`server`).

`MarketplaceService.acceptedClones` has the folder names of the clones that accepted installs build in place. `enqueue`
writes one down, and `removeBuilds` leaves it.

- **The name goes when the app's row names the folder,** or when the build has failed. The brief said when the build has
  ended, and that is a moment later: an uninstall right after the install would have left the folder until the next start.
- **The model** keeps the clone in every config that describes the code, and `CloneStays` is a rule of
  `Installs.today.cfg`. `Installs.fixed.cfg` is gone, and `Installs.today-clone.cfg` is `Installs.no-kept-clone.cfg`.
  `GoneStaysGone` is stricter: a clone may be there after an uninstall only while its check waits. Before, any was allowed.

| Acceptance | Evidence |
|---|---|
| "the clean-up of one install leaves the clone of the next one that was accepted" as a plain `it` | Only `it.failing` became `it`. It failed with "null is not a directory in the repository" on the old code |
| `check-models.mjs run verify-app-installs`, `CloneStays` holds in `Installs.today.cfg` | Nine configs, each with its recorded result; `check-models` clean |
| After both installs one build of the app, the one its row names | `marketplace.replay.spec.ts`: a good build, one that fails, and one more, with the folders after each |
| `npm run check` exits 0 | Once for the whole batch, after brief 325 |
