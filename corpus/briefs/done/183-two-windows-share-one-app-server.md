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

## Outcome (2026-12-24)

Built as written, in the commit whose subject ends in "(brief 183)", version 1.731.0.

**The app servers.** `start` writes the entry and returns at once. The entry's `ready` covers the search for a port,
the process and its first health answer, so every request of the same moment waits on one promise. The lease is written
before the first wait too, so a sweep can't take the new entry for one that nobody wants. While the port is open the
status reads `starting` with port 0.

- If no port is free, the entry goes and each waiting request gets 503 "No free port for the app server", as one
  request did before.
- A stop during the search for a port starts no process. The request that waited gets 503 with "The app server did
  not start", a sentence this service had already. A stop after the process exists ends it as before.

**Linux apps.** `runJob` begins with `requireNoJob`. `install`, `remove`, `freeSpace` and the four callers in the
updates service still ask first, so a refusal comes before their own waits.

**Specs, each seen to fail first.**

| Spec | Failed against | Why |
|---|---|---|
| starts one server for two windows that ask at the same moment | the code before | two processes started |
| leaves no server behind when it is stopped while it starts | the code before | the request got a lease and the server ran on |
| gives both windows the error and keeps nothing when no port is free | the fix without the line that removes the entry | the entry stayed as `starting` |
| runs one of two installs that start at the same moment and refuses the other | the code before | both installs ran |

The third passes against the code before, which wrote no entry until it had a port. No spec waits a set time. Both
requests are made in one turn of the event loop, before any wait can end, and the specs about processes poll until the
process is gone. A spec can't take a thousand ports for real, so the third answers "taken" for each port in place of
`net.createServer`.

**Acceptance.**

| Line | Result |
|---|---|
| Two requests together start one process and get two leases that both can be given back. After both, the process ends. | The first spec: one process, two different leases, the server stays after the first is given back and stops after the second, and its process is gone. |
| Of two installs started together one runs and the other gets 409 | The fourth spec: one `nix profile add` runs, and the other request gets 409 "Another install or removal is running. Wait for it to finish." |
| `npm run check` exits 0 | Exit 0 in the dev container. |
| Deploy step: the owner's | Not deployed. |
