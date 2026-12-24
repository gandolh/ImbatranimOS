---
title: What the reference-path brief left
created: 2026-12-24
status: promoted
tags: [docs, tests]
---

# What the reference-path brief left

Promoted on 2026-12-24 to [brief 256](../briefs/todo/256-the-docs-path-check-sees-three-more-shapes.md).

From [brief 240](../briefs/done/240-the-backend-reference-shows-repository-paths.md), built 2026-12-24.

- **The docs site's path check misses three shapes of a path.** `namesFolder` in
  `apps/docs/scripts/check-reference-paths.mjs` answers false for a file address (`file:///srv/site/src/x.ts`), for a
  path that ends a sentence (`built in /srv/site.`) and for a path after an escaped line break inside a string
  (`\n/srv/site/src/x.ts`, the shape a search index holds). The docs-site skill's copy of the check sees all three
  since its v0.106.3 and has the tests for them. Take that file and its tests in place of ours. The build of
  2026-12-24 had none of the three: 0 of 648 files carried the path by a plain search.
- **`apps/docs/README.md` doesn't name the check.** A build that stops on it says which files, but not why the check
  is there or how to read a hit.
- **One backup test fails on a busy machine.** `backup.links.spec.ts`, "can't bring anything at a database's -shm",
  ran into Jest's 5 seconds once at a load of 27 and takes 0.6 seconds alone. It waits on real file work, so the
  limit is the only thing to move.
