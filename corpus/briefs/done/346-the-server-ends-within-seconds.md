# Brief 346: The server ends within seconds, and no request meets a closed database

**Depends on:** none. Not beside 347 and 353, which change some of the same spec files.

**Builder:** Opus: the order in which the server lets go of its database and its connections.

**Before you start:** run `brief-board guide`.

Filed 2026-12-29 from the open todos of this project, after each was read again in the code. Line numbers are from
that day.

## Context

When the server was told to stop while an open page kept asking about a running install, it was still there 150
seconds later. Meanwhile its answers failed, because the database was closed already. The server will end its
connections and close the database last.

From the todo `what-the-briefs-of-2026-12-28-left`. Seen once, in a walk. The log had "The database connection is not
open". Its other four stops took 1.5 to 9 seconds. Two causes, read in the code and not run:

- **The database closes first.** `apps/backend/src/main.ts:39` turns on NestJS's shutdown hooks. NestJS calls every
  `onModuleDestroy` first, then ends the HTTP server, then calls `onApplicationShutdown`. The database closes in the
  first of the three (`apps/backend/src/db/db.service.ts:223`). Another service can wait up to 5 seconds there for an
  app's server to end (`apps/backend/src/modules/marketplace/marketplace-servers.service.ts:83`), and the server still
  takes requests in that time.
- **Nothing ends an open connection.** Node waits for each one before the HTTP server counts as closed. A page that
  asks every two seconds (`apps/core/src/modules/settings/MarketplaceSettings.tsx:81`) keeps its connection from ever
  being idle for long. `forceCloseConnections` isn't set (`apps/backend/src/main.ts:13`).

## Decisions

All settled. None is open.

- **The database closes in `onApplicationShutdown`.** NestJS calls it when no HTTP server is left. The method gets
  that name and does the same as today, also when it is called twice.
- **`forceCloseConnections` is on.** The server then ends every open connection when it stops, WebSockets that a page
  opened again meanwhile too.
- **An answer that is still being sent is cut.** A stop doesn't wait for a download or a film.
  `infrastructure/docker-compose.yml` sets no stop time, so Docker kills the server after 10 seconds today, in the
  middle of the same answer.
- **The options that `NestFactory.create` gets have a file of their own, `apps/backend/src/server-options.ts` (new).**
  The test then builds its app with the same options as `apps/backend/src/main.ts`.
- **An install that is cut off stays what it is today:** a failure in the list after the next start. That is modelled
  in `verify-app-installs`, and no step of it changes.
- **`verify-restore` watches `db.service.ts`.** No step on the disk changes, so only its step 3 is due.

## Files you OWN

- `apps/backend/src/main.ts`, `apps/backend/src/server-options.ts` (new), `apps/backend/src/db/db.service.ts`
- `apps/backend/test/shutdown.e2e-spec.ts` (new)
- Every spec under `apps/backend/src` that closes a `DbService` by hand: the name of that one call, and nothing else
- `.claude/skills/verify-restore/model.json`

## Files you must NOT touch

- `apps/backend/src/modules/marketplace/marketplace-servers.service.ts` and the `onModuleDestroy` of every other
  service
- `infrastructure/`, `apps/core/`

## What to do

1. Write `apps/backend/test/shutdown.e2e-spec.ts`: a small app with the real `DbModule`, a route that reads from the
   database, and a service whose `onModuleDestroy` takes half a second. A client asks for the route over one kept
   connection, again and again, while the app closes. See it fail: a request answers 500, or the close doesn't end.
2. In the same file: a client that reads nothing of a large answer, and an open WebSocket. The close ends with each of
   them.
3. The options file, the hook, then the renamed call in the specs.
4. Follow `verify-restore`: run its model, then its step 3.

## Acceptance

- In the new tests the close ends within 3 seconds in all three cases, and no request gets a 500.
- In the dev container, with an app being installed and the Marketplace pane open in a browser: SIGTERM to the
  backend, and the process is gone within 10 seconds. The log has no "The database connection is not open" from a
  request. The next start lists that install as a failure.
- The database file has no `-wal` file with content beside it after a stop, as today.
- `npm run check` exits 0. Deploy step: `server`, the owner's.

## Outcome (2026-12-30)

Built as decided: `forceCloseConnections` in `server-options.ts`, the database closes in `onApplicationShutdown`, and 64
calls in 17 specs have the new name. Deploy step: `server`, the owner's.

- **The cause, seen.** The wait for an app's server came before the database closed, not after: NestJS ends global modules
  last, and `DbModule` is one. The errors came after that, from the HTTP server, which went on answering on the connections
  that were busy when it stopped listening. The old build, walked with a page that asks without a pause: 200 for the five
  seconds of the wait, then about 8,500 answers of 500, and still there after 30 seconds.
- **The tests** end the slow service after `DbModule`, so they also hold the hook's name, and not only the option. Each
  half taken back by hand was seen to fail. A fourth test, beyond the brief: every row that the server said was saved is in
  the database file after the stop, with no log beside it.
- **The walk** was native, not in the dev container, which can't be built here (Docker Hub is refused): the built desktop
  and backend as an ordinary user, in Chrome at 1280x800, with the Marketplace pane open, an app being built, and a second
  app whose server ignores SIGTERM. The process was gone after 5.0 to 5.1 seconds in four runs, three of them with a page
  that asked without a pause. No 500, nothing about the database in the log, no `-wal` file. The next start listed the
  install as "Install failed: The server restarted before this was installed. Install it again."
- **Writes.** Notes and files were saved again and again while the real server got SIGTERM, six times. All 3,778 notes that
  it said were saved were in the database, and no file was torn.
- **What a stop leaves now:** a save of a file that is cut keeps the old file whole, but in one of those six runs its hidden
  `.….imbatranim-….part` file stayed in the folder. Before, the server finished such a save. Nothing sweeps these files in
  the home; Docker's kill after 10 seconds could leave one already.

`verify-restore`: every run gave its recorded result, then its step 3. Checks: `check:fast`, `format:check`,
`check:conventions`, `bash corpus/lint.sh`, the 17 specs, nine e2e specs (77 tests), and the whole backend Jest once (2,945
passed; the one failure is the known one with this machine's `tar`, in `backup.links.spec.ts`). The full gate was the
controller's.

Not checked here: the dev container and the built image. Owner step: after the deploy, start an install in the Marketplace,
leave Settings open, run `docker stop` on the container and see it return within 10 seconds; `docker logs` has no "The
database connection is not open", and after the next start the install is listed as failed.
