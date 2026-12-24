# Brief 270: A Linux app's setting survives a change of the desktop's look

**Depends on:** none. Not beside 271, which edits a neighbour of this file.

**Builder:** Opus: two programs write one file of the user, and a mistake loses a setting.

**Before you start:** run `brief-board guide`.

Filed 2026-12-24 from this repo's open todos, which the owner had read and asked to be built: stored data stays as it
is, and nothing a person sees changes without an approved drawing. The code was read again before filing. Line numbers
are from that day.

## Context

The desktop writes the name of its icon set into the file where GTK 3 apps keep their settings. If an app saves a
setting in the same instant, that setting is lost. It is very unlikely, and the file is the person's own.

`writeIconTheme` (`apps/backend/src/modules/linux-apps/toolkit-icons.ts:179-206`) reads the file, sets one line,
writes a copy beside it and renames the copy over the file. GLib replaces the whole file the same way when an app
saves. What GLib writes between the read at `:189` and the rename at `:199` is gone. Read in the code by the builder
of brief 192, never seen.

## Decisions

All settled. None is open.

- **Look again just before the rename.** When the file's text isn't the one that was read, throw the copy away and
  start over from the new text. After three rounds give up and report it as the function reports any failure today.
  The next change of the look writes the name.
- **No lock.** GLib takes none, so ours would hold nobody back. What is left is the time between a read and a rename
  that follow each other at once.
- **A file that wasn't there and is there now counts as changed.**
- **Stored data stays as it is:** one key is written in each file, and every other line comes back byte for byte, as
  today.

## Files you OWN

- `apps/backend/src/modules/linux-apps/toolkit-icons.ts`, `apps/backend/src/modules/linux-apps/toolkit-icons.spec.ts`

## Files you must NOT touch

- `apps/backend/src/modules/linux-apps/session-bus.service.ts`, `apps/backend/src/modules/pty/`

## What to do

1. Show it first: a spec on a throwaway folder in which another writer replaces the file while ours writes its copy.
   The other writer's line is lost today. If you can't force that, stop, write why, and change nothing.
2. Add the second look. Spec: changed once, changed every time, made in between, and unchanged with one read more and
   no other work.

## Acceptance

- The tests that `apps/backend/src/modules/linux-apps/toolkit-icons.spec.ts` has today pass unchanged.
- On a throwaway home with invented settings, every line but the one key is byte for byte the same after ten changes
  of the look, and nothing is left beside the files.
- In the dev container a GTK 3 app that is open still follows a change of the icon set at once.
- `npm run check` exits 0.
