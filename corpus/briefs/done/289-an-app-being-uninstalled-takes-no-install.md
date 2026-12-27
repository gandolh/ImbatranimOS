# Brief 289: An app being uninstalled takes no install

**Depends on:** [180](../todo/180-a-checked-model-of-app-installs-and-terminal-sessions.md).

**Builder:** Sonnet: one set in one service, with the tests that are there already.

**Before you start:** run `brief-board guide`.

Filed 2026-12-27 from [brief 180](../todo/180-a-checked-model-of-app-installs-and-terminal-sessions.md)'s model. Four paths, each seen on the real code
(`marketplace.replay.spec.ts`).

## Context

`MarketplaceService.uninstall` first waits for the app's server to end, up to 5 seconds, then removes the app's data if
that was ticked. In that time the row still shows Update, and a window in another tab can still ask for the server.
`uninstall` is refused while the app is being installed. The other way round nothing is refused:

1. **An install is accepted.** The uninstall goes on and deletes the new install's job. When its build then fails, the
   list shows nothing: the person waits for an app that never comes.
2. **Or the build ends well,** after the uninstall removed its folder. The app is listed as installed, and its files are
   gone.
3. **Or a second install is accepted,** since the job is gone. The end of the first deletes the second one's job. The next
   uninstall is not refused, says that the app is gone, and the second install brings it back.
4. **A window asks for the server** and a new one starts. The uninstall ends and leaves it. It runs from deleted files for
   as long as that window is open.

## Decisions

All settled. None is open.

- **The service remembers which descriptors are being uninstalled,** from the check in `uninstall` to its end, whether it
  works or fails. Two uninstalls of one app can run at once, so it counts them.
- **By the descriptor's id.** `InstalledApps.whileLeaving` holds the ids of the apps, and a suite's differ from its own.
- **`install`, `installFromUrl` and `serverSpec` answer 409** meanwhile: "<name> is being uninstalled; wait for that to
  finish". The Marketplace pane shows such an answer already.
- **Not a place in the queue.** An uninstall that waited its turn would wait for another app's build, for minutes.

The model passes this fix: every rule but the restart's holds with `RefusesWhileUninstalling = TRUE`.

## Files you OWN

- `apps/backend/src/modules/marketplace/marketplace.service.ts`, `marketplace.replay.spec.ts`
- `.claude/skills/verify-app-installs/`, `corpus/log.md`

## Files you must NOT touch

- `installed-apps.ts`, the routes, the Marketplace pane

## What to do

1. The fix. Four tests in `marketplace.replay.spec.ts` go red, because they are expected to fail and now pass. Make them
   plain `it`s.
2. Follow "When you change the code" in the skill: `RefusesWhileUninstalling = TRUE` in every config that describes the
   code, `Installs.today-files.cfg`, `-comes-back.cfg` and `-server.cfg` renamed to broken variants, then the sync.

## Acceptance

- The four tests pass as plain `it`s, and fail with the fix taken out.
- `check-models.mjs run verify-app-installs` gives the recorded results.
- `npm run check` exits 0. Deploy step: `server`.

## Outcome (2026-12-27)

Built as decided. Ready for deploy (`server`).

`MarketplaceService` counts the uninstalls of each descriptor, from the check in `uninstall` to its end, worked or failed. Meanwhile `install`,
`installFromUrl` and `serverSpec` answer 409: "<name> is being uninstalled; wait for that to finish". The check of an app from a URL stays open
after such an answer, so Install can be pressed again.

- **The four paths** are plain tests. Each failed for its own reason before the fix (the job lost, the files gone, the app back, the server up), and
  all four fail again with the fix taken out.
- **Two tests more:** the three answers word for word, and an app with two uninstalls takes no install until the second one has ended, also when both
  failed.
- **The model:** `RefusesWhileUninstalling` is `TRUE` in the configs that describe the code. There are four broken variants and not three
  (`Installs.no-uninstall-mark*.cfg`), because the first path's config was `Installs.today.cfg` itself. That one now holds, with every rule in it but
  `CloneStays`.
- **Still open:** the clean-up of one install can take the clone of the next one. It has no brief, and is
  [a todo](../../todos/a-second-checks-clone-goes-with-the-first-install.md).

| Acceptance | Evidence |
|---|---|
| The four tests pass as plain `it`s and fail with the fix taken out | Held by `marketplace.replay.spec.ts`; the fix was taken out once |
| `check-models.mjs run verify-app-installs` gives the recorded results | Run and recorded, ten configs |
| `npm run check` exits 0 | Not run here: once for the whole batch, on the merged main |

**Walked** in the dev container with an app whose server needs four seconds to end, open in one tab and uninstalled in another. Update in the
first tab said "Slow Clock is being uninstalled; wait for that to finish", at 1280x800 and 390x844, in light and in dark. A request for the server
got the same words. After the uninstall no server ran, and Install worked.
