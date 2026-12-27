# Brief 290: An install that a restart cut off says so

**Depends on:** [289](../done/289-an-app-being-uninstalled-takes-no-install.md): the same functions.

**Builder:** Opus: a migration, and what an app from a URL needs to be listed after a restart.

**Before you start:** run `brief-board guide`.

Filed 2026-12-27 from [brief 180](180-a-checked-model-of-app-installs-and-terminal-sessions.md)'s model. The path was seen on the real code
(`marketplace.replay.spec.ts`).

## Context

An install takes minutes, and its state is in memory (`jobs` in `marketplace.service.ts`). When the server restarts in the
middle, for a new version or because it ran out of memory, `sweepStaleBuilds` removes the half-made build and the list
says "Not installed". The person who pressed Install finds no app and no word about it. A failed install that nobody has
seen yet goes the same way.

## Decisions

All settled. None is open.

- **The database has one row for each accepted install:** a new table with the descriptor's id, when it was accepted, and
  for an app from a URL its `source` and `manifest` as `marketplace_apps` keeps them. A migration adds it.
- **The row is written where the job is made,** before anything waits. It goes in one transaction with the app's own row
  when the install works, and with the uninstall's or Clear's DELETE.
- **It stays when an install fails.** The model says why: without that, a restart loses the failure.
- **At a start each row that is left becomes a failed job:** "The server restarted before this was installed. Install it
  again." For an install that had failed before the restart the reason is the same one. The log still has the first.
- **An app from a URL is listed from its row,** as `urlJobs` lists it today. Its clone is gone, so it has Clear, and a new
  check installs it.
- **Nothing starts again by itself.** A build that took the server down would do it again at every start.
- **The row is in a backup,** like the rest of the database. After a restore the list says that the install did not end,
  which is true: a backup leaves the builds out.

The model passes this fix with [289](../done/289-an-app-being-uninstalled-takes-no-install.md)'s, over two restarts
(`KeepsAccepted` in `Installs.fixed.cfg`).

## Files you OWN

- `apps/backend/src/modules/marketplace/marketplace.service.ts`, `marketplace.replay.spec.ts`
- `apps/backend/src/db/`: the migration and its test
- `.claude/skills/verify-app-installs/`, `corpus/log.md`

## Files you must NOT touch

- The Marketplace pane, the queue, `marketplace_apps`

## What to do

1. The table, then the row in `enqueue`, in `build` and in `uninstall`, then the start.
2. The test "an install that a restart cut off is a failure in the list" becomes a plain `it`. Add one for an app from a
   URL, and one for an install that had failed before the restart.
3. Follow "When you change the code" in the skill.
4. `db.service.ts` is covered by `verify-restore`. When the migration changes it, follow that skill too.

## Acceptance

- In the dev container: press Install, restart the backend during the build, reload. The row says "Install failed" with the
  reason, and Install works.
- `check-models.mjs run verify-app-installs` gives the recorded results.
- `npm run check` exits 0. Deploy step: `server`.
