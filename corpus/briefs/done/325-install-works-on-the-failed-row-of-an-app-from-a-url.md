# Brief 325: Install works on the failed row of an app from a URL

**Depends on:** 324, which changes the same functions and the same model.

**Builder:** Sonnet: one more place to read from, and its tests.

**Before you start:** run `brief-board guide`.

Filed 2026-12-27 from this repo's open todos, which the owner had read and asked to be built: stored data stays as it
is, and nothing a person sees changes without an approved drawing. The code was read again before filing. Line numbers
are from that day.

## Context

An install of an app from a URL that failed stays in the Marketplace's list and says "Install it again". Its Install
button answers "Not Found". The button builds the same commit again after this brief.

`install` (`apps/backend/src/modules/marketplace/marketplace.service.ts:596`) begins with `refuseUnlessNative` (line
552), which refuses a URL app that has no row in `marketplace_apps`. An app that was never installed has none. Its
accepted install is in `marketplace_installs`, with the source, the trust and the manifest, and
`readAcceptedUrlInstall` (`apps/backend/src/modules/marketplace/url-app-record.ts:128`) reads it with the rules of an
installed app. The listing uses it, and `install` doesn't. Found by the builder of brief 290.

## Decisions

All settled. None is open.

- **The accepted install is built again, at the same commit.** It was checked and trusted at exactly that commit, and
  a reinstall of an installed URL app does the same today. No new question is asked.
- **The trust record goes on as it is,** with who trusted it and when. A commit that the verified list names meanwhile
  shows up as an update later, as for any installed app.
- **The manifest goes with it,** so the row can be listed after another restart too. So `readAcceptedUrlInstall` gives
  the stored manifest back as well.
- **Only `install` learns this.** The app's files, its server and its lease still answer 404 for an app without a
  build.
- **A record that no longer reads keeps its 404.** 327 names it in the list.
- **The refusals stay:** an app that is being installed or uninstalled takes no second install.
- **Stored data stays as it is.** The row of the accepted install is written again by `enqueue`, as with every
  install, and no other row is touched.
- **The model:** `install` is covered by `verify-app-installs`. Its steps are followed, and `check-models` is clean at
  the end.

## Files you OWN

- `apps/backend/src/modules/marketplace/marketplace.service.ts`,
  `apps/backend/src/modules/marketplace/url-app-record.ts`, their specs and
  `apps/backend/src/modules/marketplace/marketplace.replay.spec.ts`
- `.claude/skills/verify-app-installs/`

## Files you must NOT touch

- `apps/core/`, `apps/backend/src/modules/marketplace/marketplace-url.service.ts`,
  `apps/backend/src/modules/marketplace/source-url.ts`

## What to do

1. A test in the replay spec: an install from a URL is cut off by a restart, then `install` with its id. See the 404.
2. The road through the accepted install.
3. Three more tests: it is cut off again and still listed, a record that doesn't read keeps the 404, and the built
   commit and trust are those of the record.
4. The skill's steps.

## Acceptance

- In the dev container: an app from a URL is being built, the backend restarts, the page reloads. Install on its row
  builds it, and it opens. The log of the app names the same commit as before.
- The existing test "an app from a URL whose install a restart cut off stays in the list, and a new check installs it"
  passes unchanged.
- On a throwaway copy of a database with two installed apps and one failed install, the rows of the two are the same
  before and after.
- `node vendor/house-style/bin/check-models.mjs run verify-app-installs` gives each config its recorded result.
- `npm run check` exits 0.

## Outcome (2026-12-27)

Built as decided. Ready for deploy (`server`).

`MarketplaceService.install` looks for the accepted install first when an app from a URL has no row, and hands it to
`installFromUrl` with its commit, trust and manifest. There is no clone any more, so the commit is fetched. An app that is
installed goes the road it went before, also when its last update failed.

- **While such an app is being installed,** a second Install says so (409). It was "Not Found" before.
- **The model** has no new step: this is the same `Accept`, and it builds a folder of its own. Its comment and the skill
  say so.
- A record that no longer reads stays at 404, for [brief 327](../blocked/327-a-failed-install-with-a-damaged-record-can-be-cleared.md).

| Acceptance | Evidence |
|---|---|
| A build cut off by a restart, Install on its row, the app opens, the same commit in its log | [The log](../../log.md), the walk of 2026-12-27 |
| "an app from a URL whose install a restart cut off stays in the list, and a new check installs it" passes unchanged | Untouched, and passes |
| The rows of two installed apps are the same before and after | The same walk, on the scratch system's database |
| `check-models.mjs run verify-app-installs` | Nine configs, each with its recorded result |
| `npm run check` exits 0 | Once for the whole batch, after this brief |
