---
title: The command palette doesn't rank apps
created: 2026-12-27
status: promoted
tags: [shell, search]
---

# The command palette doesn't rank apps

Promoted on 2026-12-27 to [brief 304](../briefs/todo/304-the-command-palette-puts-the-named-app-first.md).

Seen in the walk of [brief 224](../briefs/done/224-the-media-player-opens-mkv-films.md), and older than it. "Media Player" typed into the command palette lists
Calculator first and Media Player second, so Enter opens Calculator.

The Start menu puts its results through `rankApps` (`apps/core/src/shared/commands/coreSources.ts`), which sets a name that starts
with the words above a loose match. The palette (`CommandPalette.tsx`) doesn't call it.

Done when the name of an app, typed whole, puts that app first in the palette.
