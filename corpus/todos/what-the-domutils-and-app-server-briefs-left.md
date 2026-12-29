---
title: What the domutils and app-server briefs left
created: 2026-12-24
status: open
tags: [dependencies, docs, marketplace]
---

# What the domutils and app-server briefs left

Sorted on 2026-12-29 against that day's code. Repaired since: two apps getting one free port (brief 263), the two script tests that never ran (brief 259), the comment that named an address (3b20a66f), and the backend reference that differs between builds has its advice in the root `CLAUDE.md`. **Still open:** item 1, Scramjet's prebuilt `domutils` 3.2.2, which waits for a Scramjet release built on 4.1.

Promoted on 2026-12-24 to [brief 259](../briefs/done/259-the-script-tests-run-in-the-gate.md) and [brief
263](../briefs/done/263-two-apps-that-start-together-get-two-ports.md). What is still open is marked below.

Left by [brief 238](../briefs/done/238-the-docs-build-takes-domutils-through-a-layer-of-our-own.md) and
[brief 183](../briefs/done/183-two-windows-share-one-app-server.md). Two more things from the same hand-back
became briefs of their own: [240](../briefs/done/240-the-backend-reference-shows-repository-paths.md) and
[239](../briefs/done/239-semver-moves-to-6-3-2-and-7-8-6.md).

1. **Scramjet's prebuilt files carry their own `domutils` 3.2.2 code.** The backend serves
   `@mercuryworkshop/scramjet` 1.1.0's `dist` and `lib` as they come; their source maps name one built-in file of
   `domutils` 3.2.2. An override changes what npm installs beside a package, not what is already built into it, so
   nothing here reaches it, and `npm audit` reads the lockfile and no longer names it. It parses pages that a person
   opens in the Browser app, inside that person's own tab. Look again when Scramjet has a release built on 4.1.
2. **Two different apps that start in the same moment can be given the same free port.** `freePort` in
   `apps/backend/src/modules/marketplace/marketplace-servers.service.ts` finds a port and lets it go before the app's
   server binds it. Brief 183 closed the race for one app; between two apps the second server fails to bind and the
   person sees "The app server did not start". Rare, and it was there before.
3. **The backend reference differs from one build to the next.** Compodoc gives two interfaces named `Job` each
   other's file name on some runs and orders six module graphs differently; `llms.txt` carries the time. A comparison
   of two docs builds leaves `reference/backend/` out, or compares it by text.
4. **Two script tests never run.** `scripts/icon-themes.test.mjs` and `scripts/verified-sync.test.mjs` are picked up
   by no task of the gate. Either the root gets a `test` script that runs `scripts/*.test.mjs`, or the tests move to
   a workspace whose tests run.
5. **A comment that the reference publishes names the estate's address.** The class comment of the guard in
   `apps/backend/src/modules/identity/identity.guard.ts` gives the address the estate is served from, and Compodoc
   prints class comments. "The estate's shared address" says the same.

