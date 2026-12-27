# Brief 290: An install that a restart cut off says so

**Depends on:** [289](289-an-app-being-uninstalled-takes-no-install.md): the same functions.

**Builder:** Opus: a migration, and what an app from a URL needs to be listed after a restart.

**Before you start:** run `brief-board guide`.

Filed 2026-12-27 from [brief 180](../todo/180-a-checked-model-of-app-installs-and-terminal-sessions.md)'s model. The path was seen on the real code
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

The model passes this fix with [289](289-an-app-being-uninstalled-takes-no-install.md)'s, over two restarts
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

## Outcome (2026-12-27)

Built as decided. Ready for deploy (`server`).

Database step 21 adds `marketplace_installs` (id, accepted_at, source, manifest). `enqueue` writes the row before the job exists, so an install
that can't be written down is refused. The row goes in one transaction with the app's own row, or with the DELETE of an uninstall or Clear, and
stays when an install fails. At a start each row that is left becomes a failed job with the words above. An app from a URL is listed from
its row.

- **The listing looks for such rows too,** and not only a start: a restore swaps the database without a restart, and what a backup brought is
  then in the list at once.
- **A row from before the app was installed is dropped without a word.** An older version doesn't know the table. It can install the app and leave
  the row, and the next start of this version called that a failure. An update is never written down as older than its app, so a clock that
  went back hides no real failure.
- **`url-app-record.ts`** reads the source, the trust and the manifest of such a row by the rules of an installed app's row. The brief didn't name the file.
- **An older version on this database** changes nothing in it: it left the version at 21 and the row as it was, listed the app and updated it. It
  refuses a backup made by this version, as with every newer schema.
- **The model:** `KeepsAccepted` is `TRUE` in the configs that describe the code, and `Installs.today.cfg` runs over two restarts. The old path is
  `Installs.no-kept-install.cfg`. The dropped row needed no change of the model, which has one version of the code and no clock; the skill says so.
- **`verify-restore`:** the new step runs inside `migrate()` like the others and adds no change on the disk to a restore or a start. Its ten configs gave
  their recorded results, and `backup.cut-short` and `backup.undo-file` passed. It is recorded with
  [brief 180](../todo/180-a-checked-model-of-app-installs-and-terminal-sessions.md).

| Acceptance | Evidence |
|---|---|
| Install, a restart during the build, a reload: "Install failed" with the reason, and Install works | Walked, with the backend killed while the row said "Building…". The same after a second restart. Install worked, and the restart after it left the app installed |
| `check-models.mjs run verify-app-installs` gives the recorded results | Run and recorded, ten configs |
| `npm run check` exits 0 | Not run here: once for the whole batch, on the merged main |

**Also walked,** at 1280x800 and 390x844, in light and in dark: an app from a URL (its row with the reason, and Clear takes it away for good), an update
that a restart cut off (the app still opens, and Update is there), and the older version. Left as todos:

- [What the row of a failed install lacks](../../todos/what-the-row-of-a-failed-install-lacks.md): some failed updates have no button that ends the line,
  Install on an app from a URL answers "Not Found", and a phone shows half of the reason.
- [An app from a URL with a damaged record isn't listed](../../todos/an-app-from-a-url-with-a-damaged-record-isnt-listed.md).
