---
title: What the briefs of 2026-12-30 left
created: 2026-12-30
status: open
tags: [shell, palette, start, archive, backup, restore]
---

# What the briefs of 2026-12-30 left

Briefs 340, 341 and 345 (the shell) and 343, 361 and 347 (archives and restores) were built on 2026-12-29 and 30.
Their builders noticed these and left them, because no brief named them. Most were read and not run; each says which.

## The shell

- **Start's early Enter can't be taken back.** `apps/core/src/shared/components/taskbar/StartMenu.tsx:168`: an Enter
  pressed while the first search runs is kept and opens the first result. Escape or one more letter doesn't drop it,
  and a second Enter could open twice. The palette got both guards in brief 341. Read, not run.
- **The palette says "No results." for a moment before its first search starts.**
  `apps/core/src/shared/components/CommandPalette.tsx:172`. Seen in a picture of brief 341's walk.
- **A repaint after the settings are read is now done twice.** `apps/core/src/shared/store/dotfiles.ts:41` paints
  again, which brief 340's `keepAppearanceOnPage()` already does, and its comment at line 25 describes the old order.
- **Brief 341's outcome states the lost letters as a fact.** The 300 ms for which React holds back what follows an
  empty `Suspense` was read in React's source and not measured in a browser. The change to `lazyPart.tsx` is right
  either way: a part whose code has come is drawn in the same render.

## Archives and restores

- **A zip that can't be written ends the server.** `apps/backend/src/modules/archive/zip-writer.ts:21`: nothing
  listens to the write stream's `error`, and the backend has no handler for an uncaught exception. Tried in plain
  Node: `ZipWriter` on a file of mode 444 ended the process with exit 1. Brief 343 closes it for a read-only folder.
  By reading, it remains for a full disk and for overwriting a read-only archive. This is the one to take first.
- **A restore drops setgid and sticky** from a read-only folder and from the folders above it:
  `apps/backend/src/modules/archive/tar-listing.ts:160` leaves those bits out. Read, not run. busybox's `tar` gave an
  ordinary user no special bits at all.
- **Brief 347 was not tried in the built image.** In the dev container, with busybox's `tar`, 664, 775, 660 and 555
  came back after a restore. The image has its own `tar`: a file of 664 and a folder of 775, a backup, a restore and
  `ls -l` settle it.

## What to do then

Read each again in the code, then file briefs for the ones that hold.
