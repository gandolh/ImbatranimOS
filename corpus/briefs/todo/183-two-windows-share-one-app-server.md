# Brief 183: Two windows share one app server

**Depends on:** none.

**Builder:** Opus: a race between two requests.

**Before you start:** run `brief-board guide`.

Filed 2026-12-22 by an improvements sweep over the estate's repos. The code was read again before filing. Line numbers
are from that day.

## Context

An app with its own server gets one server, however many windows ask for it at the same moment.

`acquire` in `apps/backend/src/modules/marketplace/marketplace-servers.service.ts:110-124` looks for a running server
and calls `start`, which waits for a free port before it writes the entry (`:172-189`). After a reload two windows of
one app ask together. Both find nothing, both start a process, and the second entry replaces the first. The first
process is in no list: it doesn't count towards the limit, and neither closing the windows nor stopping the system
ends it. Its window's lease is unknown to the second entry, so each renewal makes a new lease that nobody gives back.
Read in the code; the existing spec only asks one after the other.

Linux apps have the same gap. `install` and `remove` in `apps/backend/src/modules/linux-apps/linux-apps.service.ts` ask
`requireNoJob`, wait for the package list, and then call `runJob`, which asks nothing. Two installs in the same moment
both run, and the second hides the first.

## Decisions

All settled. None is open.

- **The entry is written before the first wait**, with its port still open. The second request finds it and waits for
  the same start.
- **If the start fails, the entry goes** and both requests get the error.
- **`stop` during a start** ends the process as soon as it exists.
- **Leases, the limit, crash and restart stay as they are.**
- **`runJob` asks `requireNoJob` itself**, in the same step in which it writes the job. The earlier question stays, so a
  refusal is as quick as today.

## Files you OWN

- `apps/backend/src/modules/marketplace/marketplace-servers.service.ts` and its spec
- `runJob` in `apps/backend/src/modules/linux-apps/linux-apps.service.ts`, and its spec

## Files you must NOT touch

- `apps/core/src/modules/marketplace/useServerLease.ts`

## What to do

1. Write three specs: two requests together, a stop during a start, a start that fails for two.
2. Reserve the entry.
3. Write a spec with two installs started together, and add the question to `runJob`.

## Acceptance

- Two requests together start one process and get two leases that both can be given back. After both, the process
  ends.
- Of two installs started together one runs and the other gets 409.
- `npm run check` exits 0. Deploy step: the owner's.
