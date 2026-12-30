---
title: A new version of an add-on's package doesn't rebuild the desktop
created: 2026-12-27
status: promoted
tags: [build, turbo]
---

# A new version of an add-on's package doesn't rebuild the desktop

Promoted to [brief 357](../briefs/done/357-an-add-ons-new-package-rebuilds-the-desktop.md) on 2026-12-29.

Found while building [brief 303](../briefs/done/303-the-web-build-lists-the-licences-of-its-packages.md), and older than it.

The desktop's build takes the add-ons in as source. `apps/core/turbo.json` names their `src/` folders as input, and not their `package.json`. Turbo
also counts the packages of `apps/core` itself, and no add-on is one of its dependencies. So a new version of Monaco, mediabunny or xterm changes
nothing that turbo looks at, and `turbo build` may answer with the build it kept, with the old package in it. The image's build keeps turbo's cache
between runs (`infrastructure/Dockerfile`, the builder stage).

Measured with `turbo build --filter=./apps/core --dry=json`: another version of `monaco-editor` in the Code Editor's `package.json` and in the lockfile
left the hash of the desktop's build as it was. Another version of `axios` in `apps/core` changed it. Whether a deploy ever sent an old package wasn't
looked at.

`typecheck` and `test` have the same inputs.

Done when a new version of a package that only an add-on uses changes the hash of the desktop's build.
