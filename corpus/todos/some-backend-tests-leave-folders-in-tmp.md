---
title: Some backend tests leave folders in the temp folder
created: 2026-12-25
status: promoted
tags: [tests, backend]
---

# Some backend tests leave folders in the temp folder

Promoted on 2026-12-27 to [brief 299](../briefs/todo/299-the-backend-tests-take-their-temp-folders-away.md).

Folders beginning with `imb-up-`, `imb-155-`, `imb-b84-empty-` and `globs-` stay in the temp folder after `npm run check`.
They come from `files.service.spec.ts`, `logs.brief84.spec.ts` and `mime-globs.spec.ts`. Each should remove its folder in
its `afterEach` or `afterAll`, as the other specs do.
