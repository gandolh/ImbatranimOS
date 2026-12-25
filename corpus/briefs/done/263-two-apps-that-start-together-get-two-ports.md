# Brief 263: Two apps that start at the same moment get two ports

**Depends on:** none. Not beside 261, which edits the same file.

**Builder:** Sonnet: the port is written down before the first wait, and one test forces the race.

**Before you start:** run `brief-board guide`.

Filed 2026-12-24 from this repo's open todos, which the owner had read and asked to be built: stored data stays as it
is, and nothing a person sees changes without an approved drawing. The code was read again before filing. Line numbers
are from that day.

## Context

Two Marketplace apps with a server that start in the same moment can be handed the same port. The second server can't
start then, and the person sees "The app server did not start". It is rare and was there before.

`start()` puts an entry with port 0 in the list
(`apps/backend/src/modules/marketplace/marketplace-servers.service.ts:183`). `freePort()` reads the ports of the
others once, before its first wait (`:295`), then tries a port by opening and closing it (`:301`). Two searches that
run side by side don't know of each other, so with the same start they pick the same port. Until the second process
has ended, its health check can even be answered by the first app's server. Read by the builder of brief 183 and again
for this draft, never seen.

## Decisions

All settled. None is open.

- **The entry takes the port before the first wait.** Inside the loop the search reads the others' ports again, writes
  the candidate into its own entry, then tries it. When the port is busy the search goes on and the entry takes the
  next one. Nothing between the look and the write waits, so two searches can't both take one.
- **The search fails as today** when no port is free: the entry goes and every waiting request gets the sentence it
  gets now.
- **Another program that takes the port in between stays as it is.** No lock of ours reaches it.

## Files you OWN

- `apps/backend/src/modules/marketplace/marketplace-servers.service.ts`,
  `apps/backend/src/modules/marketplace/marketplace-servers.spec.ts`

## Files you must NOT touch

- `apps/backend/src/modules/marketplace/marketplace.service.ts`, the proxy that reads `portFor`

## What to do

1. Show it first: fix `Math.random` to one value and ask for two different apps in the same moment, with real servers.
   One of the two is refused today. If you can't make it happen, stop, write why, and change nothing.
2. Make the change and see both come up on two ports.

## Acceptance

- The tests the file has today pass unchanged, "starts one server for two windows that ask at the same moment" and
  "gives both windows the error and keeps nothing when no port is free" among them.
- `apps/backend/test/marketplace-suite.e2e-spec.ts` passes unchanged.
- `npm run check` exits 0.

## Outcome (2026-12-26)

Built as written, 1.793.0. Two apps that start in the same moment come up on two ports. Ready for deploy (`server`).

- **The fault, shown first.** With `Math.random` fixed, two asks in the very same turn of Node's tick queue got two ports
  on the old code too: the first search still held the port when the second one tried it. One turn later the first had
  let go and not yet written its port down, and one of the two was refused with "The server exited with 1 before it was
  ready". The whole search runs in one drain of that queue, which is why it is rare.
- **The fix.** `takePort` looks at the other entries, writes the candidate into its own entry and then tries it, for each
  port again. While an app starts, its status now shows the port being tried, where it showed 0. Nothing reads that.
- **Tests:** two real servers, asked for 0, 1 and 2 turns apart, with the port free and with it held by another program.
  Three of the six failed on the old code. Each rule was then broken once and seen: the port written after the try, only
  the first candidate written before, and the others read once. The nine tests the file had pass unchanged, and so does
  `marketplace-suite.e2e-spec.ts` (11).

The full `npm run check` runs once for briefs 263, 261, 262, 255 and 256 together; its result is in the outcome of [brief
256](../todo/256-the-docs-path-check-sees-three-more-shapes.md).
