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
